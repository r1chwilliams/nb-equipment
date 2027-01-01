// Liquid glass: bends what is behind a panel's edges, moves the light with the pointer or a finger, and slides the pill between choices.
// css/site.css draws the glass itself. Without this file it still works as frosted glass.

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Bending at the edges ---------- */

// Only Chromium browsers can bend a backdrop. Phones and tablets are left out to save their batteries.
const bends = navigator.userAgentData?.brands.some(b => b.brand === 'Chromium') && matchMedia('(hover: hover) and (pointer: fine)').matches;
const SVG = 'http://www.w3.org/2000/svg';
let filters, count = 0;

const node = (name, attributes) => {
  const el = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
};

/** A picture of how far each point is shifted: red for sideways, green for up and down, mid grey for not at all. Drawn at half size. */
function lensMap(width, height, radius, edge) {
  const canvas = document.createElement('canvas');
  const w = canvas.width = Math.ceil(width / 2), h = canvas.height = Math.ceil(height / 2);
  const context = canvas.getContext('2d'), picture = context.createImageData(w, h), { data } = picture;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      // Distance in from the rounded edge, and the direction of that edge
      const px = (x + .5) * width / w - width / 2, py = (y + .5) * height / h - height / 2;
      const qx = Math.abs(px) - width / 2 + radius, qy = Math.abs(py) - height / 2 + radius;
      const corner = qx > 0 && qy > 0, length = corner ? Math.hypot(qx, qy) : Math.max(qx, qy);
      const near = Math.min(1, Math.max(0, 1 - (radius - length) / edge));
      const bend = 1 - Math.sqrt(1 - near * near);
      const nx = corner ? qx / length : qx > qy ? 1 : 0, ny = corner ? qy / length : qx > qy ? 0 : 1;
      data[i] = 128 - Math.sign(px) * nx * bend * 127;
      data[i + 1] = 128 - Math.sign(py) * ny * bend * 127;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  context.putImageData(picture, 0, 0);
  return canvas.toDataURL();
}

function bend(el) {
  const width = el.offsetWidth, height = el.offsetHeight, size = `${width} ${height}`;
  if (!width || !height || el.dataset.bent === size) return;
  el.dataset.bent = size;
  const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, width / 2, height / 2);
  const edge = Math.min(44, height / 2), id = `lens-${++count}`;
  const filter = node('filter', { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, width, height, 'color-interpolation-filters': 'sRGB' });
  filter.append(
    node('feImage', { href: lensMap(width, height, radius, edge), x: 0, y: 0, width, height, preserveAspectRatio: 'none', result: 'map' }),
    node('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: edge * 3.4, xChannelSelector: 'R', yChannelSelector: 'G' }),
  );
  filters.append(filter);
  document.getElementById(el.dataset.lens)?.remove();
  el.dataset.lens = id;
  el.style.setProperty('--lens', `url(#${id})`);
}

export function startBending(elements) {
  if (!bends) return;
  filters = node('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' });
  document.body.append(filters);
  const waiting = new Map();
  const sizes = new ResizeObserver(entries => {
    for (const { target } of entries) {
      clearTimeout(waiting.get(target));
      waiting.set(target, setTimeout(bend, target.dataset.bent ? 120 : 0, target));
    }
  });
  for (const el of elements) sizes.observe(el);

  // If scrolling isn't smooth on this computer, only the menu bar keeps its bent edge. The rest stay as frosted glass.
  const gaps = [];
  let last = 0;
  const time = now => {
    if (last && now - last < 400) gaps.push(now - last);
    last = now;
    if (gaps.length < 40) return;
    removeEventListener('scroll', start);
    if (gaps.sort((a, b) => a - b)[20] < 24) return;
    sizes.disconnect();
    for (const timer of waiting.values()) clearTimeout(timer);
    for (const el of [...elements].slice(1)) el.style.removeProperty('--lens');
  };
  let waitingForFrame = false;
  const start = () => {
    if (waitingForFrame) return;
    waitingForFrame = true;
    requestAnimationFrame(now => { waitingForFrame = false; time(now); });
  };
  addEventListener('scroll', start, { passive: true });
}

/* ---------- Light that follows the pointer ---------- */

// A button on a panel is lit as well as the panel
const lit = new Map();
document.addEventListener('pointermove', e => {
  for (const kind of ['[data-glass]', '.cta']) {
    const glass = e.target.closest?.(kind), before = lit.get(kind);
    if (before && before !== glass) for (const name of ['--mx', '--my', '--angle']) before.style.removeProperty(name);
    lit.set(kind, glass);
    if (!glass || still()) continue;
    const box = glass.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    glass.style.setProperty('--mx', x + 'px');
    glass.style.setProperty('--my', y + 'px');
    glass.style.setProperty('--angle', Math.atan2(y - box.height / 2, x - box.width / 2) * 180 / Math.PI - 90 + 'deg');
  }
}, { passive: true });

/* ---------- Buttons swell and light up under a finger or the pointer ---------- */

let pressed, since;
document.addEventListener('pointerdown', e => {
  const button = e.target.closest?.('.cta,.chip,.quote-turn .go');
  if (!button || button.disabled || still()) return;
  const box = button.getBoundingClientRect();
  button.style.setProperty('--px', e.clientX - box.left + 'px');
  button.style.setProperty('--py', e.clientY - box.top + 'px');
  button.classList.add('press');
  pressed = button;
  since = e.timeStamp;
}, { passive: true });
// A quick tap still shows for a moment
for (const end of ['pointerup', 'pointercancel']) document.addEventListener(end, e => {
  const button = pressed;
  pressed = null;
  if (button) setTimeout(() => button.classList.remove('press'), Math.max(0, 200 - (e.timeStamp - since)));
}, { passive: true });

/* ---------- The pill that slides between choices ---------- */

/** Puts a pill in `box` and returns a function that slides it behind one of the box's children, or hides it. */
export function slider(box) {
  const pill = document.createElement('span');
  pill.className = 'pill';
  pill.hidden = true;
  box.prepend(pill);
  let at;
  const move = target => {
    const jump = pill.hidden || !target;
    at = target;
    pill.classList.toggle('on', Boolean(target));
    if (!target?.offsetWidth) return;
    pill.hidden = false;
    if (jump) pill.style.transition = 'none';
    pill.style.width = target.offsetWidth + 'px';
    pill.style.height = target.offsetHeight + 'px';
    pill.style.transform = `translate(${target.offsetLeft}px,${target.offsetTop}px)`;
    if (jump) { pill.offsetWidth; pill.style.transition = ''; }
  };
  new ResizeObserver(() => { if (at) { pill.hidden = true; move(at); } }).observe(box);
  return move;
}
