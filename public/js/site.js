// Draws the home page from window.CONTENT and runs navigation, page transitions and the enquiry panel.
import { slider, startBending } from './glass.js';
import { PRIVACY, address, arrow, esc, label, machinePath, newsPath, pageAt, photo, smallPhoto } from './pages.js';

const $ = id => document.getElementById(id);
// Addresses from before each page had its own.
if (location.hash.startsWith('#/')) location.replace(address(location.hash));

const { home: HOME, menu: MENU, footer: FOOTER, needs: NEEDS, machines: MACHINES, news: NEWS, quotes: QUOTES, team: TEAM } = window.CONTENT;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const home = $('home'), page = $('page'), bar = $('bar'), menu = $('menu'), burger = $('burger'), dialog = $('enquiry');
const homeTitle = document.title, about = document.querySelector('meta[name=description]'), homeAbout = about.content;

/* ---------- Text, menu and footer ---------- */

const TEXT = { home: HOME, footer: FOOTER };
for (const el of document.querySelectorAll('[data-text]')) {
  const [group, key] = el.dataset.text.split('.');
  el.textContent = TEXT[group][key];
}

// A heading with several sentences has each on its own line, with the last one underlined.
const sentences = HOME.heroTitle.split(/(?<=[.!?])\s+/);
if (sentences.length > 1) $('hero-title').innerHTML = sentences.map((t, i) => `<span${i === sentences.length - 1 ? ' class="mark"' : ''}>${esc(t)}</span>`).join(' ');

const tel = 'tel:' + FOOTER.phone.replace(/[^\d+]/g, '').replace(/^0/, '+44');
for (const a of document.querySelectorAll('[data-phone]')) { a.href = tel; (a.querySelector('span') || a).textContent = FOOTER.phone; }

const menuLinks = MENU.map(l => `<a class="navl" href="${esc(address(l.link))}">${esc(l.label)}</a>`).join('');
$('links').innerHTML = menuLinks;
const slideMenu = slider($('links'));
for (const type of ['pointerover', 'focusin']) $('links').addEventListener(type, e => { const link = e.target.closest('a'); if (link) slideMenu(link); });
for (const type of ['pointerleave', 'focusout']) $('links').addEventListener(type, () => slideMenu(null));
menu.innerHTML = menuLinks + `<a class="navl" href="${esc(tel)}">Call ${esc(FOOTER.phone)}</a>`;

// Phones and tablets have a bar along the bottom, with the enquiry button in the middle. It has room for four links that we have an icon for.
// If the menu has anything else in it, the menu button stays at the top as well.
const ICONS = { '/#machines': 'machines', '/#customers': 'customers', '/#news': 'news', '/news': 'news', '/#people': 'people' };
const tabs = $('tabs');
const tabLinks = MENU.filter(l => ICONS[address(l.link)]).slice(0, 4);
const tabItems = tabLinks.map(l => `<a class="tab" href="${esc(address(l.link))}"><svg aria-hidden="true"><use href="#i-${ICONS[address(l.link)]}"/></svg>${esc(l.label)}</a>`);
tabItems.splice(Math.ceil(tabItems.length / 2), 0, '<button class="tab cta" type="button" data-enquire aria-label="Enquire: send an enquiry"><svg class="send-i" aria-hidden="true"><use href="#i-send"/></svg>Enquire</button>');
tabs.innerHTML = tabItems.join('');
const slideTab = slider(tabs);
bar.classList.toggle('more-menu', tabLinks.length < MENU.length);
$('call').href = tel;
$('call').setAttribute('aria-label', `Call ${FOOTER.phone}`);

