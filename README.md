# NB Equipment website

The new NB Equipment website: a home page with news, a page for each machine range and each machine, news stories and an enquiry panel, with an admin site for editing them.

It runs on Cloudflare Workers. The website is plain HTML, CSS and JavaScript with nothing to build, and a small server part runs the admin site. No packages are needed.

## What is where

| File | What it holds |
| --- | --- |
| `public/index.html` | The page frame, enquiry panel and section layout |
| `public/js/content.js` | The starting content: machine ranges and machines, news, quotes, home page text, menu, footer and privacy policy |
| `public/js/pages.js` | The machine, news and privacy policy pages, used by both the server and the browser |
| `public/js/site.js` | The home page, navigation and transitions |
| `public/js/glass.js` | The liquid glass: bending at the edges (Chrome and Edge on computers), light and sliding pills |
| `public/css/site.css` | Colours, type and layout |
| `public/images/` | Photos and logos. The website shows the WebP copies of our own photos. After adding or changing a JPEG here, run `python3 scripts/photos.py` to make them |
| `public/admin/` | The admin screens. `editor.js` is the formatted text editor, built on ProseMirror, which is kept in `prosemirror.js` |
| `src/` | The server part: sign-in, checks, published content, uploaded photos, enquiries, and sending machine, news and privacy policy pages complete |
| `wrangler.jsonc` | Cloudflare settings |

On phones and tablets the menu is a bar along the bottom with the enquiry button in the middle (`js/site.js`, "Phones and tablets"). It shows up to four menu links that have an icon: Machines, Customers, News and Our team. Anything else added to the menu in the admin site brings back the menu button at the top, which lists everything.

## Putting it online

In Cloudflare, the `nb-equipment` Worker is connected to this repository. Under **Settings > Build**, the production branch must be `main`, and the deploy command `npx wrangler deploy`. Each change to `main` then goes live by itself.

The first deploy creates the database, and its data is kept between deploys. Each pull request gets a preview at its own address, with a separate, empty database.

## Page addresses

| Address | Page |
| --- | --- |
| `/machines/bag-making` | A machine range |
| `/machines/bag-making/ts-1600` | A machine |
| `/news`, `/news/magic-mea-t40` | All news, and a story |
| `/privacy-policy` | The privacy policy. The address on the old website, `/privacy-policy.html`, goes to it |
| `/sitemap.xml`, `/robots.txt` | For search engines, always up to date with what is published |

An address is made from the name in the admin site, and stays the same once published. The older `#/machines/...` addresses go to the new ones.

## The admin site

It is at `/admin/`. It shows enquiries, and edits news, machine ranges and the machines in them, home page text, customer quotes, the menu, the footer and the privacy policy, and manages who can sign in. **Publish** puts the changes on the website.

Once something has been published, `public/js/content.js` is no longer used. Published content and photos live in Cloudflare, not in this repository. A field added to the website later takes its text from `public/js/content.js` until you publish again.

### Setting it up

1. In Cloudflare, open the `nb-equipment` Worker, then **Settings > Variables and Secrets**. Add a secret named `SETUP_CODE` with at least 12 characters of your choice, and deploy it. This proves the person setting up owns the website.
2. Open `/admin/` and enter that code, your email and a password.
3. Scan the QR code with an authenticator app, and save the recovery codes it shows.

### Adding users

Everyone who can sign in has full access, including to users. Under **Users**, type someone's email address to get an invitation link, and send it to them yourself. The link works once, for 7 days. It lets them choose a password and connect their own phone.

Removing someone signs them out straight away. You cannot remove yourself.

### Locked out

Use a recovery code in place of the phone code. If you have lost those too, another user can make you a **New link** under **Users**.

If nobody can sign in, change `SETUP_CODE` in Cloudflare to a new value and open `/admin/` to set up again, with the same email address to replace your old sign-in. Everyone is signed out, but the website's content and other users are kept.

### How it is protected

- Password (stored hashed, with scrypt) plus a phone code on every sign-in. Each code works once.
- Adding a user or making a new link needs your password and a phone code.
- Five failed sign-ins block that address for 15 minutes.
- Sessions end after 2 hours without use. Cookies are secure, HTTP-only and same-site, and each change carries a session token.
- The server checks every field and link, and lets only simple formatting through in the privacy policy. Uploads must be JPEG or PNG, and are only ever served as pictures.
- The previous version of the content is kept at each publish, up to 30.

### Trying it on your own computer

Put `SETUP_CODE=something-long-enough` in a file named `.dev.vars`, run `npx wrangler dev`, and open `http://localhost:8787/admin/`.

## Enquiries

The form sends to `/enquiry`. Each enquiry is kept in the website's database and listed under **Enquiries** in the admin site, where it can be deleted. Nothing is deleted automatically.

### Emailing them to you

Enquiries are also emailed once two secrets are in Cloudflare. Emails are sent by [Resend](https://resend.com), because Cloudflare can only send email for a domain that uses its DNS.

1. Create a Resend account **with the email address that should receive enquiries**. Until a domain is verified, Resend only delivers to that address.
2. In Resend, create an API key with sending access.
3. In Cloudflare, open the `nb-equipment` Worker, then **Settings > Variables and Secrets**, and add these secrets:
   - `RESEND_API_KEY`: the key from step 2
   - `ENQUIRY_EMAIL`: the address that should receive enquiries
4. Send a test enquiry. If it is marked "Not emailed" in the admin site, the reason is in the Worker's logs.

Keep the address and the key out of this repository, because it is public. To send from your own domain or to a different address, verify the domain in Resend and add `ENQUIRY_FROM`, for example `NB Equipment website <website@example.co.uk>`.

### Limits

One address can send 5 enquiries in 15 minutes, and everyone together 100. A hidden field catches simple spam programs.

## Still to do before moving the domain

- **Fonts:** Manrope (headings) and Inter (everything else) load from Google Fonts.
