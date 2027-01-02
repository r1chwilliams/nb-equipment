// The admin screens. They edit a copy of the website's content, and "Publish" sends it to the server to be checked and saved.
import { newId, PRIVACY } from '../js/pages.js';
import { isLink, richEditor } from './editor.js';

(() => {
  const app = document.getElementById('app'), toastBox = document.getElementById('toast');
  let csrf = '', version = '', doc = null, me = null, saved = '', view = 'enquiries', item = null, model = null, status, publishButton;

  /* ---------- Small helpers ---------- */

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el && k !== 'list') el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...kids.flat().filter(k => k !== null && k !== undefined));
    return el;
  }

  const ICONS = { up: 'M10 16V4M5 9l5-5 5 5', down: 'M10 4v12M5 11l5 5 5-5', bin: 'M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11', close: 'M5 5l10 10M15 5L5 15',
    bold: 'M6 4h5a3 3 0 0 1 0 6H6zM6 10h6a3 3 0 0 1 0 6H6z', italic: 'M8 4h6M6 16h6M11 4L9 16', link: 'M8.5 11.5a3 3 0 0 0 4.3 0l2.4-2.4a3 3 0 0 0-4.3-4.3l-.9.9M11.5 8.5a3 3 0 0 0-4.3 0l-2.4 2.4a3 3 0 0 0 4.3 4.3l.9-.9',
    bullets: 'M8 5h9M8 10h9M8 15h9M3.5 5h.01M3.5 10h.01M3.5 15h.01', numbers: 'M9 5h8M9 10h8M9 15h8M3 4l1.5-1v5M3 12.5c.3-1.3 2.6-1.2 2.4.2C5.3 13.8 3 15 3 16h2.6',
    indent: 'M9 5h8M9 10h8M9 15h8M3 7l3 3-3 3', outdent: 'M9 5h8M9 10h8M9 15h8M6 7l-3 3 3 3', undo: 'M7 4L3 8l4 4M3 8h8a4.5 4.5 0 0 1 0 9H8', redo: 'M13 4l4 4-4 4M17 8H9a4.5 4.5 0 0 0 0 9h3' };
  function icon(name, label, onclick, disabled = false) {
    const b = h('button', { type: 'button', className: 'icon', title: label, 'aria-label': label, onclick, disabled });
    b.innerHTML = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
    return b;
  }

  const button = (text, onclick, main) => h('button', { type: 'button', className: main ? 'btn main' : 'btn', onclick }, text);
  const src = path => '../' + path;
  const copy = value => JSON.parse(JSON.stringify(value));

  let toastTimer;
  function toast(text, { bad = false, action = null } = {}) {
    toastBox.replaceChildren(h('span', {}, text), ...(action ? [h('button', { type: 'button', onclick: () => { toastBox.className = ''; action[1](); } }, action[0])] : []));
    toastBox.className = bad ? 'on bad' : 'on';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastBox.className = ''; }, action || bad ? 9000 : 4000);
  }

  async function ask(what, body = {}) {
    const isPhoto = body instanceof Blob;
    let res, answer;
    try {
      res = await fetch('api?do=' + what, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'X-CSRF': csrf, 'Content-Type': isPhoto ? body.type : 'application/json' },
        body: isPhoto ? body : JSON.stringify(body),
      });
      answer = await res.json();
    } catch {
      throw new Error('The web server did not answer. Check your connection and try again.');
    }
    if (!res.ok) throw Object.assign(new Error(answer.error || 'Something went wrong. Try again.'), { status: res.status });
    if (answer.csrf) csrf = answer.csrf;
    return answer;
  }

  /** Asks as a signed-in user. If the session has ended, signs in over the top, so no typing is lost. */
  async function askIn(what, body) {
    try { return await ask(what, body); } catch (e) {
      if (e.status !== 401) throw e;
      await signInAgain();
      return ask(what, body);
    }
  }

  /* ---------- Signing in and setting up ---------- */

  const input = (label, props, note) => h('label', { className: 'fld' }, label, note ? h('small', {}, note) : null, h('input', { required: true, ...props }));
  const emailField = () => input('Email', { name: 'email', type: 'email', autocomplete: 'username' });
  const codeField = (note, name = 'code') => input('6-digit code', { name, autocomplete: 'one-time-code', autocapitalize: 'off', spellcheck: false, maxLength: 30 }, note);
  const newPasswordField = (label, name) => input(label, { name, type: 'password', autocomplete: 'new-password', minLength: 12, maxLength: 200 }, 'At least 12 characters. Three or four unrelated words work well.');

  function form(kids, submitText, onsubmit) {
    const error = h('div', { className: 'error', role: 'alert', hidden: true });
    const send = h('button', { className: 'btn main' }, submitText);
    return h('form', {
      onsubmit: async e => {
        e.preventDefault();
        error.hidden = true;
        send.disabled = true;
        try { await onsubmit(Object.fromEntries(new FormData(e.target)), e.target); } catch (err) {
          error.textContent = err.message;
          error.hidden = false;
          const code = e.target.elements.code;
          if (code) code.value = '';
        }
        send.disabled = false;
      },
    }, kids, error, send);
  }

  const pane = (title, ...kids) => h('main', { className: 'pane' }, h('img', { className: 'logo', src: '../images/logo.png', alt: 'NB Equipment' }), h('h1', { tabIndex: -1 }, title), ...kids);

  function door(...args) {
    const p = pane(...args);
    app.replaceChildren(h('div', { className: 'door' }, p));
    const first = p.querySelector('input');
    (first || p.querySelector('h1')).focus();
  }

  const loginForm = done => form([
    emailField(),
    input('Password', { name: 'password', type: 'password', autocomplete: 'current-password' }),
    codeField('From the authenticator app on your phone. No phone? Type one of your recovery codes.'),
  ], 'Sign in', async values => done(await ask('login', values)));

  const showLogin = () => door('Sign in', loginForm(enter));

  function signInAgain() {
    return new Promise((resolve, reject) => {
      const box = h('dialog', { className: 'door-dialog' });
      const f = loginForm(() => { resolve(); box.close(); });
      box.append(pane('Sign in again', h('p', { className: 'hint' }, 'You were signed out. Your changes are still here.'), f, button('Cancel', () => box.close())));
      box.addEventListener('close', () => { box.remove(); reject(new Error('Not signed in, so nothing was sent.')); });
      document.body.append(box);
      box.showModal();
    });
  }

  function phoneSteps({ secret, uri }) {
    const qr = qrcode(0, 'M');
    qr.addData(uri);
    qr.make();
    return [
      h('p', {}, 'Scan this with an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator.'),
      h('img', { className: 'qr', src: qr.createDataURL(5, 20), alt: 'QR code for your authenticator app' }),
      h('p', { className: 'hint' }, 'Or type this key into the app: ', h('code', {}, secret.match(/.{1,4}/g).join(' '))),
    ];
  }

  const recoverySteps = (codes, done) => [
    h('p', {}, 'Save these recovery codes somewhere safe, away from your phone. Each one signs you in once if you lose your phone. They are not shown again.'),
    h('div', { className: 'codes' }, codes.map(c => h('code', {}, c))),
    h('div', { className: 'row' }, button('Copy codes', async () => {
      try { await navigator.clipboard.writeText(codes.join('\n')); toast('Codes copied'); } catch { toast('Copying is blocked here. Select the codes instead.', { bad: true }); }
    }), button('I have saved them', done, true)),
  ];

  /** Connects a phone and shows the recovery codes: the last steps of set-up and of joining. */
  async function connectPhone(what, values) {
    const phone = await ask(what + '-start', values);
    door('Connect your phone', ...phoneSteps(phone), form([codeField('Shown in the app after you scan.')], 'Finish set-up', async ({ code }) => {
      const answer = await ask(what + '-finish', { ...values, code });
      history.replaceState(null, '', location.pathname);
      door('Save your recovery codes', ...recoverySteps(answer.recovery, () => enter(answer)));
    }));
  }

  async function showInvite(invite) {
    let email;
    try { ({ email } = await ask('invite', { invite })); } catch (e) {
      return door('This link cannot be used', h('p', {}, e.message), button('Go to sign in', () => { location.href = location.pathname; }, true));
    }
    door('Join the admin site', h('p', {}, 'Choose a password for ', h('strong', {}, email), '. You need an authenticator app on your phone for the next step.'),
      form([h('input', { type: 'email', name: 'email', autocomplete: 'username', value: email, hidden: true }), newPasswordField('Choose a password', 'password')],
        'Continue', ({ password }) => connectPhone('invite', { invite, password })));
  }

  const showSetup = ready => door('Set up your admin site',
    ready ? h('p', {}, 'Type the set-up code you saved in Cloudflare as ', h('code', {}, 'SETUP_CODE'), '.')
      : h('p', {}, 'First, prove the website is yours. In Cloudflare, open the ', h('code', {}, 'nb-equipment'), ' Worker, then Settings, then Variables and Secrets. Add a secret named ', h('code', {}, 'SETUP_CODE'), ' with at least 12 characters of your choice, and deploy it. Then reload this page.'),
    !ready ? button('Reload', () => location.reload(), true) : form([
      input('Set-up code', { name: 'setup', autocomplete: 'off', spellcheck: false }),
      emailField(),
      newPasswordField('Choose a password', 'password'),
    ], 'Continue', values => connectPhone('setup', values)));

  /* ---------- Frame ---------- */

  const isDirty = () => doc !== null && JSON.stringify(doc) !== saved;

  function changed() {
    const dirty = isDirty();
    publishButton.disabled = !dirty;
    status.textContent = dirty ? 'Not published yet' : 'Everything is published';
    status.className = dirty ? 'status dirty' : 'status';
  }

  function enter(answer) {
    ({ version, user: me } = answer);
    doc = answer.content;
    saved = JSON.stringify(doc);
    status = h('span', { className: 'status', role: 'status' });
    publishButton = button('Publish', publish, true);
    app.replaceChildren(
      h('header', { className: 'top' },
        h('img', { src: '../images/logo.png', alt: 'NB Equipment admin' }), status,
        h('a', { className: 'btn view-site', href: '../', target: '_blank' }, 'View website'),
        h('button', { type: 'button', className: 'btn out', onclick: signOut }, 'Sign out'), publishButton),
      h('div', { className: 'frame' }, h('nav', { className: 'side', 'aria-label': 'Admin' }), h('main', { id: 'view' })));
    changed();
    go(view);
  }

  function signOut() {
    if (isDirty()) toast('Signing out loses the changes you have not published.', { bad: true, action: ['Sign out anyway', leave] });
    else leave();
  }

  async function leave() {
    try { await ask('logout'); } catch (e) { if (e.status !== 401) return toast(e.message, { bad: true }); }
    toastBox.className = '';
    doc = null;
    showLogin();
  }

  async function publish() {
    publishButton.disabled = true;
    status.textContent = 'Publishing…';
    const sent = JSON.stringify(doc);
    try {
      const answer = await askIn('publish', { version, content: doc });
      version = answer.version;
      // Keep anything typed while it was sending.
      if (JSON.stringify(doc) === sent) { replaceDoc(answer.content); saved = JSON.stringify(doc); } else saved = sent;
      toast('Published. Your website is up to date.');
    } catch (e) {
      toast(e.message, { bad: true });
    }
    changed();
  }

  /** Swaps in new content without losing the user's place. */
  function replaceDoc(next) {
    const at = item && doc[view] ? doc[view].indexOf(item) : -1, modelAt = model ? item.models.indexOf(model) : -1;
    doc = next;
    if (item) item = (doc[view] || [])[at] || null;
    if (model) model = item?.models[modelAt] || null;
    render();
  }

  addEventListener('beforeunload', e => { if (isDirty()) e.preventDefault(); });

  /** Opens a screen, an entry in its list, or a machine in a range. */
  function go(to, open = null, openModel = null) {
    view = to;
    item = open;
    model = openModel;
    render();
    scrollTo(0, 0);
    document.querySelector('#view h1').focus({ preventScroll: true });
  }

  function render() {
    document.querySelector('.side').replaceChildren(...Object.entries(VIEWS).flatMap(([id, [label]]) => {
      const b = h('button', { type: 'button', onclick: () => go(id) }, label);
      if (id === view) b.setAttribute('aria-current', 'page');
      return id === 'versions' ? [h('hr'), b] : [b];
    }));
    document.getElementById('view').replaceChildren(h('div', { className: 'view' }, ...VIEWS[view][1]()));
  }

  /** Removes something, with the chance to take it back. */
  function remove(what, change) {
    const before = copy(doc), wasView = view, at = item ? doc[view].indexOf(item) : -1;
    change();
    render();
    changed();
    toast(`${what} removed`, { action: ['Undo', () => { doc = before; go(wasView, at < 0 ? null : doc[wasView][at]); changed(); }] });
  }

  /* ---------- Fields ---------- */

  const head = (title, note, ...actions) => h('div', { className: 'head' }, h('h1', { tabIndex: -1 }, title), ...actions, note ? h('p', { className: 'hint' }, note) : null);
  const box = (title, ...kids) => h('section', { className: 'box' }, title ? h('h2', {}, title) : null, ...kids);

  function text(label, on, key, max, { note, area = false, oninput } = {}) {
    const field = h(area ? 'textarea' : 'input', { value: on[key], maxLength: max, oninput: () => { on[key] = field.value; changed(); if (oninput) oninput(); } });
    return h('label', { className: 'fld' }, label, note ? h('small', {}, note) : null, field);
  }

  function select(label, options, value, onpick) {
    const field = h('select', { onchange: () => { onpick(field.value); changed(); } }, options.map(([v, t]) => h('option', { value: v }, t)));
    field.value = value;
    return h('label', { className: 'fld' }, label, field);
  }

  function photo(label, on, key, { logo = false, optional = false } = {}) {
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    const wrap = h('div', { className: logo ? 'photo logos' : 'photo' });
    const set = path => { on[key] = path; changed(); draw(); };
    const upload = button('Upload', () => file.click());
    const draw = () => wrap.replaceChildren(
      on[key] ? h('img', { src: src(on[key]), alt: 'Current ' + label.toLowerCase() }) : h('div', { className: 'blank' }, 'None chosen'),
      h('div', { className: 'row' }, upload, button('Choose existing', () => pickPhoto(set).catch(e => toast(e.message, { bad: true }))),
        optional && on[key] ? button('Remove', () => set('')) : null), file);
    file.addEventListener('change', async () => {
      if (!file.files[0]) return;
      upload.disabled = true;
      upload.textContent = 'Uploading…';
      try {
        set((await askIn('upload', await shrink(file.files[0]))).path);
      } catch (e) { toast(e.message, { bad: true }); }
      file.value = '';
      upload.disabled = false;
      upload.textContent = 'Upload';
    });
    draw();
    return h('div', { className: 'fld', role: 'group', 'aria-label': label }, label, wrap);
  }

  /** Makes a photo web-sized before it is sent, so pictures straight from a phone work. */
  async function shrink(file) {
    let bitmap;
    try { bitmap = await createImageBitmap(file); } catch { throw new Error('That file cannot be read as a photo. Use a JPEG or PNG.'); }
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = h('canvas', { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) });
    const pen = canvas.getContext('2d');
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let clear = false;
    if (file.type !== 'image/jpeg') {
      const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 3; i < data.length && !clear; i += 4) clear = data[i] < 250;
    }
    const type = clear ? 'image/png' : 'image/jpeg';
    return new Promise(done => canvas.toBlob(done, type, .88));
  }

  async function pickPhoto(set) {
    const { photos } = await askIn('photos');
    const d = h('dialog', { 'aria-label': 'Choose a photo', onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } },
      h('div', { className: 'head' }, h('h2', {}, 'Choose a photo'), icon('close', 'Close', () => d.close())),
      h('div', { className: 'picker' }, photos.map(p => h('button', { type: 'button', onclick: () => { set(p); d.close(); } }, h('img', { src: src(p), alt: p.split('/').pop(), loading: 'lazy' })))));
    document.body.append(d);
    d.showModal();
  }

  const moveTools = (list, i, what, redraw, { min = 0, onremove } = {}) => {
    const swap = to => { [list[i], list[to]] = [list[to], list[i]]; changed(); redraw(); };
    return h('div', { className: 'tools' },
      icon('up', `Move ${what} up`, () => swap(i - 1), i === 0),
      icon('down', `Move ${what} down`, () => swap(i + 1), i === list.length - 1),
      icon('bin', `Remove ${what}`, onremove || (() => { list.splice(i, 1); changed(); redraw(); }), list.length <= min));
  };

  /** A short list edited in place, such as menu items. */
  function parts(list, what, fields, blank, max, stack = false) {
    const wrap = h('div');
    const draw = () => wrap.replaceChildren(
      ...list.map((one, i) => h('div', { className: 'part' }, h('div', { className: stack ? 'in stack' : 'in' }, ...fields(one, draw)), moveTools(list, i, `${what} ${i + 1}`, draw))),
      list.length < max ? h('div', { className: 'row' }, button(`Add ${what}`, () => { list.push(blank()); changed(); draw(); const all = wrap.querySelectorAll('.part'); all[all.length - 1].querySelector('input').focus(); })) : '');
    draw();
    return wrap;
  }

  /** A list whose entries open on their own screen. */
  function entries(list, open, title, image, line, { min = 0, onremove, logos = false } = {}) {
    if (!list.length) return h('div', { className: 'list' }, h('div', { className: 'empty' }, 'Nothing here yet.'));
    return h('div', { className: 'list' }, list.map((one, i) => {
      const name = one[title] || 'Untitled';
      return h('div', { className: 'item' },
        h('button', { type: 'button', className: logos ? 'open logos' : 'open', onclick: () => open(one) },
          one[image] ? h('img', { src: src(one[image]), alt: '' }) : h('img', { alt: '' }),
          h('span', {}, h('strong', {}, name), h('span', { className: 'hint' }, line(one, i)))),
        moveTools(list, i, name, render, { min, onremove: () => remove(name, () => { list.splice(i, 1); if (onremove) onremove(one); }) }));
    }));
  }

  /** The list an entry is in: a range's machines, or one of the main lists. */
  const listOf = (content, key, range) => (range ? content[key].find(x => x.id === range.id)?.models || [] : content[key]);
  const pageOf = (key, one, range) => `#/${key}/${range ? range.id + '/' : ''}${one.id}`;

  /** The field an entry's web address is made from. The address is fixed once published, so links to it keep working. */
  function titleField(label, key, one, field, max, { note, range } = {}) {
    const fixed = listOf(JSON.parse(saved), key, range).some(x => x.id === one.id);
    const address = h('p', { className: 'hint' });
    const showAddress = () => address.replaceChildren('Web address: ', ...(fixed ? [h('a', { href: '..' + pageOf(key, one, range).slice(1), target: '_blank' }, pageOf(key, one, range).slice(1))] : [pageOf(key, one, range).slice(1), ' (fixed once you publish)']));
    if (key !== 'quotes') showAddress();
    return [text(label, one, field, max, { note, oninput: () => {
      if (fixed) return;
      const old = pageOf(key, one, range), oldId = one.id;
      one.id = newId(one[field], listOf(doc, key, range).filter(x => x !== one));
      const now = pageOf(key, one, range);
      for (const l of [...doc.menu, ...doc.footer.links]) if (l.link === old || l.link.startsWith(old + '/')) l.link = now + l.link.slice(old.length);
      if (key === 'machines' && !range) for (const n of doc.needs) if (n.machine === oldId) n.machine = one.id;
      if (key !== 'quotes') showAddress();
      changed();
    } }), key === 'quotes' ? null : address];
  }

  function add(key, one, name) {
    one.id = newId(name, doc[key]);
    key === 'news' ? doc[key].unshift(one) : doc[key].push(one);
    changed();
    go(key, one);
  }

  /** Takes a removed page, and any pages under it, out of the menu and footer. */
  const dropLinks = page => {
    const stays = l => l.link !== page && !l.link.startsWith(page + '/');
    doc.menu = doc.menu.filter(stays);
    doc.footer.links = doc.footer.links.filter(stays);
  };
  const back = label => h('button', { type: 'button', className: 'back', onclick: () => go(view) }, '← ' + label);

  /* ---------- Screens ---------- */

  const niceDate = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  function newsView() {
    if (item) {
      const story = h('textarea', { className: 'long', value: item.body.join('\n\n'), oninput: () => { item.body = story.value.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean); changed(); } });
      return [back('All news'), head(item.title || 'New story'), box('',
        titleField('Headline', 'news', item, 'title', 140),
        text('Category', item, 'topic', 30, { note: 'Optional. For example: Orders, Installations, Product news or Partnerships.' }),
        h('label', { className: 'fld' }, 'Date', h('small', {}, 'Optional. Shown with the story.'), dateInput(item)),
        text('Summary', item, 'short', 300, { area: true, note: 'One or two sentences, shown on the home page and the news page.' }),
        photo('Photo', item, 'img'),
        h('label', { className: 'fld' }, 'Story', h('small', {}, 'Leave an empty line between paragraphs.'), story))];
    }
    return [
      head('News', 'The first three stories show on the home page, and the top one is the large one.', button('Add a story', () => add('news', { id: '', title: '', topic: '', date: today(), img: '', short: '', body: [] }, 'story'), true)),
      entries(doc.news, n => go('news', n), 'title', 'img', (n, i) => [i === 0 ? 'Main story on the home page' : i < 3 ? 'On the home page' : 'On the news page', n.date && niceDate(n.date)].filter(Boolean).join(' · '), { onremove: n => dropLinks('#/news/' + n.id) }),
    ];
  }

  function dateInput(on) {
    const field = h('input', { type: 'date', value: on.date, oninput: () => { on.date = field.value; changed(); } });
    return field;
  }

  function machinesView() {
    if (model) return machineView(item, model);
    if (item) return rangeView(item);
    return [
      head('Machines', 'Your machine ranges, in the order they appear on the home page. Open a range to edit the machines in it.', button('Add a range', () => add('machines', { id: '', name: '', maker: '', img: '', line: '', intro: '', makerLogo: '', uses: '', makerText: '', models: [] }, 'range'), true)),
      entries(doc.machines, m => go('machines', m), 'name', 'img', m => [m.maker, m.models.length === 1 ? '1 machine' : `${m.models.length} machines`].filter(Boolean).join(' · '), { min: 1, onremove: m => { doc.needs = doc.needs.filter(n => n.machine !== m.id); dropLinks('#/machines/' + m.id); } }),
    ];
  }

  function rangeView(range) {
    const addMachine = () => {
      const one = { id: newId('machine', range.models), name: '', text: '', img: '', about: '', features: '', specs: '' };
      range.models.push(one);
      changed();
      go('machines', range, one);
    };
    return [back('All ranges'), head(range.name || 'New range'),
      box('Machines in this range', h('p', { className: 'hint' }, 'Each one has its own page on the website.'),
        entries(range.models, d => go('machines', range, d), 'name', 'img', d => d.text, { onremove: d => dropLinks(`#/machines/${range.id}/${d.id}`) }),
        range.models.length < 40 ? h('div', { className: 'row' }, button('Add a machine', addMachine)) : null),
      box('About the range',
        titleField('Name', 'machines', range, 'name', 80),
        text('Made by', range, 'maker', 100, { note: 'For example: Magic MP, Italy. Also listed under the manufacturers on the home page.' }),
        photo('Manufacturer’s logo (optional)', range, 'makerLogo', { logo: true, optional: true }),
        text('One-line summary', range, 'line', 160, { note: 'Shown under the range’s photo on the home page.' }),
        text('Introduction', range, 'intro', 600, { area: true, note: 'Shown at the top of the range’s own page.' }),
        text('Typical uses', range, 'uses', 300, { area: true, note: 'Optional. Put each use on its own line.' }),
        text('About the manufacturer', range, 'makerText', 400, { area: true, note: 'Optional. One or two sentences.' }),
        photo('Photo', range, 'img'))];
  }

  const machineView = (range, one) => [
    h('button', { type: 'button', className: 'back', onclick: () => go('machines', range) }, '← ' + (range.name || 'New range')),
    head(one.name || 'New machine'),
    box('',
      titleField('Name', 'machines', one, 'name', 120, { range }),
      text('Summary', one, 'text', 600, { area: true, note: 'One sentence. Shown under the name, on the range’s page and in search results.' }),
      photo('Photo (optional)', one, 'img', { optional: true }),
      text('Description', one, 'about', 3000, { area: true, note: 'Optional. Leave an empty line between paragraphs.' }),
      text('Key features', one, 'features', 1500, { area: true, note: 'Optional. Put each feature on its own line.' }),
      text('Specifications', one, 'specs', 1500, { area: true, note: 'Optional. One on each line, with a colon after its name. For example, Capacity: 200 sleeves' })),
  ];

  const rangeOptions = () => doc.machines.map(m => [m.id, m.name || 'Untitled range']);

  const homeView = () => [
    head('Home page', 'The words on the home page, from top to bottom.'),
    box('Opening', text('Main heading', doc.home, 'heroTitle', 90, { note: 'If it has more than one sentence, each goes on its own line and the last is underlined in red.' }), text('Text', doc.home, 'heroText', 300, { area: true })),
    box('Machine finder', text('Heading', doc.home, 'finderTitle', 80),
      parts(doc.needs, 'button', n => [text('Button text', n, 'label', 40), select('Shows this range', rangeOptions(), n.machine, v => { n.machine = v; })], () => ({ label: '', machine: doc.machines[0].id }), 12)),
    box('Reasons to choose you', parts(doc.home.facts, 'reason', f => [text('Heading', f, 'title', 60), text('Text', f, 'text', 200, { area: true })], () => ({ title: '', text: '' }), 4, true)),
    box('Manufacturers', h('p', { className: 'hint' }, 'The names and logos come from each machine range.'), text('Heading', doc.home, 'makersTitle', 80), text('Text', doc.home, 'makersText', 300, { area: true })),
    box('Machines', text('Heading', doc.home, 'machinesTitle', 80), text('Text', doc.home, 'machinesText', 400, { area: true })),
    box('News', text('Heading', doc.home, 'newsTitle', 80)),
    box('Customer quotes', text('Heading', doc.home, 'customersTitle', 80)),
    box('Your team', text('Heading', doc.home, 'teamTitle', 80), text('Text', doc.home, 'teamText', 1000, { area: true }),
      parts(doc.team, 'person', p => [text('Name', p, 'name', 80), text('Job title', p, 'role', 80), photo('Photo', p, 'img')], () => ({ name: '', role: '', img: '' }), 12)),
  ];

  function quotesView() {
    if (item) return [back('All quotes'), head(item.company || 'New quote'), box('',
      titleField('Company', 'quotes', item, 'company', 80),
      text('Quote', item, 'text', 600, { area: true, note: 'Quote marks are added for you.' }),
      text('Person', item, 'who', 80), text('Their role', item, 'role', 200), photo('Company logo', item, 'logo', { logo: true }))];
    return [
      head('Customer quotes', 'Shown on the home page. The first one is open when the page loads.', button('Add a quote', () => add('quotes', { id: '', company: '', logo: '', text: '', who: '', role: '' }, 'customer'), true)),
      entries(doc.quotes, q => go('quotes', q), 'company', 'logo', q => q.who, { logos: true }),
    ];
  }

  /** The website's own pages and sections, for choosing where a link goes. */
  const ownPages = () => [['#top', 'Top of the home page'], ['#machines', 'Home page: machines'], ['#news', 'Home page: news'], ['#customers', 'Home page: customer quotes'], ['#people', 'Home page: your team'], ['#enquire', 'Enquiry form'], ['#/news', 'All news'], ['#' + PRIVACY, 'Privacy policy'],
      ...doc.machines.flatMap(m => [['#/machines/' + m.id, 'Range: ' + (m.name || 'Untitled')], ...m.models.map(d => [`#/machines/${m.id}/${d.id}`, 'Machine: ' + (d.name || 'Untitled')])]), ...doc.news.map(n => ['#/news/' + n.id, 'Story: ' + (n.title || 'Untitled')])];

  function linkFields(l, draw) {
    const pages = ownPages();
    const own = !pages.some(([v]) => v === l.link);
    return [text('Text', l, 'label', 40),
      select('Goes to', [...pages, ['', 'Another web address']], own ? '' : l.link, v => { l.link = v || 'https://'; draw(); }),
      own ? text('Web address', l, 'link', 500, { note: 'Starts with https://' }) : null];
  }
  const links = (list, what, max) => parts(list, what, linkFields, () => ({ label: '', link: '#machines' }), max);

  const menuView = () => [
    head('Menu', 'The links across the top of every page. The phone number and Enquire button are always there.'),
    box('', links(doc.menu, 'menu item', 7)),
  ];

  const footerView = () => [
    head('Footer', 'The red and black areas at the bottom of every page. Your machine ranges and menu are listed there for you.'),
    box('', text('Heading', doc.footer, 'title', 100), text('Phone number', doc.footer, 'phone', 30, { note: 'Also shown at the top of every page.' }), text('Company details', doc.footer, 'company', 300, { area: true, note: 'Put the name, the address and the company number on separate lines. The website adds the icons.' })),
    box('Links', h('p', { className: 'hint' }, 'YouTube and LinkedIn links show as icons, and the privacy policy goes in the bottom line. Other links get their own column.'), links(doc.footer.links, 'link', 10)),
  ];

  /** Asks where a link in formatted text goes. Gives back its address, '' to remove the link, or null if nothing was chosen. */
  function pickLink(link, isNew) {
    return new Promise(resolve => {
      let answer = null;
      const pages = ownPages(), other = !pages.some(([v]) => v === link);
      const typed = h('input', { name: 'typed', value: other ? link.replace(/^(mailto|tel):/, '') : '', maxLength: 500, autocapitalize: 'off', spellcheck: false });
      const typedField = h('label', { className: 'fld' }, 'Address', h('small', {}, 'A web address, an email address or a phone number.'), typed);
      const to = h('select', { name: 'to', onchange: () => { typedField.hidden = Boolean(to.value); if (!to.value) typed.focus(); } }, [['', 'A web, email or phone address'], ...pages].map(([v, t]) => h('option', { value: v }, t)));
      to.value = other ? '' : link;
      typedField.hidden = !other;
      const d = h('dialog', { className: 'link-dialog', 'aria-label': 'Link', onclose: () => { d.remove(); resolve(answer); } },
        h('div', { className: 'head' }, h('h2', {}, 'Link'), icon('close', 'Close', () => d.close())),
        isNew && !link ? h('p', { className: 'hint' }, 'To turn words into a link, close this and select them first. Otherwise the address itself is added.') : null,
        form([h('label', { className: 'fld' }, 'Goes to', to), typedField], 'Save link', async () => {
          const chosen = to.value || fullLink(typed.value.trim());
          if (!isLink(chosen)) throw new Error('Type a full address. For example, www.ico.org.uk, name@example.co.uk or 0117 382 8922.');
          answer = chosen;
          d.close();
        }),
        link ? h('div', { className: 'row' }, button('Remove link', () => { answer = ''; d.close(); })) : null);
      document.body.append(d);
      d.showModal();
      if (other) typed.focus();
    });
  }

  /** Lets people type an address the way they would write it. */
  function fullLink(typed) {
    if (/^[^\s@:/]+@[^\s@/]+\.[^\s@/]+$/.test(typed)) return 'mailto:' + typed;
    if (/^\+?[\d ()]{6,}$/.test(typed)) return 'tel:' + typed.replace(/[()]/g, '');
    if (/^[^\s:/@#]+\.[^\s:@]+$/.test(typed)) return 'https://' + typed;
    return typed.startsWith('#') ? '' : typed;
  }

  const privacyView = () => [
    head('Privacy policy', 'Its own page on the website, linked from the enquiry form. The date at the end of the text does not change by itself.', h('a', { className: 'btn', href: '..' + PRIVACY, target: '_blank' }, 'View page')),
    box('', text('Title', doc.privacy, 'title', 80),
      h('div', { className: 'fld', role: 'group', 'aria-label': 'Text' }, 'Text', richEditor({ h, icon, label: 'Privacy policy text', html: doc.privacy.body, pickLink, onchange: html => { doc.privacy.body = html; changed(); } }))),
  ];

  function enquiriesView() {
    const wrap = h('div', { className: 'enquiries' }, h('div', { className: 'list' }, h('div', { className: 'empty' }, 'Loading…')));
    const draw = ({ enquiries, emailOn }) => wrap.replaceChildren(
      ...(emailOn ? [] : [h('p', { className: 'notice' }, 'Enquiries are kept here but not emailed to you yet. The README in the website’s GitHub repository explains how to turn email on.')]),
      ...(enquiries.length ? enquiries.map(q => box(q.company ? `${q.name}, ${q.company}` : q.name,
        h('p', { className: 'hint' }, [new Date(q.received).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' }), [q.machine, q.model].filter(Boolean).join(', '), q.type, emailOn && !q.emailed ? 'Not emailed' : ''].filter(Boolean).join(' · ')),
        h('p', { className: 'message' }, q.need),
        h('div', { className: 'row' },
          h('a', { className: 'btn', href: `mailto:${encodeURIComponent(q.email)}` }, q.email),
          q.phone ? h('a', { className: 'btn', href: `tel:${q.phone.replace(/[^\d+]/g, '')}` }, q.phone) : null,
          button('Delete', () => toast(`Delete the enquiry from ${q.name}? This cannot be undone.`, { bad: true, action: ['Delete', () => askIn('enquiry-delete', { id: q.id }).then(load).catch(e => toast(e.message, { bad: true }))] })))))
        : [h('div', { className: 'list' }, h('div', { className: 'empty' }, 'No enquiries yet. They appear here as soon as someone sends the form.'))]));
    const load = () => askIn('enquiries').then(draw).catch(e => wrap.replaceChildren(h('div', { className: 'error', role: 'alert' }, e.message)));
    load();
    return [head('Enquiries', 'Sent from the form on your website.'), wrap];
  }

  function versionsView() {
    const wrap = h('div', { className: 'list' }, h('div', { className: 'empty' }, 'Loading…'));
    askIn('versions').then(({ versions }) => {
      if (!versions.length) return wrap.replaceChildren(h('div', { className: 'empty' }, 'Nothing here yet. The previous version is kept each time you publish.'));
      wrap.replaceChildren(...versions.map(({ id, replaced }) => {
        const when = new Date(replaced).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' });
        return h('div', { className: 'item' }, h('div', { className: 'open' }, h('span', {}, h('strong', {}, 'Replaced ' + when))), button('Bring back', () => bringBack(id)));
      }));
    }).catch(e => wrap.replaceChildren(h('div', { className: 'empty' }, e.message)));
    return [head('Earlier versions', 'The last 30 versions of the website’s content. Bringing one back does not change the website until you publish.'), wrap];
  }

  async function bringBack(id) {
    try {
      const { content } = await askIn('version', { id });
      const before = doc;
      doc = content;
      changed();
      toast('Earlier version loaded. Check it, then publish.', { action: ['Undo', () => { doc = before; render(); changed(); }] });
    } catch (e) { toast(e.message, { bad: true }); }
  }

  const current = () => [input('Your current password', { name: 'password', type: 'password', autocomplete: 'current-password' }), codeField('A fresh code from your phone, or a recovery code.')];

  function usersView() {
    const list = h('div', { className: 'list' }, h('div', { className: 'empty' }, 'Loading…'));
    const panel = h('div', { className: 'panel' });
    const shortDate = time => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

    const showLink = answer => {
      const link = h('input', { readOnly: true, value: `${location.origin}${location.pathname}#invite=${answer.invite}`, onfocus: () => link.select() });
      panel.replaceChildren(box(`Send this link to ${answer.email}`,
        h('p', {}, `It lets them choose a password and connect their phone. It works once, until ${shortDate(answer.ends)}, and is not shown again. Anyone with the link can use it, so send it only to them.`),
        h('label', { className: 'fld' }, 'Invitation link', link),
        h('div', { className: 'row' }, button('Copy link', async () => {
          try { await navigator.clipboard.writeText(link.value); toast('Link copied'); } catch { link.select(); toast('Copying is blocked here. Copy the selected link instead.', { bad: true }); }
        }, true), button('Done', showAdd))));
      draw(answer);
      panel.querySelector('h2').scrollIntoView({ block: 'center' });
    };

    const showAdd = () => panel.replaceChildren(box('Add a user',
      h('p', { className: 'hint' }, 'They get full access: they can edit and publish everything, read enquiries, and add or remove users.'),
      form([input('Their email address', { name: 'email', type: 'email', autocomplete: 'off' }), ...current()], 'Create invitation link', async values => showLink(await askIn('user-add', values)))));

    const showReset = user => {
      panel.replaceChildren(box(`New link for ${user.email}`,
        h('p', { className: 'hint' }, user.joined ? 'Use this if they are locked out. Their password and phone stop working straight away, and the link lets them set up new ones.' : 'Their earlier link stops working.'),
        form(current(), 'Create new link', async values => showLink(await askIn('user-reset', { ...values, id: user.id }))), button('Cancel', showAdd)));
      panel.querySelector('input').focus();
    };

    const about = u => {
      if (u.id === me.id) return 'You';
      if (!u.joined) return u.inviteEnds > Date.now() ? `Invited. The link works until ${shortDate(u.inviteEnds)}` : 'The invitation link has run out';
      return `Last signed in ${shortDate(u.lastSignIn)}`;
    };
    const draw = ({ users }) => list.replaceChildren(...users.map(u => h('div', { className: 'item' },
      h('div', { className: 'open' }, h('span', {}, h('strong', {}, u.email), h('span', { className: 'hint' }, about(u)))),
      u.id === me.id ? '' : h('div', { className: 'tools' }, button('New link', () => showReset(u)),
        icon('bin', `Remove ${u.email}`, () => toast(`Remove ${u.email}? They are signed out straight away.`, { bad: true, action: ['Remove', () => askIn('user-remove', { id: u.id }).then(answer => { draw(answer); showAdd(); toast(`${u.email} removed`); }).catch(e => toast(e.message, { bad: true }))] }))))));
    askIn('users').then(draw).catch(e => list.replaceChildren(h('div', { className: 'empty' }, e.message)));
    showAdd();
    return [head('Users', 'Everyone who can sign in to this admin site.'), list, panel];
  }

  function securityView() {
    const phoneBox = box('Move to a new phone', h('p', { className: 'hint' }, 'This also replaces your recovery codes.'), form(current(), 'Continue', async values => {
      const phone = await askIn('phone-start', values);
      phoneBox.replaceChildren(h('h2', {}, 'Move to a new phone'), ...phoneSteps(phone), form([codeField('From the new phone.')], 'Use this phone', async v => {
        const { recovery } = await askIn('phone-finish', v);
        phoneBox.replaceChildren(h('h2', {}, 'Your new recovery codes'), ...recoverySteps(recovery, () => go('security')));
      }));
    }));
    return [head('Security', `You are signed in as ${me.email}. Either change signs you out everywhere else.`),
      box('Change your password', form([...current(), newPasswordField('New password', 'new')], 'Change password', async (values, f) => { await askIn('password', values); f.reset(); toast('Password changed'); })),
      phoneBox];
  }

  /* ---------- Start ---------- */

  const VIEWS = { enquiries: ['Enquiries', enquiriesView], news: ['News', newsView], machines: ['Machines', machinesView], home: ['Home page', homeView], quotes: ['Customer quotes', quotesView], menu: ['Menu', menuView], footer: ['Footer', footerView], privacy: ['Privacy policy', privacyView], versions: ['Earlier versions', versionsView], users: ['Users', usersView], security: ['Security', securityView] };

  // A link opened in a tab that is already here changes only the end of the address.
  addEventListener('hashchange', () => { if (location.hash.startsWith('#invite=')) location.reload(); });
  const invite = location.hash.match(/^#invite=(\w+)$/);
  (invite ? showInvite(invite[1]) : ask('state').then(a => ({ in: () => enter(a), login: showLogin, setup: () => showSetup(a.ready) })[a.state]()))
    .catch(e => door('The admin site cannot open', h('div', { className: 'error', role: 'alert' }, e.message)));
})();
