// Content published before a field was added does not have it. This fills those gaps from the starting content.
export function fillGaps(content, starting) {
  const same = machine => starting.machines.find(m => m.id === machine.id);
  const photoOf = (machine, model) => same(machine)?.models.find(d => d.name === model.name)?.img ?? '';
  return {
    ...content,
    home: { ...starting.home, ...content.home },
    machines: content.machines.map(m => ({ ...m, uses: m.uses ?? same(m)?.uses ?? '', makerText: m.makerText ?? same(m)?.makerText ?? '', models: m.models.map(d => ({ ...d, img: d.img ?? photoOf(m, d) })) })),
  };
}

/* ---------- One-time update for content published before the design review of December 2026 ---------- */

export const LEVEL = 2;

const WORDS_BEFORE = {
  heroTitle: 'The right machine for your packaging.',
  heroText: 'We supply UK companies with machines that make, print and pack. You deal directly with our family team in Bristol.',
  machinesTitle: 'Machines we supply',
  machinesText: 'Seven ranges from specialist European manufacturers, plus the sleeve storage we design and build ourselves.',
};
const MENU_BEFORE = '#machines #news #customers #people';
const NEW_STORIES = ['alert-packaging-second-system', 'north-america-sleeve-storage'];
const NEW_QUOTES = ['primepac', 'gwalia'];

/** Brings in the new wording where the old wording was never edited, and adds the new quotes and stories. Edited text is kept. */
export function upgrade(content, starting) {
  const filled = fillGaps(content, starting);
  const added = (key, ids) => starting[key].filter(x => ids.includes(x.id) && !content[key].some(y => y.id === x.id));
  for (const [key, before] of Object.entries(WORDS_BEFORE)) if (filled.home[key] === before) filled.home[key] = starting.home[key];
  if (filled.menu.map(l => l.link).join(' ') === MENU_BEFORE) filled.menu = [0, 2, 1, 3].map(i => filled.menu[i]);
  filled.quotes = [...filled.quotes, ...added('quotes', NEW_QUOTES)];
  const after = filled.news.findIndex(n => n.id === 'magic-mea-t40') + 1 || filled.news.length;
  filled.news = [...filled.news.slice(0, after), ...added('news', NEW_STORIES), ...filled.news.slice(after)];
  return filled;
}
