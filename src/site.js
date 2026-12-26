// The website's one database: published content, earlier versions, uploaded photos, enquiries, and the admin account and its sessions.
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
    this.queue = Promise.resolve();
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
    const account = this.kv.get('account');
    const setupCode = this.env.SETUP_CODE || '';
    // Open for the first account, and again when the owner puts a new set-up code in Cloudflare.
    const setupOpen = !account || (setupCode !== '' && !same(sha256(setupCode), account.setupHash));

    // Open to anyone
    if (action === 'state') {
      const session = this.currentSession(visit);
      if (session && account) return this.editorState(session.csrf);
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
      const email = String(input.email ?? '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new Refused('Enter your email address.');
      const password = checkNewPassword(input.password);
      if (action === 'setup-start') return this.startPhone(email);
      const phone = this.confirmPhone(input.code);
      const { codes, hashes } = newRecoveryCodes();
      this.kv.put('account', { email, password: await hashPassword(password), ...phone, recovery: hashes, deviceKey: token(), setupHash: sha256(setupCode) });
      return { ...(await this.editorState(this.startSession(visit, true))), recovery: codes };
    }
    if (action === 'login') {
      if (!account) throw new Refused('The admin site is not set up yet.', 403);
      await this.checkCredentials(account, visit, input, true);
      return this.editorState(this.startSession(visit));
    }

    // Signed in only, from here down
    this.requireSession(visit);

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
        const checked = await this.checkCredentials(account, visit, input);
        this.kv.put('account', { ...checked, password: await hashPassword(password) });
        return { csrf: this.startSession(visit, true) };
      }

      case 'phone-start':
        await this.checkCredentials(account, visit, input);
        return this.startPhone(account.email);

      case 'phone-finish': {
        const phone = this.confirmPhone(input.code);
        const { codes, hashes } = newRecoveryCodes();
        this.kv.put('account', { ...account, ...phone, recovery: hashes });
        return { csrf: this.startSession(visit, true), recovery: codes };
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

  async editorState(csrf) {
    return { state: 'in', csrf, ...(await this.current()) };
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
   * someone else's failures (from a shared address, for example) cannot block the owner.
   */
  who({ device, address }) {
    const account = this.kv.get('account');
    const [id, mark] = device.split('.');
    if (account && id && mark && same(sign(account.deviceKey, id), mark)) return `device ${id}`;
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

  /* ---------- Account ---------- */

  /** Checks the password and code together, and never says which one was wrong. Returns the account with the code used up. */
  async checkCredentials(account, visit, { email, password, code }, needsEmail = false) {
    const who = this.who(visit);
    this.checkLimit(who, 5);
    this.checkLimit('code', 10);
    const known = !needsEmail || same(String(email ?? '').trim().toLowerCase(), account.email);
    const right = (await passwordMatches(String(password ?? '').slice(0, 200), account.password)) && known;
    const used = right ? this.useCode(account, tidyCode(code)) : null;
    if (!used) {
      // Wrong codes with the right password are also counted for everyone together, because whoever is
      // trying already has the password and could spread guesses over many addresses.
      this.countFailure(...(right ? [who, 'code'] : [who]));
      throw new Refused('Those details are not right. Check them, and use a fresh code from your phone.', 403);
    }
    this.kv.put('account', used);
    this.clearFailures(who, 'code');
    return used;
  }

  useCode(account, code) {
    if (/^\d{6}$/.test(code)) {
      const lastStep = matchPhoneCode(account.secret, code, account.lastStep);
      return lastStep === null ? null : { ...account, lastStep };
    }
    const recovery = account.recovery.filter(h => h !== sha256(code));
    return recovery.length === account.recovery.length ? null : { ...account, recovery };
  }

  startPhone(email) {
    const secret = newSecret();
    this.kv.put('new-phone', { secret, time: Date.now() });
    return { secret, uri: `otpauth://totp/${encodeURIComponent(`NB Equipment:${email}`)}?secret=${secret}&issuer=${encodeURIComponent('NB Equipment')}` };
  }

  confirmPhone(code) {
    const phone = this.kv.get('new-phone');
    if (!phone || phone.time < Date.now() - 30 * MINUTE) throw new Refused('That took too long. Start again.');
    this.checkLimit('new-phone', 10);
    const lastStep = matchPhoneCode(phone.secret, tidyCode(code));
    if (lastStep === null) {
      this.countFailure('new-phone');
      throw new Refused('That code is not right. Use the newest code in your phone app.');
    }
    this.kv.delete('new-phone');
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
  startSession(visit, signOutOthers = false) {
    const id = token(), csrf = token(), device = token().slice(0, 32);
    this.saveSessions(sessions => {
      for (const key of Object.keys(sessions)) if (signOutOthers || key === sha256(visit.session)) delete sessions[key];
      sessions[sha256(id)] = { csrf, started: Date.now(), seen: Date.now() };
    });
    visit.cookies.push(cookie('nb_admin', id), cookie('nb_device', `${device}.${sign(this.kv.get('account').deviceKey, device)}`, 180 * 86400));
    return csrf;
  }

  currentSession(visit) {
    const key = sha256(visit.session);
    const session = (this.kv.get('sessions') || {})[key];
    if (!session || !isFresh(session)) return null;
    if (session.seen < Date.now() - MINUTE) this.saveSessions(sessions => { sessions[key].seen = Date.now(); });
    return session;
  }

  requireSession(visit) {
    const session = this.currentSession(visit);
    if (!session) throw new Refused('You have been signed out. Sign in again to carry on.', 401);
    if (!same(session.csrf, visit.csrf)) throw new Refused('Reload the page and try again.', 403);
  }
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
