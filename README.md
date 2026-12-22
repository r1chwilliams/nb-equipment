# NB Equipment website

The new NB Equipment website: a home page with news, product pages, news stories and an enquiry panel, with an admin site for editing them.

The website is plain HTML, CSS and JavaScript, with nothing to install or build. The admin site needs a web host that runs **PHP 8** (with the usual `gd` and `mbstring` extensions). It does not need a database.

## What is where

| File | What it holds |
| --- | --- |
| `index.html` | The page frame, enquiry panel and section layout |
| `js/content.js` | The starting content: products, news, quotes, home page text, menu and footer |
| `js/site.js` | Page drawing, navigation, transitions |
| `css/site.css` | Colours, type and layout |
| `images/` | Photos and logos |
| `admin/` | The admin site |
| `live/` | Made on the server: published content and uploaded photos |

## The admin site

It is at `/admin/`. It edits news, products, home page text, customer quotes, the menu and the footer. **Publish** puts the changes on the website.

### Setting it up

1. Upload the whole folder to the web host, including the hidden `.htaccess` files in `live/` and `admin/data/`. The address must use `https://`.
2. Open `/admin/` on the website. This makes a set-up code.
3. In the host's file manager, open `admin/data/setup-code.php` and copy the code from it. This proves the person setting up owns the website.
4. Enter the code, choose a password, and scan the QR code with an authenticator app. Save the recovery codes it shows.

If a message says a folder cannot be written to, make `admin/data` and `live` writable by the web server.

On a host that does not use Apache (nginx, for example), block web access to `admin/data/` and stop PHP running in `live/`, because `.htaccess` files have no effect there.

### Updating the website's files later

Published content lives only on the server, in `live/`, and sign-in details in `admin/data/`. Neither is in this repository. When uploading a new version of the site, **do not delete or replace those two folders**. Back them up with the rest of the website. Once something is published, `js/content.js` is no longer used.

### Locked out

Use a recovery code in place of the phone code. If those are lost too, delete `admin/data/account.php` in the host's file manager and set up again from step 2. The website's content is not affected.

### How it is protected

- Password (stored hashed) plus a phone code on every sign-in. Each code works once.
- Five failed sign-ins block that address for 15 minutes.
- Sessions end after 2 hours without use. Cookies are secure, HTTP-only and same-site, and each change carries a session token.
- The server checks every field and link, and re-draws every uploaded photo.
- The previous version of the content is kept at each publish, up to 30.

### Trying it on your own computer

`php -S localhost:8000` in this folder, then open `http://localhost:8000/admin/`.

## Still to do before going live

- **Enquiry form:** it does not send anything. It shows a preview message instead. Connect it in the `submit` handler in `js/site.js`, then replace the message in `index.html`.
- **Privacy policy:** the footer links to the page on the current website, so that page needs a home on the new one.
- **Font:** Manrope loads from Google Fonts.