/** Marks the part of the website being looked at, or none. */
function markTab(name) {
  const tab = name && [...tabs.querySelectorAll('a')].find(a => ICONS[a.getAttribute('href')] === name);
  for (const a of tabs.querySelectorAll('a')) { a.classList.toggle('on', a === tab); if (a === tab) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
  slideTab(tab || null);
}
const inView = new Set();
const watch = new IntersectionObserver(changes => {
  for (const c of changes) inView[c.isIntersecting ? 'add' : 'delete'](c.target.id);
  if (!home.hidden) markTab([...inView].at(-1));
}, { rootMargin: '-50% 0px -50% 0px' });
for (const id of ['machines', 'customers', 'news', 'people']) watch.observe($(id));

const items = links => links.map(l => `<li><a href="${esc(address(l.link))}">${esc(l.label)}</a></li>`).join('');
$('foot-machines').innerHTML = items(MACHINES.map(m => ({ label: m.name, link: '#' + machinePath(m) })));
$('foot-menu').innerHTML = items(MENU.filter(l => l.link !== '#machines'));

// The company details. Beside the logo: the name. Under it: the address with a pin, then the company number with a building.
// Each is a line in the admin site. Details kept on one line, "Name, address. Company number 123", are split up the same way.
const details = (FOOTER.company.includes('\n') ? FOOTER.company : FOOTER.company.replace(/,\s+/, '\n').replace(/\.?\s+(?=company (?:number|no)\b)/i, '\n'))
  .split('\n').map(l => l.trim().replace(/\.$/, '')).filter(Boolean);
const isNumber = line => /^(?:company|registered|registration|reg)\b.*\d/i.test(line);
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const [company = 'NB Equipment', ...rest] = details;
$('foot-name').innerHTML = `<p class="foot-co">${esc(company)}</p>`;
const addressLines = rest.filter(l => !isNumber(l)), numberLines = rest.filter(isNumber);
$('foot-company').innerHTML = addressLines.map((line, i) => `<p class="foot-line">${icon(i ? 'none' : 'place')}<span>${esc(line)}</span></p>`).join('')
  + numberLines.map((line, i) => `<p class="foot-line${i || !addressLines.length ? '' : ' apart'}">${icon('company')}<span>${esc(line)}</span></p>`).join('');
$('foot-rights').textContent = `© ${new Date().getFullYear()} ${company}. All rights reserved.`;

// The icon goes by where the link leads, so it stays right if the links are renamed or moved in the admin site. Other links have none.
const linkIcon = link => {
  if (address(link) === PRIVACY) return 'privacy';
  return link.match(/^https?:\/\/(?:[\w-]+\.)*(youtube|linkedin)\.com(?:\/|$)/i)?.[1].toLowerCase() || (/^https?:\/\/youtu\.be\//i.test(link) ? 'youtube' : '');
};
// YouTube and LinkedIn are square buttons under the company details, the privacy policy is in the bottom line, and any other links get their own column.
const footLinks = { social: [], legal: [], links: [] };
for (const l of FOOTER.links) {
  const name = linkIcon(l.link), to = esc(address(l.link)), label = esc(l.label);
  if (!name) footLinks.links.push(`<li><a href="${to}">${label}</a></li>`);
  else if (name === 'privacy') footLinks.legal.push(`<li><a href="${to}">${icon(name)}${label}</a></li>`);
  else footLinks.social.push(`<li><a href="${to}" aria-label="${label}" title="${label}">${icon(name)}</a></li>`);
}
for (const [part, links] of Object.entries(footLinks)) { $('foot-' + part).innerHTML = links.join(''); $('foot-' + part).hidden = !links.length; }
$('foot-more').hidden = !footLinks.links.length;

/* ---------- Home page ---------- */

/** On a phone the choices are in a row that slides, so bring the chosen one to the middle. */
const reveal = (box, el) => box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: still() ? 'instant' : 'smooth' });

