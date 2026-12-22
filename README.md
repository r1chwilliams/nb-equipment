# NB Equipment website

The new NB Equipment website: a home page with news, product pages, news stories and an enquiry panel, with an admin site for editing them.

It runs on Cloudflare Workers. The website is plain HTML, CSS and JavaScript with nothing to build, and a small server part runs the admin site. No packages are needed.

## What is where

| File | What it holds |
| --- | --- |
| `public/index.html` | The page frame, enquiry panel and section layout |
| `public/js/content.js` | The starting content: products, news, quotes, home page text, menu and footer |
| `public/js/site.js` | Page drawing, navigation, transitions |
| `public/css/site.css` | Colours, type and layout |
| `public/images/` | Photos and logos |
| `public/admin/` | The admin screens |
| `src/` | The server part: sign-in, checks, published content and uploaded photos |
| `wrangler.jsonc` | Cloudflare settings |

## Putting it online

In Cloudflare, the `nb-equipment` Worker is connected to this repository. Under **Settings > Build**, the production branch must be `main`, and the deploy command `npx wrangler deploy`. Each change to `main` then goes live by itself.

The first deploy creates the database, and Cloudflare only allows that from the production branch. Until then, builds of other branches fail. Data is kept between deploys.

## The admin site

It is at `/admin/`. It edits news, products, home page text, customer quotes, the menu and the footer. **Publish** puts the changes on the website.

Once something has been published, `public/js/content.js` is no longer used. Published content and photos live in Cloudflare, not in this repository.

### Setting it up

1. In Cloudflare, open the `nb-equipment` Worker, then **Settings > Variables and Secrets**. Add a secret named `SETUP_CODE` with at least 12 characters of your choice, and deploy it. This proves the person setting up owns the website.
2. Open `/admin/` and enter that code, your email and a password.
3. Scan the QR code with an authenticator app, and save the recovery codes it shows.

### Locked out

Use a recovery code in place of the phone code. If those are lost too, change `SETUP_CODE` in Cloudflare to a new value and open `/admin/` to set up again. The website's content is not affected.

### How it is protected

- Password (stored hashed, with scrypt) plus a phone code on every sign-in. Each code works once.
- Five failed sign-ins block that address for 15 minutes.
- Sessions end after 2 hours without use. Cookies are secure, HTTP-only and same-site, and each change carries a session token.
- The server checks every field and link. Uploads must be JPEG or PNG, and are only ever served as pictures.
- The previous version of the content is kept at each publish, up to 30.

### Trying it on your own computer

Put `SETUP_CODE=something-long-enough` in a file named `.dev.vars`, run `npx wrangler dev`, and open `http://localhost:8787/admin/`.

## Still to do before going live

- **Enquiry form:** it does not send anything. It shows a preview message instead. Connect it in the `submit` handler in `public/js/site.js`, then replace the message in `public/index.html`.
- **Privacy policy:** the footer links to the page on the current website, so that page needs a home on the new one.
- **Font:** Manrope loads from Google Fonts.
