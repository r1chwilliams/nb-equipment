// The formatted text editor. What it can hold matches what src/rich.js lets through.
import {
  baseKeymap, chainCommands, DOMParser, DOMSerializer, EditorState, EditorView, exitCode, history, keymap, liftListItem,
  redo, Schema, setBlockType, sinkListItem, splitListItem, toggleMark, undo, wrapInList,
} from './prosemirror.js';

/** Links the website can use: its own pages, web addresses, email addresses and phone numbers. */
export const isLink = link => /^(#\S+|https?:\/\/[^\s/?#]+\S*|mailto:[^\s@]+@[^\s@]+|tel:\+?[\d ]+)$/i.test(link);

const block = (tag, content, more = {}) => ({ content, group: 'block', parseDOM: [{ tag }], toDOM: () => [tag, 0], ...more });
/** Text pasted from Google Docs and Word. The styles are read as text, because the admin site's security policy turns inline styles off. */
const styled = pattern => ({ tag: 'span[style]', consuming: false, getAttrs: span => pattern.test(span.getAttribute('style')) && null });
const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: block('p', 'inline*'),
    // Pasted text can have any level of heading. The page's title is its only first-level one.
    heading: block('h2', 'inline*', { attrs: { level: { default: 2 } }, defining: true, toDOM: n => ['h' + n.attrs.level, 0], parseDOM: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((tag, i) => ({ tag, attrs: { level: i < 2 ? 2 : 3 } })) }),
    bullets: block('ul', 'item+'),
    numbers: block('ol', 'item+'),
    item: { content: 'paragraph (paragraph | bullets | numbers)*', parseDOM: [{ tag: 'li' }], toDOM: () => ['li', 0], defining: true },
    text: { group: 'inline' },
    br: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
  },
  marks: {
    link: { attrs: { href: {} }, inclusive: false, parseDOM: [{ tag: 'a[href]', getAttrs: a => (isLink(a.getAttribute('href')) ? { href: a.getAttribute('href') } : false) }], toDOM: m => ['a', { href: m.attrs.href }, 0] },
    strong: { parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: b => !/font-weight:\s*(normal|400)/.test(b.getAttribute('style')) && null }, styled(/font-weight:\s*(bold|[6-9]00)/)], toDOM: () => ['strong', 0] },
    em: { parseDOM: [{ tag: 'em' }, { tag: 'i' }, styled(/font-style:\s*italic/)], toDOM: () => ['em', 0] },
  },
});
const { paragraph, heading, bullets, numbers, item, br } = schema.nodes, { link, strong, em } = schema.marks;

