// Checks formatted text from the admin site's editor. The pages show it as HTML, so only the tags below, in the right places, are let through.
import { esc } from '../public/js/pages.js';
import { Refused } from './refused.js';

const INLINE = ['strong', 'em', 'a', 'br', '#text'];
const INSIDE = {
  '': ['p', 'h2', 'h3', 'ul', 'ol'],
  p: INLINE, h2: INLINE, h3: INLINE, strong: INLINE, em: INLINE, a: INLINE,
  ul: ['li'], ol: ['li'], li: ['p', 'ul', 'ol'],
};
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0' };
const plain = html => html.replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name) => ENTITIES[name]);

/** Returns the text rebuilt from its allowed parts. `checkHref` returns a link's address, or refuses it. */
export function richText(html, label, max, checkHref) {
  const wrong = () => new Refused(`${label} has formatting that the website cannot show. Paste it again as plain text.`);
  if (typeof html !== 'string') throw wrong();
  if (html.length > max) throw new Refused(`${label} is too long.`);

  const open = [];
  let out = '', words = '';
  for (const [part, close, tag, href] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)(?: href="([^"]*)")?>|[^<]+|</g)) {
    const inside = open.at(-1) || '';
    if (close) {
      if (tag !== inside || href !== undefined) throw wrong();
      open.pop();
      out += `</${tag}>`;
      continue;
    }
    if (!INSIDE[inside].includes(tag || '#text') || part === '<' || (tag === 'a') !== (href !== undefined) || (tag === 'a' && open.includes('a'))) throw wrong();
    if (!tag) {
      const text = plain(part).replace(/[\x00-\x08\x0B-\x1F\x7F]/g, '');
      words += text;
      out += esc(text);
    } else {
      out += tag === 'a' ? `<a href="${esc(checkHref(plain(href)))}">` : `<${tag}>`;
      if (tag !== 'br') open.push(tag);
      if (open.length > 40) throw wrong();
    }
  }
  if (open.length) throw wrong();
  if (!words.trim()) throw new Refused(`${label} is empty.`);
  return out;
}
