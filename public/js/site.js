// Draws the pages from window.CONTENT and runs navigation, page transitions and the enquiry panel.
(() => {
  const $ = id => document.getElementById(id);
  const { home: HOME, menu: MENU, footer: FOOTER, needs: NEEDS, machines: MACHINES, news: NEWS, quotes: QUOTES, team: TEAM } = window.CONTENT;
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const arrow = (size = 18) => `<svg width="${size}" height="${size}" aria-hidden="true"><use href="#arrow"/></svg>`;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const home = $('home'), page = $('page'), bar = $('bar'), menu = $('menu'), burger = $('burger'), dialog = $('enquiry');
  const homeTitle = document.title, about = document.querySelector('meta[name=description]'), homeAbout = about.content;

  /* ---------- Text, menu and footer ---------- */

  const TEXT = { home: HOME, footer: FOOTER };
  for (const el of document.querySelectorAll('[data-text]')) {
    const [group, key] = el.dataset.text.split('.');
    el.textContent = TEXT[group][key];
  }

  const tel = 'tel:' + FOOTER.phone.replace(/[^\d+]/g, '').replace(/^0/, '+44');
  for (const a of document.querySelectorAll('[data-phone]')) { a.href = tel; a.textContent = FOOTER.phone; }

  const menuLinks = MENU.map(l => `<a class="navl" href="${esc(l.link)}">${esc(l.label)}</a>`).join('');
  $('links').innerHTML = menuLinks;
  menu.innerHTML = menuLinks + `<a class="navl" href="${esc(tel)}">Call ${esc(FOOTER.phone)}</a>`;
  const items = links => links.map(l => `<li><a href="${esc(l.link)}">${esc(l.label)}</a></li>`).join('');
  $('foot-machines').innerHTML = items(MACHINES.map(m => ({ label: m.name, link: '#/machines/' + m.id })));
  $('foot-menu').innerHTML = items(MENU.filter(l => l.link !== '#machines'));
  $('foot-links').innerHTML = items(FOOTER.links);
  $('foot-more').hidden = !FOOTER.links.length;
  const privacy = FOOTER.links.find(l => /privacy/i.test(l.label));
  if (privacy) $('privacy').innerHTML = ` <a href="${esc(privacy.link)}" target="_blank" rel="noopener">Read our privacy policy</a>.`;

  /* ---------- Home page ---------- */

  const day = n => n.date ? `<time class="d" datetime="${n.date}">${new Date(n.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</time>` : '';

  function showNeed(id) {
    const m = MACHINES.find(x => x.id === id);
    for (const b of $('needs').children) b.setAttribute('aria-pressed', b.dataset.id === id);
    $('matched').innerHTML = `<div class="match swap"><img src="${m.img}" alt=""><div class="match-t"><strong>${esc(m.name)}</strong>Made by ${esc(m.maker)}</div><a class="cta" href="#/machines/${m.id}">See machines ${arrow()}</a></div>`;
  }

  function showQuote(id) {
    const q = QUOTES.find(x => x.id === id);
    for (const b of $('logos').children) b.setAttribute('aria-pressed', b.dataset.id === id);
    $('quote').innerHTML = `<figure class="swap"><blockquote>“${esc(q.text)}”</blockquote><figcaption><strong>${esc(q.who)}</strong>${esc(q.role)}</figcaption></figure>`;
  }

  $('needs').innerHTML = NEEDS.map(n => `<button class="chip" type="button" data-id="${n.machine}">${esc(n.label)}</button>`).join('');
  $('facts').innerHTML = HOME.facts.map(f => `<li><strong>${esc(f.title)}</strong>${esc(f.text)}</li>`).join('');
  $('facts').hidden = !HOME.facts.length;
  $('ranges').innerHTML = MACHINES.map(m => `<a class="card range" href="#/machines/${m.id}"><div class="zoom"><img src="${m.img}" alt="" loading="lazy"><span class="go">${arrow(20)}</span></div><span class="t">${esc(m.name)}</span><span class="s">${esc(m.line)}</span><span class="by">${esc(m.maker)}</span><span class="view">View details</span></a>`).join('');

  // One entry for each manufacturer, apart from NB Equipment itself. "Magic MP, Italy" is shown as a name and a place.
  const makers = new Map();
  for (const m of MACHINES) if (!/^NB Equipment\b/i.test(m.maker) && !makers.has(m.maker)) makers.set(m.maker, m);
  $('makers').innerHTML = [...makers].map(([maker, m]) => {
    const [name, ...rest] = maker.split(', ');
    return `<li><a href="#/machines/${m.id}" aria-label="${esc(maker)}: ${esc(m.name)}"><strong>${esc(name)}</strong>${esc(rest.join(', '))}</a></li>`;
  }).join('');
  $('makers-box').hidden = !makers.size;
  $('logos').innerHTML = QUOTES.map(q => `<button class="logo" type="button" data-id="${q.id}" aria-label="Read what ${esc(q.company)} says"><img src="${q.logo}" alt=""></button>`).join('');
  $('about').innerHTML = [...MACHINES.map(m => m.name), 'Not sure yet'].map(name => `<label><input type="radio" name="machine" value="${esc(name)}" required><span>${esc(name)}</span></label>`).join('');

  $('team').insertAdjacentHTML('beforeend', TEAM.map(p => `<div class="card"><div class="zoom r28"><img src="${p.img}" alt="${esc(p.name)}" loading="lazy"></div><div><div class="person">${esc(p.name)}</div><div class="muted">${esc(p.role)}</div></div></div>`).join(''));

  // A section with nothing in it is left out.
  $('news').hidden = !NEWS.length;
  $('customers').hidden = !QUOTES.length;
  document.querySelector('.finder').hidden = !NEEDS.length;

  const lead = NEWS[0];
  if (lead) $('news-lead').innerHTML = `<a class="card lead" href="#/news/${lead.id}"><div class="zoom r28"><img src="${lead.img}" alt="" loading="lazy"></div>${day(lead)}<span class="t">${esc(lead.title)}</span><span class="s">${esc(lead.short)}</span></a>`;
  $('news-side').innerHTML = NEWS.slice(1, 4).map(n => `<a class="card side" href="#/news/${n.id}"><div class="zoom"><img src="${n.img}" alt="" loading="lazy"></div><span class="txt">${day(n)}<span class="t">${esc(n.title)}</span><span class="s">${esc(n.short)}</span></span></a>`).join('');

  const pick = (box, show) => $(box).addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) show(b.dataset.id); });
  pick('needs', showNeed);
  pick('logos', showQuote);
  if (NEEDS.length) showNeed(NEEDS[0].machine);
  if (QUOTES.length) showQuote(QUOTES[0].id);

  /* ---------- Other pages ---------- */

  const machinePage = m => {
    const next = MACHINES[(MACHINES.indexOf(m) + 1) % MACHINES.length];
    return `<section class="m-hero dark"><div class="wrap m-in"><div class="m-copy">
      <a class="more" href="#machines">Back to all machines</a><h1 tabindex="-1">${esc(m.name)}</h1><p>${esc(m.intro)}</p><button class="cta" type="button" data-enquire>Enquire about this range</button></div>
      <div class="m-photo"><img src="${m.img}" alt="${esc(m.name)} made by ${esc(m.maker)}"></div></div></section>
      <section class="m-about"><div class="wrap">${m.uses ? `<div><h2>Typical uses</h2><ul>${m.uses.split('\n').filter(u => u.trim()).map(u => `<li>${esc(u)}</li>`).join('')}</ul></div>` : ''}
      <div><h2>Made by ${esc(m.maker)}</h2>${m.makerText ? `<p>${esc(m.makerText)}</p>` : ''}</div></div></section>
      ${m.models.length ? `<section class="band white"><div class="wrap"><h2 class="h2">What we supply</h2><p class="lede">Supplied and supported in the UK by NB Equipment.</p>
      <ul class="models">${m.models.map(d => `<li>${d.img ? `<img src="${d.img}" alt="${esc(d.name)}" loading="lazy">` : ''}<div><h3>${esc(d.name)}</h3><p>${esc(d.text)}</p><button class="more" type="button" data-enquire="${esc(d.name)}" aria-label="Enquire about ${esc(d.name)}">Enquire ${arrow()}</button></div></li>`).join('')}</ul></div></section>` : ''}
      <section class="m-next"><div class="wrap"><a class="row" href="#/machines/${next.id}"><span class="rown">Next: ${esc(next.name)}</span>${arrow(22)}</a></div></section>`;
  };

  const newsPage = () => `<div class="newslist"><div class="wrap"><h1 tabindex="-1">News</h1><div class="tiles">${NEWS.map(n =>
    `<a class="card tile" href="#/news/${n.id}"><div class="zoom"><img src="${n.img}" alt=""></div>${day(n)}<span class="t">${esc(n.title)}</span><span class="s">${esc(n.short)}</span></a>`).join('')}</div></div></div>`;

  const storyPage = n => `<div class="story"><article><a class="more" href="#/news">Back to all news</a><h1 tabindex="-1">${esc(n.title)}</h1>${day(n)}<img class="story-img" src="${n.img}" alt="${esc(n.title)}">
    <div class="story-body">${n.body.map(p => `<p>${esc(p)}</p>`).join('')}<button class="cta" type="button" data-enquire>Talk to us about a project</button></div></article></div>`;

  /* ---------- Navigation ---------- */

  // Addresses: #/machines/<id>, #/news, #/news/<id>. Anything else is the home page, or a section of it.
  function read(hash) {
    const [, kind, id] = hash.match(/^#\/(machines|news)(?:\/([\w-]+))?$/) || [];
    const item = id && (kind === 'news' ? NEWS : MACHINES).find(x => x.id === id);
    if (item) return { key: hash, title: item.name || item.title, about: item.intro || item.short, html: kind === 'news' ? storyPage(item) : machinePage(item) };
    if (kind === 'news' && !id) return { key: hash, title: 'News', about: 'Orders, installations and machine news from NB Equipment.', html: newsPage() };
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
    about.content = isHome ? homeAbout : to.about;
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
    const photo = link && (link.querySelector('.zoom'));
    const old = page.querySelector('.m-photo, .story-img');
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
      else if (read(href).key === 'home') { e.preventDefault(); ($(href.slice(1)) || home).scrollIntoView({ behavior: still() ? 'instant' : 'smooth' }); }
    }
    const ask = e.target.closest('[data-enquire]');
    if (ask) {
      closeMenu();
      const machine = MACHINES.find(m => location.hash === '#/machines/' + m.id);
      for (const choice of form.elements.machine) choice.checked = Boolean(machine) && choice.value === machine.name;
      const model = ask.dataset.enquire;
      $('model').value = model;
      $('asking').textContent = `You are asking about: ${model}`;
      $('asking').hidden = !model;
      form.hidden = false;
      sent.hidden = true;
      $('problem').hidden = true;
      dialog.showModal();
    }
  });
  $('close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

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
      const res = await fetch('enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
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
