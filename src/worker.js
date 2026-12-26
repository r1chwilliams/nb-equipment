// Handles what is not a file in public/: machine and news pages, the published content, uploaded photos, enquiries and the admin site's requests.
import { page } from './pages.js';
export { Site } from './site.js';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/admin/api' || pathname === '/enquiry' || pathname === '/live/content.js' || pathname.startsWith('/live/photos/')) {
      return env.SITE.getByName('site').fetch(request);
    }
    return (await page(request, env)) || new Response('Page not found', { status: 404 });
  },
};
