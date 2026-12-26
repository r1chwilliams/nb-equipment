// Checks everything sent for publishing. Only the fields listed here are kept, so nothing unexpected reaches the website.
import { Refused } from './refused.js';

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);

export function text(from, key, label, max, needed = true) {
  const raw = from[key] ?? '';
  if (typeof raw !== 'string') throw new Refused(`${label}: this must be text.`);
  const value = raw.replace(/[\x00-\x08\x0B-\x1F\x7F]/g, '').trim();
  if (needed && !value) throw new Refused(`${label} is empty.`);
  if (value.length > max) throw new Refused(`${label} is too long. The limit is ${max} characters.`);
  return value;
}

function list(from, key, label, min, max) {
  const value = from[key];
  if (!Array.isArray(value) || !value.every(isObject)) throw new Refused(`${label}: this must be a list.`);
  if (value.length < min) throw new Refused(`${label}: keep at least ${min}.`);
  if (value.length > max) throw new Refused(`${label}: the limit is ${max}.`);
  return value;
}

function checkId(from, label, seen) {
  const { id } = from;
  if (typeof id !== 'string' || id.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw new Refused(`${label}: its web address is not valid.`);
  if (seen.has(id)) throw new Refused(`${label}: another entry has the same web address.`);
  seen.add(id);
  return id;
}

function checkDate(from, label) {
  const date = text(from, 'date', `${label}: the date`, 10, false);
  const parsed = new Date(`${date}T00:00:00Z`);
  if (date && (!/^\d{4}-\d\d-\d\d$/.test(date) || isNaN(parsed) || parsed.toISOString().slice(0, 10) !== date)) throw new Refused(`${label}: the date is not valid.`);
  return date;
}

function checkLink(from, label, machines, news) {
  const link = text(from, 'link', `${label}: the link`, 500);
  if (['#top', '#machines', '#news', '#customers', '#people', '#/news'].includes(link)) return link;
  const page = link.match(/^#\/(machines|news)\/([\w-]+)$/);
  if (page) {
    if ((page[1] === 'news' ? news : machines).has(page[2])) return link;
    throw new Refused(`${label}: it links to a page that no longer exists.`);
  }
  if (/^https?:\/\/[^\s/?#]+\S*$/i.test(link) || /^(mailto:[^\s@]+@[^\s@]+|tel:\+?[\d ]+)$/.test(link)) return link;
  throw new Refused(`${label}: use a full web address that starts with https://`);
}

const HOME = {
  heroTitle: ['Main heading', 90], heroText: ['Opening text', 300], finderTitle: ['Finder heading', 80],
  makersTitle: ['Manufacturers heading', 80], machinesTitle: ['Products heading', 80], machinesText: ['Products text', 400], newsTitle: ['News heading', 80],
  customersTitle: ['Customer quotes heading', 80], teamTitle: ['Team heading', 80], teamText: ['Team text', 1000],
};

/** @param photoExists says whether a photo path is one the website has */
export function checkContent(input, photoExists) {
  const from = isObject(input) ? input : {};
  const homeFrom = isObject(from.home) ? from.home : {};
  const footerFrom = isObject(from.footer) ? from.footer : {};
  const machineIds = new Set(), newsIds = new Set(), quoteIds = new Set();

  const image = (one, key, label) => {
    if (!one[key]) throw new Refused(`${label}: choose a photo.`);
    if (typeof one[key] !== 'string' || !photoExists(one[key])) throw new Refused(`${label}: that photo is missing. Choose another.`);
    return one[key];
  };

  const home = Object.fromEntries(Object.entries(HOME).map(([key, [label, max]]) => [key, text(homeFrom, key, `Home page: ${label}`, max)]));

  home.facts = list(homeFrom, 'facts', 'Home page: reasons to choose you', 0, 4).map(f => {
    const title = text(f, 'title', 'Home page: the heading of a reason', 60);
    return { title, text: text(f, 'text', `Home page: the text for "${title}"`, 200) };
  });

  const machines = list(from, 'machines', 'Products', 1, 60).map((m, i) => {
    const name = text(m, 'name', `Product ${i + 1}: the name`, 80);
    return {
      id: checkId(m, name, machineIds),
      name,
      maker: text(m, 'maker', `${name}: the manufacturer`, 100),
      img: image(m, 'img', name),
      line: text(m, 'line', `${name}: the one-line summary`, 160),
      intro: text(m, 'intro', `${name}: the introduction`, 600),
      uses: text(m, 'uses', `${name}: the typical uses`, 300, false),
      makerText: text(m, 'makerText', `${name}: the text about the manufacturer`, 400, false),
      models: list(m, 'models', `${name}: models`, 0, 40).map(d => ({
        name: text(d, 'name', `${name}: a model name`, 120),
        text: text(d, 'text', `${name}: a model description`, 600),
        img: d.img ? image(d, 'img', `${name}: a model`) : '',
      })),
    };
  });

  const news = list(from, 'news', 'News', 0, 500).map((n, i) => {
    const title = text(n, 'title', `News story ${i + 1}: the headline`, 140);
    if (!Array.isArray(n.body) || !n.body.length || n.body.length > 60) throw new Refused(`${title}: write the story.`);
    return {
      id: checkId(n, title, newsIds),
      title,
      date: checkDate(n, title),
      img: image(n, 'img', title),
      short: text(n, 'short', `${title}: the summary`, 300),
      body: n.body.map(p => text({ p }, 'p', `${title}: a paragraph`, 5000)),
    };
  });

  const quotes = list(from, 'quotes', 'Customer quotes', 0, 30).map((q, i) => {
    const company = text(q, 'company', `Customer quote ${i + 1}: the company`, 80);
    return {
      id: checkId(q, company, quoteIds),
      company,
      logo: image(q, 'logo', company),
      text: text(q, 'text', `${company}: the quote`, 600),
      who: text(q, 'who', `${company}: the person`, 80),
      role: text(q, 'role', `${company}: the person's role`, 200),
    };
  });

  const team = list(from, 'team', 'Team', 0, 12).map(p => {
    const name = text(p, 'name', 'Team: a name', 80);
    return { name, role: text(p, 'role', `${name}: the job title`, 80), img: image(p, 'img', name) };
  });

  const needs = list(from, 'needs', 'Finder buttons', 0, 12).map(n => {
    const label = text(n, 'label', 'Finder button: the text', 40);
    if (!machineIds.has(n.machine)) throw new Refused(`Finder button "${label}": choose a product.`);
    return { label, machine: n.machine };
  });

  const links = (where, key, label, max) => list(where, key, label, 0, max).map(l => {
    const name = text(l, 'label', `${label}: the text of a link`, 40);
    return { label: name, link: checkLink(l, `${label} link "${name}"`, machineIds, newsIds) };
  });

  const phone = text(footerFrom, 'phone', 'Footer: the phone number', 30);
  if (!/^\+?[\d ()]+$/.test(phone)) throw new Refused('Footer: the phone number can only have numbers, spaces and brackets.');
  const footer = {
    title: text(footerFrom, 'title', 'Footer: the heading', 100),
    phone,
    company: text(footerFrom, 'company', 'Footer: the company details', 300),
    links: links(footerFrom, 'links', 'Footer', 10),
  };

  return { home, menu: links(from, 'menu', 'Menu', 7), footer, needs, machines, news, quotes, team };
}

/** The photo's type, from its first bytes. The name and type the browser gave are ignored. */
export function photoType(bytes) {
  const starts = (...values) => values.every((v, i) => bytes[i] === v);
  if (starts(0xff, 0xd8, 0xff)) return 'jpg';
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  throw new Refused('Use a JPEG or PNG photo.');
}