function showNeed(id) {
  const m = MACHINES.find(x => x.id === id);
  for (const b of $('needs').querySelectorAll('[data-id]')) b.setAttribute('aria-pressed', b.dataset.id === id);
  const chosen = $('needs').querySelector('[aria-pressed=true]');
  slideNeed(chosen);
  reveal($('needs'), chosen);
  $('matched').innerHTML = `<a class="card match pane swap" href="${machinePath(m)}"><div class="zoom"><img src="${smallPhoto(m.img)}" alt=""></div><div class="match-t"><strong>${esc(m.name)}</strong><span>${esc(m.line)}</span></div><span class="cta second">See machines ${arrow()}</span></a>`;
}

function showQuote(id) {
  const q = QUOTES.find(x => x.id === id);
  const box = $('logos');
  for (const b of box.children) {
    b.setAttribute('aria-pressed', b.dataset.id === id);
    if (b.dataset.id === id) reveal(box, b);
  }
  $('quote').innerHTML = `<figure class="swap"><blockquote${q.text.length > 145 ? ' class="long"' : ''}>“${esc(q.text)}”</blockquote><figcaption><img src="/${q.logo}" alt=""><span><strong>${esc(q.who)}</strong>${esc(q.role)}</span></figcaption></figure>`;
}

/** Shows the quote before or after the open one. */
const turn = by => showQuote(QUOTES.at((QUOTES.findIndex(q => q.id === $('logos').querySelector('[aria-pressed=true]').dataset.id) + by) % QUOTES.length).id);
$('quote-back').addEventListener('click', () => turn(-1));
$('quote-next').addEventListener('click', () => turn(1));
document.querySelector('.quote-turn').hidden = QUOTES.length < 2;

$('needs').innerHTML = NEEDS.map(n => `<button class="chip" type="button" data-id="${n.machine}">${esc(n.label)}</button>`).join('');
const slideNeed = slider($('needs'));
$('facts').innerHTML = HOME.facts.map(f => `<li class="pane"><strong>${esc(f.title)}</strong>${esc(f.text)}</li>`).join('');
$('facts').hidden = !HOME.facts.length;
$('ranges').innerHTML = MACHINES.map(m => `<a class="card range pane" data-glass href="${machinePath(m)}"><div class="zoom"><img src="${smallPhoto(m.img)}" alt="" loading="lazy"><span class="go">${arrow(20)}</span></div><span class="body"><span class="t">${esc(m.name)}</span><span class="s">${esc(m.line)}</span></span></a>`).join('');

// One entry for each manufacturer, apart from NB Equipment itself, and one for each logo. Without a logo, "Magic MP, Italy" is shown as a name and a place.
const makers = [];
for (const m of MACHINES) if (!/^NB Equipment\b/i.test(m.maker) && !makers.some(x => x.maker === m.maker || (m.makerLogo && x.makerLogo === m.makerLogo))) makers.push(m);
$('makers').innerHTML = makers.map(m => {
  const [name, ...rest] = m.maker.split(', ');
  return `<li><a class="pane" data-glass href="${machinePath(m)}" aria-label="${esc(m.maker)}: ${esc(m.name)}">${m.makerLogo ? `<img src="/${m.makerLogo}" alt="">` : `<strong>${esc(name)}</strong>${esc(rest.join(', '))}`}</a></li>`;
}).join('');
$('makers-box').hidden = !makers.length;
$('logos').innerHTML = QUOTES.map(q => `<button class="logo" type="button" data-id="${q.id}" aria-label="Read what ${esc(q.company)} says"><img src="/${q.logo}" alt=""></button>`).join('');
$('about').innerHTML = ['Not sure yet', ...MACHINES.map(m => m.name)].map(name => `<option>${esc(name)}</option>`).join('');

$('portraits').innerHTML = TEAM.map(p => `<div class="card on-photo"><div class="zoom"><img src="${photo(p.img)}" alt="${esc(p.name)}" loading="lazy"></div><div class="plate" data-glass><div class="person">${esc(p.name)}</div><div class="muted">${esc(p.role)}</div></div></div>`).join('');

