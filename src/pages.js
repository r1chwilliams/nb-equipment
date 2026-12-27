// Sends machine, news and privacy policy pages complete, with their own title and description, so search engines and shared links can read them.
import { address, allPaths, esc, pageAt, PRIVACY } from '../public/js/pages.js';

const NAME = 'NB Equipment';

/** Answers a request for a page, the sitemap or robots.txt. Returns null for any other address. */
export async function page(request, env) {
  const { origin, pathname } = new URL(request.url);
  if (pathname === '/robots.txt') return new Response(`User-agent: *\nDisallow: /admin/\n\nSitemap: ${origin}/sitemap.xml\n`);
  const isMap = pathname === '/sitemap.xml';
  // The policy's address on the website before this one
  if (pathname === `${PRIVACY}.html`) return Response.redirect(origin + PRIVACY, 301);
  if (!isMap && !/^\/(machines|news|privacy-policy)(\/|$)/.test(pathname)) return null;
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Unknown request', { status: 405, headers: { Allow: 'GET, HEAD' } });

  const tidy = pathname.replace(/\/+$/, '');
  if (tidy === '/machines') return Response.redirect(origin + address('#machines'), 302);
  if (tidy !== pathname) return Response.redirect(origin + tidy, 301);

  const content = await env.SITE.getByName('site').published();
  if (isMap) {
    const urls = allPaths(content).map(path => `<url><loc>${esc(origin + path)}</loc></url>`).join('\n');
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  }

  const to = pageAt(pathname, content) || pageAt('/machines/-', content);
  const title = `${to.title} | ${NAME}`;
  const set = (name, value) => ({ element: el => { el.setAttribute(name, value); } });
  const trail = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Home', '/'], ...to.trail].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + path })) };
  const extra = to.missing ? '<meta name="robots" content="noindex">'
    : `<meta property="og:url" content="${esc(origin + to.path)}">${to.img ? `<meta property="og:image" content="${esc(`${origin}/${to.img}`)}">` : ''}<script type="application/ld+json">${JSON.stringify(trail).replace(/</g, '\\u003c')}</script>`;

  const frame = await env.ASSETS.fetch(origin + '/');
  const sent = new HTMLRewriter()
    .on('title', { element: el => { el.setInnerContent(title); } })
    .on('meta[name=description], meta[property="og:description"]', set('content', to.about))
    .on('meta[property="og:title"]', set('content', title))
    .on('link[rel=canonical]', set('href', origin + to.path))
    .on('head', { element: el => { el.append(extra, { html: true }); } })
    .on('main#home', set('hidden', ''))
    .on('main#page', { element: el => { el.removeAttribute('hidden'); el.setInnerContent(to.html, { html: true }); } })
    .transform(frame);
  const headers = new Headers(sent.headers);
  headers.delete('ETag');
  headers.set('Cache-Control', 'no-cache');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return new Response(sent.body, { status: to.missing ? 404 : 200, headers });
}
