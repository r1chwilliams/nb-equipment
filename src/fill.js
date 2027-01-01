import { newId } from '../public/js/pages.js';

// Content published before a field was added does not have it. This fills those gaps from the starting content.
export function fillGaps(content, starting) {
  return { ...content, privacy: content.privacy ?? starting.privacy, home: { ...starting.home, ...content.home }, news: content.news.map(n => ({ ...n, topic: n.topic ?? starting.news.find(x => x.id === n.id)?.topic ?? '' })), machines: content.machines.map(m => fillRange(m, starting.machines.find(x => x.id === m.id))) };
}

function fillRange(range, from) {
  const models = [];
  for (const d of range.models) {
    const same = from?.models.find(x => x.name === d.name);
    models.push({ ...d, id: d.id ?? newId(same?.id ?? d.name, [...models, ...range.models]), img: d.img ?? same?.img ?? '', about: d.about ?? same?.about ?? '', features: d.features ?? same?.features ?? '', specs: d.specs ?? same?.specs ?? '' });
  }
  return { ...range, makerLogo: range.makerLogo ?? from?.makerLogo ?? '', uses: range.uses ?? from?.uses ?? '', makerText: range.makerText ?? from?.makerText ?? '', models };
}

/* ---------- One-time updates for content that was published before a change to the website ---------- */

export const LEVEL = 5;

/** Brings in new wording where the old wording was never edited, and adds new entries. Edited text is kept. */
export function upgrade(content, starting, level) {
  const next = fillGaps(content, starting);
  if (level < 2) designReview(next, starting);
  if (level < 3) machinePages(next, starting);
  if (level < 4) privacyPage(next);
  if (level < 5) editorial(next, starting);
  return next;
}

const isText = (one, before) => Object.entries(before).every(([key, text]) => one[key] === text);
const refresh = (one, from, before) => { for (const key of Object.keys(before)) if (one[key] === before[key]) one[key] = from[key]; };
const added = (list, from, ids) => from.filter(x => ids.includes(x.id) && !list.some(y => y.id === x.id));

// Level 2: the design review of December 2026
function designReview(next, starting) {
  refresh(next.home, starting.home, {
    heroTitle: 'The right machine for your packaging.',
    heroText: 'We supply UK companies with machines that make, print and pack. You deal directly with our family team in Bristol.',
    machinesTitle: 'Machines we supply',
    machinesText: 'Seven ranges from specialist European manufacturers, plus the sleeve storage we design and build ourselves.',
  });
  if (next.menu.map(l => l.link).join(' ') === '#machines #news #customers #people') next.menu = [0, 2, 1, 3].map(i => next.menu[i]);
  next.quotes = [...next.quotes, ...added(next.quotes, starting.quotes, ['primepac', 'gwalia'])];
  const after = next.news.findIndex(n => n.id === 'magic-mea-t40') + 1 || next.news.length;
  next.news = [...next.news.slice(0, after), ...added(next.news, starting.news, ['alert-packaging-second-system', 'north-america-sleeve-storage']), ...next.news.slice(after)];
}

// Level 3: a page for every machine. Entries that covered several machines are replaced by one for each.
const NEW_MODELS = [
  'me-l20-d-t35', 'me-l20d-1200', 'mtm-170', 'recotrim', 'easy-control-plus', 'gtsleeve-combi', 'eleflex', 'easyblock', 'gtsleeve-speedy', 'gtbridge', 'gtanilox',
  'lc-electra-evolution', 'vertical-wash', 'rollclean-hp', 'ultrawash', 'bikwash', 'fl-parts-washer',
];
const REPLACED_MODELS = [
  { name: 'Extrusion blow moulding', text: 'For hollow parts in polyethylene, polypropylene, PVC and other polymers, in continuous or intermittent versions.' },
  { name: 'Injection blow moulding', text: 'An accurate injection moulded neck, typically for small medical and single serve bottles.' },
  { name: 'Also available', text: 'Tray formers, island robots and stretch hooders.' },
  { name: 'EleFlex and EasyBlock', text: 'Seamless photopolymer sleeves, and joined sleeves for print widths over 1,650 mm.' },
  { name: 'GTBridge and GTAnilox', text: 'Bridge sleeves in aluminium or resin, and light anilox sleeves for ceramic coating.' },
];

function machinePages(next, starting) {
  refresh(next.home, starting.home, { machinesText: 'Eight ranges covering how packaging is made, printed and packed. Choose one to see the models.' });
  next.quotes = [...next.quotes, ...added(next.quotes, starting.quotes, ['amcor', 'east-riding-sacks', 'trioworld'])];
  for (const range of next.machines) {
    const from = starting.machines.find(m => m.id === range.id);
    if (!from) continue;
    refresh(range, from, { intro: 'Equipment that takes bottles and containers from the moulding machine to the finished pallet.' });
    refresh(range, from, { uses: 'Cleaning anilox rollers and plates\nRecovering used solvent\nCrushing used cans and pails' });
    range.models = range.models.filter(d => !REPLACED_MODELS.some(before => isText(d, before)));
    // Each new machine goes after the one it follows in the starting content.
    from.models.forEach((d, i) => {
      if (!NEW_MODELS.includes(d.id) || range.models.some(x => x.id === d.id)) return;
      const before = range.models.findIndex(x => x.id === from.models[i - 1]?.id);
      range.models.splice(i && before < 0 ? range.models.length : before + 1, 0, d);
    });
  }
}

// Level 4: the privacy policy has its own page here, instead of on the website before this one.
function privacyPage(next) {
  const own = l => (/^https?:\/\/(www\.)?nbequipment\.co\.uk\/privacy-policy\.html$/i.test(l.link) ? { ...l, link: '#/privacy-policy' } : l);
  next.menu = next.menu.map(own);
  next.footer = { ...next.footer, links: next.footer.links.map(own) };
}

// Level 5: the design review of January 2027. The dates are the ones the stories had on the website before this one.
function editorial(next, starting) {
  refresh(next.home, starting.home, {
    heroTitle: 'Specialist machinery and equipment for the packaging and printing industries.',
    heroText: 'We help UK companies make, print and pack, with machines from established European manufacturers and a family team that stays involved after installation.',
  });
  for (const story of next.news) if (!story.date) story.date = starting.news.find(x => x.id === story.id && x.title === story.title)?.date ?? '';
}