// A section with nothing in it is left out.
$('news').hidden = !NEWS.length;
$('customers').hidden = !QUOTES.length;
document.querySelector('.finder').hidden = !NEEDS.length;

const lead = NEWS[0];
if (lead) $('news-lead').innerHTML = `<a class="card lead pane" data-glass href="${newsPath(lead)}"><div class="zoom"><img src="${photo(lead.img)}" alt="" loading="lazy"></div>${label(lead)}<span class="t">${esc(lead.title)}</span><span class="s">${esc(lead.short)}</span></a>`;
$('news-side').innerHTML = NEWS.slice(1, 3).map(n => `<a class="card side pane" data-glass href="${newsPath(n)}"><div class="zoom"><img src="${smallPhoto(n.img)}" alt="" loading="lazy"></div>${label(n)}<span class="t">${esc(n.title)}</span><span class="s">${esc(n.short)}</span></a>`).join('');

const pick = (box, show) => $(box).addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) show(b.dataset.id); });
pick('needs', showNeed);
pick('logos', showQuote);
if (NEEDS.length) showNeed(NEEDS[0].machine);
if (QUOTES.length) showQuote(QUOTES[0].id);

/* ---------- Navigation ---------- */

// Machines, news and the privacy policy have their own addresses. Everything else is the home page, or a section of it.
const read = url => pageAt(url.pathname.replace(/\/+$/, ''), window.CONTENT) || { path: '/', section: url.hash.slice(1) };

let current = read(location), step = history.state?.step || 0;
const scrolls = {};
history.scrollRestoration = 'manual';
history.replaceState({ step }, '');

function draw(to) {
  const isHome = to.path === '/';
  home.hidden = !isHome;
  // The home page already ends with Neil and Chris and how to reach them.
  $('foot-ask').hidden = isHome;
  page.hidden = isHome;
  page.innerHTML = isHome ? '' : to.html;
  about.content = isHome ? homeAbout : to.about;
  document.querySelector('link[rel=canonical]').href = to.path;
  if (!isHome) markTab(to.path.match(/^\/(machines|news)\b/)?.[1]);
  document.title = isHome ? homeTitle : to.title + ' | NB Equipment';
}

function place(to, y, behavior = 'instant') {
  const target = to.section && $(to.section);
  if (y !== undefined) scrollTo({ top: y, behavior });
  else if (target) target.scrollIntoView({ behavior });
  else scrollTo({ top: 0, behavior });
}

/** Shows a page. The link that was clicked, if any, supplies the photo that grows into the next page. */
function show(to, { link, y } = {}) {
  closeMenu();
  if (dialog.open) dialog.close();
  if (to.path === current.path) return place(to, y, link && !still() ? 'smooth' : 'instant');
  current = to;

  const change = () => {
    draw(to);
    place(to, y);
    const h1 = page.querySelector('h1');
    if (h1) h1.focus({ preventScroll: true });
  };
  if (!document.startViewTransition || still()) return change();

  const photo = link && link.querySelector('.zoom');
  const old = page.querySelector('.m-photo, .story-img');
  if (photo && photo.offsetParent) {
    if (old) old.style.viewTransitionName = 'none';
    photo.style.viewTransitionName = 'hero';
  }
  bar.style.viewTransitionName = 'nav';
  tabs.style.viewTransitionName = 'tabs';
  const t = document.startViewTransition(() => {
    if (photo) photo.style.viewTransitionName = '';
    change();
  });
  t.ready.catch(() => {});
  t.finished.finally(() => { bar.style.viewTransitionName = tabs.style.viewTransitionName = ''; });
}

// Back, forward, and an address typed with a different section
addEventListener('popstate', () => {
  scrolls[step] = scrollY;
  if (location.hash.startsWith('#/')) return location.replace(address(location.hash));
  const known = history.state?.step;
  step = known ?? step + 1;
  if (known === undefined) history.replaceState({ step }, '');
  show(read(location), { y: known === undefined ? undefined : scrolls[step] });
});

