// The machine, news and privacy policy pages. The server uses this to send complete pages, and js/site.js uses it to move between them.

export const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** A news story's category and date. */
export const label = n => (n.topic || n.date ? `<span class="label">${n.topic ? `<b>${esc(n.topic)}</b>` : ''}${day(n)}</span>` : '');
export const arrow = (size = 18) => `<svg width="${size}" height="${size}" aria-hidden="true"><use href="#arrow"/></svg>`;
/** The address of a photo to show. Our own JPEGs have smaller WebP copies, made by scripts/photos.py. Photos added in the admin site are used as they are. */
export const photo = img => '/' + img.replace(/^(images\/.*)\.jpg$/, '$1.webp');
export const smallPhoto = img => '/' + img.replace(/^(images\/.*)\.jpg$/, '$1-s.webp');
/** The month and year of a story. The full date is kept for the order of the news. */
export const day = n => n.date ? `<time class="d" datetime="${n.date.slice(0, 7)}">${new Date(n.date + 'T12:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</time>` : '';

/** Turns a name into the last part of a web address that nothing in `list` uses yet. */
export function newId(name, list) {
  const base = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'item';
  let id = base, n = 2;
  while (list.some(x => x.id === id)) id = `${base}-${n++}`;
  return id;
}

export const machinePath = (m, d) => `/machines/${m.id}${d ? '/' + d.id : ''}`;
export const newsPath = n => `/news/${n.id}`;
export const PRIVACY = '/privacy-policy';
/** Content keeps links to our own pages as "#/machines/..." and to home page sections as "#machines". */
export const address = link => (link.startsWith('#/') ? link.slice(1) : link.startsWith('#') ? '/' + link : link);

const lines = text => text.split('\n').map(l => l.trim()).filter(Boolean);
const paragraphs = text => text.split(/\n\s*\n/).filter(p => p.trim()).map(p => `<p>${esc(p.trim())}</p>`).join('');
const bullets = text => `<ul>${lines(text).map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;

const cards = (m, models, kind = '') => `<ul class="models${kind || ' orbs'}">${models.map(d => `<li class="pane" data-glass><a class="card model" href="${machinePath(m, d)}">${d.img ? `<div class="zoom"><img src="${smallPhoto(d.img)}" alt="" loading="lazy"><span class="go">${arrow(20)}</span></div>` : ''}<div class="body"><h3>${esc(d.name)}</h3><p>${esc(d.text)}</p></div></a><button class="ask" type="button" data-enquire="${esc(d.name)}" aria-label="Send an enquiry about ${esc(d.name)}">Send an enquiry</button></li>`).join('')}</ul>`;

const trail = steps => `<nav class="trail" aria-label="You are here"><ol>${steps.map(([label, path]) => `<li><a href="${path}">${esc(label)}</a></li>`).join('')}</ol></nav>`;

/** The page's photo, blurred to a glow behind the opening words. */
const ambient = img => `<img class="ambient" src="${smallPhoto(img)}" alt="">`;

function rangePage(m, machines) {
  const next = machines[(machines.indexOf(m) + 1) % machines.length];
  return `<section class="m-hero dark">${ambient(m.img)}<div class="wrap m-in"><div class="m-copy">
    ${trail([['All machines', '/#machines']])}<h1 tabindex="-1">${esc(m.name)}</h1><p>${esc(m.intro)}</p><button class="cta" type="button" data-enquire><svg class="send-i" width="20" height="20" aria-hidden="true"><use href="#i-send"/></svg>Send an enquiry</button></div>
    <div class="m-photo"><img src="${photo(m.img)}" alt="${esc(m.name)} made by ${esc(m.maker)}"></div></div></section>
    <section class="m-about tint"><div class="wrap">${m.uses.trim() ? `<div class="pane"><h2>Typical uses</h2>${bullets(m.uses)}</div>` : ''}
    <div class="pane">${m.makerLogo ? `<img class="maker" src="/${m.makerLogo}" alt="">` : ''}<h2>Made by ${esc(m.maker)}</h2>${m.makerText ? `<p>${esc(m.makerText)}</p>` : ''}</div></div></section>
    ${m.models.length ? `<section class="band plain"><div class="wrap"><h2 class="h2">What we supply</h2><p class="lede">Supplied and supported in the UK by NB Equipment.</p>${cards(m, m.models)}</div></section>` : ''}
    <section class="m-next tint"><div class="wrap"><a class="row" href="${machinePath(next)}"><span class="rown">Next: ${esc(next.name)}</span>${arrow(22)}</a></div></section>`;
}

function machinePage(m, d) {
  const others = m.models.filter(x => x !== d);
  const specs = lines(d.specs).map(l => l.split(/:(.*)/s));
  const about = d.about.trim() ? `<div class="about pane"><h2>Overview</h2>${paragraphs(d.about)}</div>` : '';
  const features = d.features.trim() ? `<div class="pane"><h2>Key features</h2>${bullets(d.features)}</div>` : '';
  const details = specs.length ? `<div class="pane"><h2>Specifications</h2><dl>${specs.map(([name, value = '']) => `<div><dt>${esc(name.trim())}</dt><dd>${esc(value.trim())}</dd></div>`).join('')}</dl></div>` : '';
  return `<section class="m-hero dark">${ambient(d.img || m.img)}<div class="wrap m-in"><div class="m-copy">
    ${trail([['All machines', '/#machines'], [m.name, machinePath(m)]])}<h1 tabindex="-1">${esc(d.name)}</h1><p>${esc(d.text)}</p><button class="cta" type="button" data-enquire="${esc(d.name)}"><svg class="send-i" width="20" height="20" aria-hidden="true"><use href="#i-send"/></svg>Send an enquiry</button><p class="made">Made by ${esc(m.maker)}</p></div>
    ${d.img ? `<div class="m-photo whole"><img src="${photo(d.img)}" alt="${esc(d.name)}"></div>` : `<div class="m-photo"><img src="${photo(m.img)}" alt="${esc(m.name)}"></div>`}</div></section>
    ${about || features || details ? `<section class="m-about tint"><div class="wrap">${about}${features || details ? `<div class="points">${features}${details}</div>` : ''}</div></section>` : ''}
    ${others.length ? `<section class="band plain"><div class="wrap"><h2 class="h2">More in this range</h2><p class="lede"><a href="${machinePath(m)}">See all ${esc(m.name.charAt(0).toLowerCase() + m.name.slice(1))}</a></p>${cards(m, others, ' others')}</div></section>` : ''}`;
}

/** The policy's text is HTML that src/rich.js has checked. */
const policyPage = p => `<div class="story"><article><h1 tabindex="-1">${esc(p.title)}</h1><div class="policy">${p.body.replace(/href="(#[^"]*)"/g, (_, link) => `href="${address(link)}"`)}</div></article></div>`;

