// The website's one database: published content, earlier versions, uploaded photos, enquiries, and the admin site's users and their sessions.
import { DurableObject } from 'cloudflare:workers';
import { checkContent, photoType } from './check.js';
import { checkEnquiry, emailEnquiry, emailIsOn } from './enquiry.js';
import { fillGaps, LEVEL, upgrade } from './fill.js';
import { Refused } from './refused.js';
import { checkNewPassword, hashPassword, matchPhoneCode, newRecoveryCodes, newSecret, passwordMatches, same, sha256, sign, tidyCode, token } from './security.js';

const MINUTE = 60 * 1000, HOUR = 60 * MINUTE;
const IDLE = 2 * HOUR;             // signed out after this long without use
const LONGEST = 12 * HOUR;         // signed out after this long in any case
const WINDOW = 15 * MINUTE;        // failed sign-ins are counted, and blocked, over this period
const INVITE = 7 * 24 * HOUR;      // an invitation link works for this long
const MAX_USERS = 20;
const KEEP_VERSIONS = 30;
const PREFIX = 'window.CONTENT = ';
const MAX_JSON = 4_000_000, MAX_PHOTO = 6_000_000, MAX_ENQUIRY = 20_000;

export class Site extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.kv = ctx.storage.kv;
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, content TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS photos (path TEXT PRIMARY KEY, data BLOB NOT NULL, added INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS enquiries (id TEXT PRIMARY KEY, received INTEGER NOT NULL, details TEXT NOT NULL, emailed INTEGER NOT NULL DEFAULT 0)');
    this.moveSingleAccount();
    this.queue = Promise.resolve();
  }

  /** The admin site first had one account. It becomes the first user, and stays signed in. */
  moveSingleAccount() {
    const old = this.kv.get('account');
    if (!old) return;
    const { deviceKey, setupHash, ...account } = old;
    const id = crypto.randomUUID();
    this.ctx.storage.transactionSync(() => {
      this.kv.put('access', { deviceKey, setupHash });
      this.kv.put('users', { [id]: { ...account, id } });
      this.saveSessions(sessions => { for (const session of Object.values(sessions)) session.user = id; });
      this.kv.delete('account');
      this.kv.delete('new-phone');
    });
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === '/live/content.js') return this.publicContent(request);
    if (pathname.startsWith('/live/photos/')) return this.publicPhoto(pathname.slice(1));
    try {
      return pathname === '/enquiry' ? await this.enquiry(request) : await this.api(request);
    } catch (e) {
      if (e instanceof Refused) return this.answer({ error: e.message }, e.status);
      console.error(e);
      return this.answer({ error: 'Something went wrong on the web server. Try again.' }, 500);
    }
  }

  answer(value, status = 200, cookies = []) {
    const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    for (const cookie of cookies) headers.append('Set-Cookie', cookie);
    return Response.json(value, { status, headers });
  }

  /* ---------- What the website reads ---------- */

  /** For the pages that the server sends complete. */
  async published() {
    return (await this.current()).content;
  }

  async publicContent(request) {
    // Until something is published, the website uses public/js/content.js.
    const body = this.kv.get('content') ? `${PREFIX}${JSON.stringify((await this.current()).content)};\n` : '';
    const etag = `"${sha256(body).slice(0, 16)}"`;
    const headers = { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', ETag: etag };
    if (request.headers.get('If-None-Match')?.includes(etag)) return new Response(null, { status: 304, headers });
    return new Response(body, { headers });
  }

  publicPhoto(path) {
    const [photo] = this.sql.exec('SELECT data FROM photos WHERE path = ?', path);
    if (!photo) return new Response('Photo not found', { status: 404 });
    return new Response(photo.data, {
      headers: {
        'Content-Type': path.endsWith('.png') ? 'image/png' : 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  /* ---------- Enquiries from the website ---------- */

  async enquiry(request) {
    this.checkSender(request);
    const input = parse(await readBody(request, MAX_ENQUIRY));
    // People do not see this field, so only a program fills it in.
    if (input.extra) return this.answer({ received: true });
    const enquiry = checkEnquiry(input);
    const who = `enquiry ${addressRange(request.headers.get('CF-Connecting-IP') || '')}`;
    const busy = 'We cannot take another enquiry from here just now. Please call us instead.';
    this.checkLimit(who, 5, busy);
    this.checkLimit('enquiry', 100, busy);
    this.countFailure(who, 'enquiry');

    // Kept first, so a problem with the email never loses it.
    const id = crypto.randomUUID();
    this.sql.exec('INSERT INTO enquiries (id, received, details) VALUES (?, ?, ?)', id, Date.now(), JSON.stringify(enquiry));
    if (emailIsOn(this.env)) {
      this.ctx.waitUntil(emailEnquiry(this.env, id, enquiry)
        .then(() => { this.sql.exec('UPDATE enquiries SET emailed = 1 WHERE id = ?', id); })
        .catch(e => console.error('An enquiry was kept but not emailed.', e)));
    }
    return this.answer({ received: true });
  }

  /** Another website must not be able to make a browser act here. */
  checkSender(request) {
    const url = new URL(request.url);
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Refused('Open this website with https:// at the start of its address.', 403);
    if (request.method !== 'POST') throw new Refused('Unknown request.', 405);
    const site = request.headers.get('Sec-Fetch-Site');
    if (site ? site !== 'same-origin' : request.headers.get('Origin') !== url.origin) throw new Refused('This request did not come from this website.', 403);
  }

  /* ---------- Requests from the admin site ---------- */

  async api(request) {
    this.checkSender(request);
    const action = new URL(request.url).searchParams.get('do');
    const isUpload = action === 'upload';
    const visit = this.visit(request);
    if (isUpload) this.requireSession(visit);
    const bytes = await readBody(request, isUpload ? MAX_PHOTO : MAX_JSON);
    const input = isUpload ? bytes : parse(bytes);

    // One at a time, so requests sent together cannot slip past the sign-in limits or overwrite each other.
    const work = this.queue.then(() => this.handle(action, input, visit));
    this.queue = work.catch(() => {});
    return this.answer(await work, 200, visit.cookies);
  }

  visit(request) {
    const cookies = Object.fromEntries((request.headers.get('Cookie') || '').split(/;\s*/).map(c => c.split(/=(.*)/s).slice(0, 2)));
    return { session: cookies.nb_admin || '', device: cookies.nb_device || '', csrf: request.headers.get('X-CSRF') || '', address: request.headers.get('CF-Connecting-IP') || '', cookies: [] };
  }

  async handle(action, input, visit) {
    const access = this.kv.get('access');
    const setupCode = this.env.SETUP_CODE || '';
    // Open for the first account, and again when someone puts a new set-up code in Cloudflare.
    const setupOpen = !access || (setupCode !== '' && !same(sha256(setupCode), access.setupHash));

    // Open to anyone
    if (action === 'state') {
      const session = this.currentSession(visit);
      if (session) return this.editorState(session.csrf, this.users()[session.user]);
      return setupOpen ? { state: 'setup', ready: setupCode.length >= 12 } : { state: 'login' };
    }
    if (action === 'setup-start' || action === 'setup-finish') {
      if (!setupOpen) throw new Refused('The admin site is already set up.', 403);
      if (setupCode.length < 12) throw new Refused('Add a set-up code of at least 12 characters in Cloudflare first.', 403);
      const who = this.who(visit);
      this.checkLimit(who, 10);
      if (!same(String(input.setup ?? '').trim(), setupCode)) {
        this.countFailure(who);
        throw new Refused('That set-up code is not right.', 403);
      }
      const email = checkEmail(input.email);
      const password = checkNewPassword(input.password);
      if (action === 'setup-start') return this.startPhone('setup', email);
      const phone = this.confirmPhone('setup', input.code);
      const { codes, hashes } = newRecoveryCodes();
      const user = { id: crypto.randomUUID(), email, password: await hashPassword(password), ...phone, recovery: hashes };
      // This replaces any user with the same email. Everyone else keeps their own sign-in, but has to use it again.
      const others = Object.entries(this.users()).filter(([, u]) => u.email !== email);
      this.kv.put('users', { ...Object.fromEntries(others), [user.id]: user });
      this.kv.put('access', { deviceKey: token(), setupHash: sha256(setupCode) });
      this.kv.delete('sessions');
      return { ...(await this.editorState(this.startSession(visit, user), user)), recovery: codes };
    }
    if (action === 'login') {
      if (!access) throw new Refused('The admin site is not set up yet.', 403);
      const email = String(input.email ?? '').trim().toLowerCase();
      const user = await this.checkCredentials(Object.values(this.users()).find(u => u.email === email), visit, input);
      return this.editorState(this.startSession(visit, user), user);
    }
    if (action === 'invite' || action === 'invite-start' || action === 'invite-finish') {
      const user = this.invited(input.invite);
      if (action === 'invite') return { email: user.email };
      const password = checkNewPassword(input.password);
      if (action === 'invite-start') return this.startPhone(user.id, user.email);
      const phone = this.confirmPhone(user.id, input.code);
      const { codes, hashes } = newRecoveryCodes();
      const { invite, ...rest } = user;
      const joined = { ...rest, password: await hashPassword(password), ...phone, recovery: hashes };
      this.saveUser(joined);
      return { ...(await this.editorState(this.startSession(visit, joined), joined)), recovery: codes };
    }

    // Signed in only, from here down
    const user = this.requireSession(visit);

    switch (action) {
      case 'logout':
        this.saveSessions(sessions => { delete sessions[sha256(visit.session)]; });
        visit.cookies.push(cookie('nb_admin', '', 0));
        return { state: 'login' };

      case 'publish': {
        const current = await this.current();
        if (input.version !== current.version) throw new Refused('Someone published other changes while you were editing. Reload the page to get them, then make your changes again.', 409);
        const photos = new Set(await this.photos());
        const json = JSON.stringify(checkContent(input.content, path => photos.has(path)));
        if (json.length > 1_900_000) throw new Refused('There is too much content to publish. Remove some old news stories.');
        const version = token().slice(0, 16);
        this.replaceContent(JSON.stringify(current.content), { version, json, level: LEVEL });
        return { version, content: JSON.parse(json) };
      }

      case 'versions':
        return { versions: this.sql.exec('SELECT id FROM versions ORDER BY id DESC').toArray().map(v => ({ id: v.id, replaced: v.id.slice(0, 24) })) };

      case 'version': {
        const [version] = this.sql.exec('SELECT content FROM versions WHERE id = ?', String(input.id));
        if (!version) throw new Refused('That version is no longer kept.', 404);
        return { content: fillGaps(JSON.parse(version.content), await this.startingContent()) };
      }

      case 'photos':
        return { photos: await this.photos() };

      case 'upload': {
        const path = `live/photos/${token().slice(0, 20)}.${photoType(input)}`;
        this.sql.exec('INSERT INTO photos VALUES (?, ?, ?)', path, input, Date.now());
        return { path };
      }

      case 'enquiries': {
        const rows = this.sql.exec('SELECT * FROM enquiries ORDER BY received DESC LIMIT 500').toArray();
        return { emailOn: emailIsOn(this.env), enquiries: rows.map(({ id, received, details, emailed }) => ({ id, received, emailed: emailed === 1, ...JSON.parse(details) })) };
      }

      case 'enquiry-delete':
        this.sql.exec('DELETE FROM enquiries WHERE id = ?', String(input.id));
        return {};

      case 'password': {
        const password = checkNewPassword(input.new);
        const checked = await this.checkCredentials(user, visit, input);
        this.saveUser({ ...checked, password: await hashPassword(password) });
        return { csrf: this.startSession(visit, checked, true) };
      }

      case 'phone-start':
        await this.checkCredentials(user, visit, input);
        return this.startPhone(user.id, user.email);

      case 'phone-finish': {
        const phone = this.confirmPhone(user.id, input.code);
        const { codes, hashes } = newRecoveryCodes();
        this.saveUser({ ...user, ...phone, recovery: hashes });
        return { csrf: this.startSession(visit, user, true), recovery: codes };
      }

      case 'users':
        return { users: this.listUsers() };

      // Both of these give someone a way in, so they need a password and a code, not only an open session.
      case 'user-add': {
        const email = checkEmail(input.email);
        const users = Object.values(this.users());
        if (users.some(u => u.email === email)) throw new Refused('That email address is already on the list.');
        if (users.length >= MAX_USERS) throw new Refused(`The limit is ${MAX_USERS} users. Remove someone first.`);
        await this.checkCredentials(user, visit, input);
        return this.inviteUser({ id: crypto.randomUUID(), email });
      }

      case 'user-reset': {
        const { id, email } = this.otherUser(input.id, user);
        await this.checkCredentials(user, visit, input);
        // Their old password and phone stop working now, in case they were lost or stolen.
        this.signOutUser(id);
        return this.inviteUser({ id, email });
      }

      case 'user-remove': {
        const { id } = this.otherUser(input.id, user);
        const users = this.users();
        delete users[id];
        this.kv.put('users', users);
        this.signOutUser(id);
        return { users: this.listUsers() };
      }
    }
    throw new Refused('Unknown request.', 404);
  }

  /* ---------- Content ---------- */

  async startingContent() {
    if (!this.starting) {
      const file = await (await this.env.ASSETS.fetch('https://assets/js/content.js')).text();
      this.starting = JSON.parse(file.trim().slice(PREFIX.length).replace(/;$/, ''));
    }
    return this.starting;
  }

  async current() {
    const starting = await this.startingContent();
    let live = this.kv.get('content');
    if (live && (live.level || 1) < LEVEL) {
      const before = live;
      live = { version: token().slice(0, 16), json: JSON.stringify(upgrade(JSON.parse(before.json), starting, before.level || 1)), level: LEVEL };
      this.replaceContent(before.json, live);
    }
    return live ? { version: live.version, content: fillGaps(JSON.parse(live.json), starting) } : { version: 'start', content: starting };
  }

  /** Puts new content live, and keeps what it replaces as an earlier version. */
  replaceContent(oldJson, next) {
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO versions VALUES (?, ?)', `${new Date().toISOString()}-${next.version}`, oldJson);
      this.sql.exec('DELETE FROM versions WHERE id NOT IN (SELECT id FROM versions ORDER BY id DESC LIMIT ?)', KEEP_VERSIONS);
      this.kv.put('content', next);
    });
  }

  async editorState(csrf, user) {
    return { state: 'in', csrf, user: { id: user.id, email: user.email }, ...(await this.current()) };
  }

  /** Every photo that can be used: uploads, newest first, then the ones the website came with. */
  async photos() {
    const uploads = this.sql.exec('SELECT path FROM photos ORDER BY added DESC').toArray().map(p => p.path);
    const { machines, news, quotes, team } = await this.startingContent();
    const built = [...machines, ...news, ...team, ...quotes, ...machines.flatMap(m => m.models)].flatMap(x => [x.img, x.logo, x.makerLogo]);
    // The last one is only used by content published before each machine had its own page.
    return [...uploads, ...new Set([...built, 'images/models/extrusion-blow-moulding.jpg'].filter(Boolean))];
  }

  /* ---------- Limits on failed sign-ins, and on enquiries ---------- */

  /**
   * Who a failed sign-in counts against. A browser that has signed in before has its own count, so
   * someone else's failures (from a shared address, for example) cannot block them.
   */
  who({ device, address }) {
    const access = this.kv.get('access');
    const [id, mark] = device.split('.');
    if (access && id && mark && same(sign(access.deviceKey, id), mark)) return `device ${id}`;
    return `address ${addressRange(address)}`;
  }

  failures() {
    const recent = {};
    for (const [who, times] of Object.entries(this.kv.get('failures') || {})) {
      const kept = times.filter(t => t > Date.now() - WINDOW);
      if (kept.length) recent[who] = kept;
    }
    return recent;
  }

  checkLimit(who, limit, message = 'Too many failed attempts. Wait 15 minutes, then try again.') {
    if ((this.failures()[who] || []).length >= limit) throw new Refused(message, 429);
  }

  countFailure(...whos) {
    const all = this.failures();
    for (const who of whos) all[who] = [...(all[who] || []), Date.now()];
    this.kv.put('failures', all);
  }

  clearFailures(...whos) {
    const all = this.failures();
    for (const who of whos) delete all[who];
    this.kv.put('failures', all);
  }

  /* ---------- Users ---------- */

  users() {
    return this.kv.get('users') || {};
  }

  saveUser(user) {
    this.kv.put('users', { ...this.users(), [user.id]: user });
  }

  listUsers() {
    return Object.values(this.users())
      .map(({ id, email, password, invite, lastSignIn }) => ({ id, email, joined: Boolean(password), inviteEnds: invite?.ends, lastSignIn }))
      .sort((a, b) => a.email.localeCompare(b.email));
  }

  /** Nobody can remove or reset themselves, so there is always someone who can sign in. */
  otherUser(id, me) {
    const user = Object.values(this.users()).find(u => u.id === id);
    if (!user) throw new Refused('That user is no longer on the list.', 404);
    if (user.id === me.id) throw new Refused('You cannot do that to your own sign-in. Use Security to change it.', 403);
    return user;
  }

  /** Saves someone who has yet to choose a password. Only a hash of the link's code is kept, so the link is shown once. */
  inviteUser(user) {
    const code = token(), ends = Date.now() + INVITE;
    this.saveUser({ ...user, invite: { hash: sha256(code), ends } });
    return { invite: code, email: user.email, ends, users: this.listUsers() };
  }

  invited(code) {
    const hash = sha256(String(code ?? ''));
    const user = Object.values(this.users()).find(u => u.invite && u.invite.ends > Date.now() && same(u.invite.hash, hash));
    if (!user) throw new Refused('This invitation link has been used or has run out. Ask for a new one.', 403);
    return user;
  }

  /** Checks the password and code together, and never says which one was wrong. Returns the user with the code used up. */
  async checkCredentials(user, visit, { password, code }) {
    const who = this.who(visit);
    this.checkLimit(who, 5);
    // An unknown email address takes as long to refuse as a wrong password, so it cannot be told apart.
    const right = await passwordMatches(String(password ?? '').slice(0, 200), user?.password || NO_PASSWORD);
    const codes = `code ${user?.id}`;
    if (right) this.checkLimit(codes, 10);
    const used = right ? this.useCode(user, tidyCode(code)) : null;
    if (!used) {
      // Wrong codes with the right password are also counted for the user, from any address, because
      // whoever is trying already has the password and could spread guesses over many addresses.
      this.countFailure(...(right ? [who, codes] : [who]));
      throw new Refused('Those details are not right. Check them, and use a fresh code from your phone.', 403);
    }
    this.saveUser(used);
    this.clearFailures(who, codes);
    return used;
  }

  useCode(user, code) {
    if (/^\d{6}$/.test(code)) {
      const lastStep = matchPhoneCode(user.secret, code, user.lastStep);
      return lastStep === null ? null : { ...user, lastStep };
    }
    const recovery = user.recovery.filter(h => h !== sha256(code));
    return recovery.length === user.recovery.length ? null : { ...user, recovery };
  }

  /** @param whose the user's id, or "setup" */
  startPhone(whose, email) {
    const secret = newSecret();
    this.kv.put(`new-phone ${whose}`, { secret, time: Date.now() });
    return { secret, uri: `otpauth://totp/${encodeURIComponent(`NB Equipment:${email}`)}?secret=${secret}&issuer=${encodeURIComponent('NB Equipment')}` };
  }

  confirmPhone(whose, code) {
    const key = `new-phone ${whose}`;
    const phone = this.kv.get(key);
    if (!phone || phone.time < Date.now() - 30 * MINUTE) throw new Refused('That took too long. Start again.');
    this.checkLimit(key, 10);
    const lastStep = matchPhoneCode(phone.secret, tidyCode(code));
    if (lastStep === null) {
      this.countFailure(key);
      throw new Refused('That code is not right. Use the newest code in your phone app.');
    }
    this.kv.delete(key);
    return { secret: phone.secret, lastStep };
  }

  /* ---------- Sessions ---------- */

  saveSessions(change) {
    const fresh = Object.entries(this.kv.get('sessions') || {}).filter(([, s]) => isFresh(s));
    const sessions = Object.fromEntries(fresh);
    change(sessions);
    this.kv.put('sessions', sessions);
  }

  /** Signs this browser in and returns the token its next requests must carry. */
  startSession(visit, user, signOutOthers = false) {
    const id = token(), csrf = token(), device = token().slice(0, 32);
    this.saveSessions(sessions => {
      for (const [key, s] of Object.entries(sessions)) if ((signOutOthers && s.user === user.id) || key === sha256(visit.session)) delete sessions[key];
      sessions[sha256(id)] = { user: user.id, csrf, started: Date.now(), seen: Date.now() };
    });
    this.saveUser({ ...this.users()[user.id], lastSignIn: Date.now() });
    visit.cookies.push(cookie('nb_admin', id), cookie('nb_device', `${device}.${sign(this.kv.get('access').deviceKey, device)}`, 180 * 86400));
    return csrf;
  }

  currentSession(visit) {
    const key = sha256(visit.session);
    const session = (this.kv.get('sessions') || {})[key];
    if (!session || !isFresh(session) || !this.users()[session.user]) return null;
    if (session.seen < Date.now() - MINUTE) this.saveSessions(sessions => { sessions[key].seen = Date.now(); });
    return session;
  }

  signOutUser(id) {
    this.saveSessions(sessions => { for (const [key, s] of Object.entries(sessions)) if (s.user === id) delete sessions[key]; });
  }

  /** The user who is signed in. */
  requireSession(visit) {
    const session = this.currentSession(visit);
    if (!session) throw new Refused('You have been signed out. Sign in again to carry on.', 401);
    if (!same(session.csrf, visit.csrf)) throw new Refused('Reload the page and try again.', 403);
    return this.users()[session.user];
  }
}

/** Matches no password. */
const NO_PASSWORD = { salt: '00'.repeat(16), hash: '' };

function checkEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new Refused('Enter an email address.');
  return email;
}

const isFresh = s => s.seen > Date.now() - IDLE && s.started > Date.now() - LONGEST;

/** A cookie for the admin site only. With no age, it goes when the browser closes. */
const cookie = (name, value, age) => `${name}=${value}; Path=/admin/; Secure; HttpOnly; SameSite=Strict${age === undefined ? '' : `; Max-Age=${age}`}`;

/** One home or office usually has a whole IPv6 range, so the range is counted. */
const addressRange = address => (address.includes(':') ? address.split(':').slice(0, 4).join(':') : address);

function parse(bytes) {
  let input;
  try { input = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Refused('Unknown request.'); }
  if (typeof input !== 'object' || input === null) throw new Refused('Unknown request.');
  return input;
}

/** Reads a request, and stops as soon as it is larger than allowed. */
async function readBody(request, limit) {
  const parts = [];
  let size = 0;
  for await (const part of request.body || []) {
    size += part.length;
    if (size > limit) throw new Refused('That is too large to send.', 413);
    parts.push(part);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