/** Follows a link to one of our own pages without loading the website again. */
function follow(e, link) {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.target || link.origin !== location.origin) return;
  const url = new URL(link.href);
  if (url.pathname !== '/' && !/^\/(machines|news|privacy-policy)\//.test(url.pathname + '/')) return;
  e.preventDefault();
  if (url.href !== location.href) {
    scrolls[step] = scrollY;
    step += 1;
    history.pushState({ step }, '', url);
  }
  show(read(url), { link });
}

/* ---------- Menu and enquiry panel ---------- */

function closeMenu() { menu.hidden = true; burger.setAttribute('aria-expanded', 'false'); }
burger.addEventListener('click', () => { menu.hidden = !menu.hidden; burger.setAttribute('aria-expanded', String(!menu.hidden)); });

const form = $('enquiry-form'), sent = $('sent');

function enquire(model = '') {
  closeMenu();
  const { machine } = current;
  form.elements.machine.value = machine ? machine.name : 'Not sure yet';
  $('model').value = model;
  $('asking').textContent = `You are asking about: ${model}`;
  $('asking').hidden = !model;
  form.hidden = false;
  sent.hidden = true;
  $('problem').hidden = true;
  dialog.showModal();
}

document.addEventListener('click', e => {
  // A link to "/#enquire", in the menu or a page's text, opens the enquiry panel too.
  const ask = e.target.closest('[data-enquire], a[href="/#enquire"]');
  if (ask) {
    e.preventDefault();
    return enquire(ask.dataset.enquire);
  }
  const link = e.target.closest('a[href]');
  if (link) follow(e, link);
});
$('close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

// On a phone the panel can be pulled down to close it.
const sheet = dialog.querySelector('.sheet'), head = dialog.querySelector('.sheet-head');
let from = null;
head.addEventListener('pointerdown', e => {
  if (e.target.closest('button') || !matchMedia('(max-width: 600px)').matches) return;
  from = e.clientY;
  head.setPointerCapture(e.pointerId);
});
head.addEventListener('pointermove', e => { if (from !== null) sheet.style.transform = `translateY(${Math.max(0, e.clientY - from)}px)`; });
for (const end of ['pointerup', 'pointercancel']) head.addEventListener(end, e => {
  if (from === null) return;
  if (end === 'pointerup' && e.clientY - from > 90) dialog.close();
  from = null;
  sheet.style.transform = '';
});

// The model only makes sense with its own range.
$('about').addEventListener('change', () => { $('model').value = ''; $('asking').hidden = true; });
$('done').addEventListener('click', () => dialog.close());

form.addEventListener('submit', async e => {
  e.preventDefault();
  const send = form.querySelector('.send'), problem = $('problem'), values = Object.fromEntries(new FormData(form));
  if (send.disabled) return;
  problem.hidden = true;
  send.disabled = true;
  send.textContent = 'Sending…';
  try {
    const res = await fetch('/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
    const answer = await res.json().catch(() => ({}));
    if (!res.ok || !answer.received) throw Object.assign(new Error(answer.error || ''), { explained: Boolean(answer.error) });
    $('sent-text').textContent = `Someone from our team will reply to ${values.email}.`;
    form.reset();
    form.hidden = true;
    sent.hidden = false;
    sent.focus();
  } catch (err) {
    problem.textContent = err.explained ? err.message : `Your enquiry was not sent. Try again, or call us on ${FOOTER.phone}.`;
    problem.hidden = false;
  }
  send.disabled = false;
  send.textContent = 'Send enquiry';
});

$('skip').addEventListener('click', e => {
  e.preventDefault();
  e.stopPropagation();
  (home.hidden ? page : home).focus();
});

draw(current);
startBending(document.querySelectorAll('.bar-in, .finder, .facts .pane, .makers .pane, .range, .lead, .side'));
if (current.section) place(current);
if (current.section === 'enquire') enquire();