const newsPage = news => `<div class="newslist"><div class="wrap"><h1 tabindex="-1">News</h1><div class="tiles orbs">${news.map(n =>
  `<a class="card tile pane" data-glass href="${newsPath(n)}"><div class="zoom"><img src="${smallPhoto(n.img)}" alt=""></div>${label(n)}<span class="t">${esc(n.title)}</span><span class="s">${esc(n.short)}</span></a>`).join('')}</div></div></div>`;

const storyPage = n => `<div class="story"><article><a class="more" href="/news">Back to all news</a><h1 tabindex="-1">${esc(n.title)}</h1>${label(n)}<img class="story-img" src="${photo(n.img)}" alt="${esc(n.title)}">
  <div class="story-body">${n.body.map(p => `<p>${esc(p)}</p>`).join('')}<button class="cta" type="button" data-enquire><svg class="send-i" width="20" height="20" aria-hidden="true"><use href="#i-send"/></svg>Send an enquiry</button></div></article></div>`;

const missingPage = `<div class="newslist"><div class="wrap missing"><h1 tabindex="-1">We can’t find that page</h1><p>It may have moved, or the machine may no longer be listed.</p><a class="cta second" href="/#machines">See all machines</a></div></div>`;

/** The page at an address, or null if the address is not one of these pages. `trail` is the page's place in the website, for search engines. */
export function pageAt(path, { machines, news, privacy }) {
  if (path === PRIVACY) return { path, title: privacy.title, about: 'How NB Equipment collects, uses and looks after your personal information.', trail: [[privacy.title, path]], html: policyPage(privacy) };
  const [, kind, id, part] = path.match(/^\/(machines|news)(?:\/([\w-]+)(?:\/([\w-]+))?)?$/) || [];
  if (!kind) return null;
  if (kind === 'news') {
    if (!id) return { path, title: 'News', about: 'Orders, installations and machine news from NB Equipment.', trail: [['News', path]], html: newsPage(news) };
    const n = !part && news.find(x => x.id === id);
    if (n) return { path, title: n.title, about: n.short, img: n.img, trail: [['News', '/news'], [n.title, path]], html: storyPage(n) };
  } else {
    const m = machines.find(x => x.id === id);
    const d = m && part && m.models.find(x => x.id === part);
    if (d) return { path, title: `${d.name} | ${m.name}`, about: `${d.text} Made by ${m.maker}. Supplied in the UK by NB Equipment.`, img: d.img || m.img, machine: m, trail: [[m.name, machinePath(m)], [d.name, path]], html: machinePage(m, d) };
    if (m && !part) return { path, title: m.name, about: m.intro, img: m.img, machine: m, trail: [[m.name, path]], html: rangePage(m, machines) };
  }
  return { path, missing: true, title: 'Page not found', about: 'This page is not on our website.', trail: [], html: missingPage };
}

/** Every address on the website, for search engines. */
export const allPaths = ({ machines, news }) => ['/', ...machines.flatMap(m => [machinePath(m), ...m.models.map(d => machinePath(m, d))]), '/news', ...news.map(newsPath), PRIVACY];