const read = html => {
  const page = document.implementation.createHTMLDocument('');
  page.body.innerHTML = html;
  return DOMParser.fromSchema(schema).parse(page.body);
};
const write = doc => {
  const box = document.createElement('div');
  box.append(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
  return box.innerHTML;
};

const isList = node => node.type === bullets || node.type === numbers;
/** The list around the cursor, as [list, position], or null. */
function listAround({ $from }) {
  for (let d = $from.depth; d > 0; d--) if (isList($from.node(d))) return [$from.node(d), $from.before(d)];
  return null;
}

/** Makes a list, changes its kind, or takes the text out of it. */
const toggleList = type => (state, dispatch) => {
  const around = listAround(state.selection);
  if (!around) return wrapInList(type)(state, dispatch);
  if (around[0].type === type) return liftListItem(item)(state, dispatch);
  if (dispatch) dispatch(state.tr.setNodeMarkup(around[1], type));
  return true;
};

const newLine = (state, dispatch) => { if (dispatch) dispatch(state.tr.replaceSelectionWith(br.create()).scrollIntoView()); return true; };

const STYLES = [['Normal text', paragraph], ['Heading', heading, { level: 2 }], ['Small heading', heading, { level: 3 }]];

/** The whole link at the cursor, or the selected text: { from, to, href }. */
function linkRange({ selection: { $from, from, to, empty } }) {
  const has = node => node && link.isInSet(node.marks);
  if (!empty) {
    let mark;
    $from.doc.nodesBetween(from, to, node => { mark ||= has(node); });
    return { from, to, href: mark ? mark.attrs.href : '' };
  }
  const mark = has($from.nodeAfter) || has($from.nodeBefore);
  if (!mark) return { from, to, href: '' };
  let first = $from.index(), last = first, start = $from.pos - $from.textOffset, end = start;
  const { parent } = $from;
  if (!mark.isInSet(parent.maybeChild(first)?.marks || [])) { first -= 1; last -= 1; start -= parent.child(first).nodeSize; }
  end = start + parent.child(first).nodeSize;
  while (first > 0 && mark.isInSet(parent.child(first - 1).marks)) start -= parent.child(--first).nodeSize;
  while (last + 1 < parent.childCount && mark.isInSet(parent.child(last + 1).marks)) end += parent.child(++last).nodeSize;
  return { from: start, to: end, href: mark.attrs.href };
}

/**
 * @param h makes an element, as in admin.js
 * @param icon makes an icon button, as in admin.js
 * @param pickLink asks for a link: given the current one, it gives back a new one, '' to remove it, or null to leave it
 */
export function richEditor({ h, icon, label, html, onchange, pickLink }) {
  const run = command => { command(view.state, view.dispatch, view); view.focus(); };

  const editLink = async () => {
    const range = linkRange(view.state);
    const href = await pickLink(range.href, range.from === range.to);
    if (href !== null) {
      const tr = view.state.tr;
      // With nothing selected, the address itself becomes the text.
      if (range.from === range.to && href) tr.insertText(href.replace(/^(mailto|tel):/, ''), range.from);
      const to = tr.mapping.map(range.to);
      tr.removeMark(range.from, to, link);
      if (href) tr.addMark(range.from, to, link.create({ href }));
      view.dispatch(tr);
    }
    view.focus();
  };

  const style = h('select', { 'aria-label': 'Text style', onchange: () => { const [, type, attrs] = STYLES[style.value]; run(setBlockType(type, attrs)); } }, STYLES.map(([name], i) => h('option', { value: i }, name)));
  // Each tool: icon, name, command, and whether it is on at the cursor
  const markOn = type => state => (state.selection.empty ? Boolean(type.isInSet(state.storedMarks || state.selection.$from.marks())) : state.doc.rangeHasMark(state.selection.from, state.selection.to, type));
  const listOn = type => state => listAround(state.selection)?.[0].type === type;
  const TOOLS = [
    ['bold', 'Bold', toggleMark(strong), markOn(strong)],
    ['italic', 'Italic', toggleMark(em), markOn(em)],
    ['link', 'Link', null, state => Boolean(linkRange(state).href)],
    ['bullets', 'Bulleted list', toggleList(bullets), listOn(bullets)],
    ['numbers', 'Numbered list', toggleList(numbers), listOn(numbers)],
    ['indent', 'Move list item in', sinkListItem(item)],
    ['outdent', 'Move list item out', liftListItem(item)],
    ['undo', 'Undo', undo],
    ['redo', 'Redo', redo],
  ].map(([name, title, command, isOn]) => {
    const b = icon(name, title, () => (command ? run(command) : editLink()));
    // Keeps the selection in the text when a button is pressed.
    b.addEventListener('mousedown', e => e.preventDefault());
    return { b, command, isOn };
  });

  const showState = state => {
    const { parent } = state.selection.$from;
    style.value = parent.type === heading ? parent.attrs.level - 1 : 0;
    style.disabled = Boolean(listAround(state.selection));
    for (const { b, command, isOn } of TOOLS) {
      if (command) b.disabled = !command(state);
      if (isOn) b.setAttribute('aria-pressed', String(isOn(state)));
    }
  };

  const paper = h('div', { className: 'paper' });
  const view = new EditorView(paper, {
    state: EditorState.create({
      doc: read(html),
      plugins: [
        history(),
        keymap({
          'Mod-z': undo, 'Shift-Mod-z': redo, 'Mod-y': redo, 'Mod-b': toggleMark(strong), 'Mod-i': toggleMark(em), 'Mod-k': () => { editLink(); return true; },
          'Mod-]': sinkListItem(item), 'Mod-[': liftListItem(item), Enter: splitListItem(item), 'Shift-Enter': chainCommands(exitCode, newLine),
        }),
        keymap(baseKeymap),
      ],
    }),
    attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label },
    dispatchTransaction(tr) {
      view.updateState(view.state.apply(tr));
      showState(view.state);
      if (tr.docChanged) onchange(write(view.state.doc));
    },
  });
  showState(view.state);
  return h('div', { className: 'rich' }, h('div', { className: 'tools-bar', role: 'group', 'aria-label': 'Formatting' }, style, TOOLS.map(t => t.b)), paper);
}
