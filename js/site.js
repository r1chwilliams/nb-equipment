// Draws the pages from js/content.js and runs navigation, page transitions and the enquiry panel.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const arrow = (size = 18) => `<svg width="${size}" height="${size}" aria-hidden="true"><use href="#arrow"/></svg>`;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const home = $('home'), page = $('page'), bar = $('bar'), menu = $('menu'), burger = $('burger'), dialog = $('enquiry');
  const homeTitle = document.title;

  /* ---------- Home page ---------- */

  function showNeed(id) {
    const m = MACHINES.find(x => x.id === id);
    for (const b of $('needs').children) b.setAttribute('aria-pressed', b.dataset.id === id);
    $('matched').innerHTML = `<div class="match swap"><img src="${m.img}" alt=""><div class="match-t"><strong>${esc(m.name)}</strong>Made by ${esc(m.maker)}</div><a class="cta" href="#/machines/${m.id}">See machines ${arrow()}</a></div>`;
  }

  function showPreview(id) {
    const m = MACHINES.find(x => x.id === id);
    for (const el of [...$('rows').children, ...$('preview-photos').children]) el.dataset.on = el.dataset.id === id;
    $('preview-maker').textContent = 'Made by ' + m.maker;
    $('preview-line').textContent = m.line;
  }

  function showQuote(id) {
    const q = QUOTES.find(x => x.id === id);
    for (const b of $('logos').children) b.setAttribute('aria-pressed', b.dataset.id === id);
    $('quote').innerHTML = `<figure class="swap"><blockquote>“${esc(q.text)}”</blockquote><figcaption><strong>${esc(q.who)}</strong>${esc(q.role)}</figcaption></figure>`;
  }

  $('needs').innerHTML = NEEDS.map(([label, id]) => `<button class="chip" type="button" data-id="${id}">${esc(label)}</button>`).join('');
  $('rows').innerHTML = MACHINES.map(m => `<a class="row" href="#/machines/${m.id}" data-id="${m.id}"><img class="rowi" src="${m.img}" alt="" loading="lazy"><span class="rown">${esc(m.name)}</span>${arrow(20)}</a>`).join('');
  $('preview-photos').innerHTML = MACHINES.map(m => `<img src="${m.img}" alt="" data-id="${m.id}">`).join('');
  $('logos').innerHTML = QUOTES.map(q => `<button class="logo" type="button" data-id="${q.id}" aria-label="Read what ${esc(q.co)} says"><img src="${q.logo}" alt=""></button>`).join('');
  $('about').insertAdjacentHTML('beforeend', MACHINES.map(m => `<option>${esc(m.name)}</option>`).join(''));

  const lead = NEWS[0];
  $('news-lead').innerHTML = `<a class="card lead" href="#/news/${lead.id}"><div class="zoom r28"><img src="${lead.img}" alt="" loading="lazy"></div><span class="t">${esc(lead.title)}</span><span class="s">${esc(lead.sum || lead.short)}</span></a>`;
  $('news-side').innerHTML = NEWS.slice(1, 4).map(n => `<a class="card side" href="#/news/${n.id}"><div class="zoom"><img src="${n.img}" alt="" loading="lazy"></div><span class="txt"><span class="t">${esc(n.title)}</span><span class="s">${esc(n.short)}</span></span></a>`).join('');

  const pick = (box, show) => $(box).addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) show(b.dataset.id); });
  pick('needs', showNeed);
  pick('logos', showQuote);
  for (const type of ['mouseover', 'focusin']) $('rows').addEventListener(type, e => { const r = e.target.closest('.row'); if (r && r.dataset.on !== 'true') showPreview(r.dataset.id); });
  showNeed(NEEDS[0][1]);
  showPreview(MACHINES[0].id);
  showQuote(QUOTES[0].id);

  /* ---------- Other pages ---------- */

  const machinePage = m => {
    const next = MACHINES[(MACHINES.indexOf(m) + 1) % MACHINES.length];
    return `<section class="m-hero"><img class="fill" src="${m.img}" alt="${esc(m.name)}"><div class="m-in"><div class="glass m-card" data-glass>
      <a class="more" href="#machines">Back to all machines</a><h1 tabindex="-1">${esc(m.name)}</h1><p>${esc(m.intro)}</p><button class="cta" type="button" data-enquire>Enquire about this range</button></div></div></section>
      <section class="m-list"><div class="wrap m-grid"><div><h2>What we supply</h2><p>Made by ${esc(m.maker)}. Supplied and supported in the UK by NB Equipment.</p></div>
      <dl>${m.models.map(d => `<div><dt>${esc(d.n)}</dt><dd>${esc(d.t)}</dd></div>`).join('')}</dl></div></section>
      <section class="m-next"><div class="wrap"><a class="row" data-on="true" href="#/machines/${next.id}"><span class="rown">Next: ${esc(next.name)}</span>${arrow(22)}</a></div></section>`;
  };

  const newsPage = () => `<div class="newslist"><div class="wrap"><h1 tabindex="-1">News</h1><div class="tiles">${NEWS.map(n =>
    `<a class="card tile" href="#/news/${n.id}"><div class="zoom"><img src="${n.img}" alt=""></div><span class="t">${esc(n.title)}</span><span class="s">${esc(n.short)}</span></a>`).join('')}</div></div></div>`;

  const storyPage = n => `<div class="story"><article><a class="more" href="#/news">Back to all news</a><h1 tabindex="-1">${esc(n.title)}</h1><img class="story-img" src="${n.img}" alt="">
    <div class="story-body">${n.body.map(p => `<p>${esc(p)}</p>`).join('')}<button class="cta" type="button" data-enquire>Talk to us about a project</button></div></article></div>`;

  /* ---------- Navigation ---------- */

  // Addresses: #/machines/<id>, #/news, #/news/<id>. Anything else is the home page, or a section of it.
  function read(hash) {
    const [, kind, id] = hash.match(/^#\/(machines|news)(?:\/([\w-]+))?$/) || [];
    const item = id && (kind === 'news' ? NEWS : MACHINES).find(x => x.id === id);
    if (item) return { key: hash, title: item.name || item.title, html: kind === 'news' ? storyPage(item) : machinePage(item) };
    if (kind === 'news' && !id) return { key: hash, title: 'News', html: newsPage() };
    return { key: 'home', section: /^#[\w-]+$/.test(hash) ? hash.slice(1) : '' };
  }

  let current = read(location.hash), hash = location.hash, clicked = null;
  const scrolls = {};
  history.scrollRestoration = 'manual';

  function draw(to) {
    const isHome = to.key === 'home';
    home.hidden = !isHome;
    page.hidden = isHome;
    page.innerHTML = isHome ? '' : to.html;
    document.title = isHome ? homeTitle : to.title + ' | NB Equipment';
  }

  function place(to, y) {
    const target = to.section && $(to.section);
    if (y !== undefined) scrollTo({ top: y, behavior: 'instant' });
    else if (target) target.scrollIntoView({ behavior: 'instant' });
    else scrollTo({ top: 0, behavior: 'instant' });
  }

  addEventListener('hashchange', () => {
    const to = read(location.hash), link = clicked;
    clicked = null;
    scrolls[hash] = scrollY;
    hash = location.hash;
    const y = link ? undefined : scrolls[hash];
    closeMenu();
    if (dialog.open) dialog.close();
    if (to.key === current.key) { if (!link) place(to, y); return; }
    current = to;

    const change = () => {
      draw(to);
      place(to, y);
      const h1 = page.querySelector('h1');
      if (h1) h1.focus({ preventScroll: true });
    };
    if (!document.startViewTransition || still()) return change();

    // The photo that was clicked grows into the photo at the top of the next page.
    const photo = link && (link.closest('#rows') ? $('preview') : link.querySelector('.zoom'));
    const old = page.querySelector('.m-hero .fill, .story-img');
    if (photo && photo.offsetParent) {
      if (old) old.style.viewTransitionName = 'none';
      photo.style.viewTransitionName = 'hero';
    }
    bar.style.viewTransitionName = 'nav';
    const t = document.startViewTransition(() => {
      if (photo) photo.style.viewTransitionName = '';
      change();
    });
    t.ready.catch(() => {});
    t.finished.finally(() => { bar.style.viewTransitionName = ''; });
  });

  /* ---------- Menu, enquiry panel, light on the glass ---------- */

  function closeMenu() { menu.hidden = true; burger.setAttribute('aria-expanded', 'false'); }
  burger.addEventListener('click', () => { menu.hidden = !menu.hidden; burger.setAttribute('aria-expanded', String(!menu.hidden)); });

  const form = $('enquiry-form'), sent = $('sent');
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#"]');
    if (link) {
      closeMenu();
      const href = link.getAttribute('href');
      if (href !== location.hash) clicked = link;
      else if (read(href).key === 'home') { e.preventDefault(); $(href.slice(1)).scrollIntoView({ behavior: still() ? 'instant' : 'smooth' }); }
    }
    const ask = e.target.closest('[data-enquire]');
    if (ask) {
      closeMenu();
      const machine = MACHINES.find(m => location.hash === '#/machines/' + m.id);
      $('about').value = machine ? machine.name : 'Not sure yet';
      form.hidden = false;
      sent.hidden = true;
      dialog.showModal();
    }
  });
  $('close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

  // Not connected yet: this only shows the confirmation. See "Enquiry form" in README.md.
  form.addEventListener('submit', e => {
    e.preventDefault();
    form.hidden = true;
    sent.hidden = false;
    sent.focus();
  });

  document.addEventListener('pointermove', e => {
    const g = e.target.closest && e.target.closest('[data-glass]');
    if (!g || still()) return;
    const b = g.getBoundingClientRect();
    g.style.setProperty('--mx', e.clientX - b.left + 'px');
    g.style.setProperty('--my', e.clientY - b.top + 'px');
  });

  draw(current);
  if (current.section) place(current);
})();
