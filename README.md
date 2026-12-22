# NB Equipment website

The new NB Equipment website: a home page with news, eight machine ranges, news stories and an enquiry panel.

It is plain HTML, CSS and JavaScript. There is nothing to install or build. Open `index.html` in a browser to see it, or upload the whole folder to any web host.

## What is where

| File | What it holds |
| --- | --- |
| `index.html` | The home page, top bar, footer and enquiry panel |
| `js/content.js` | Machines, news stories and customer quotes |
| `js/site.js` | Page drawing, navigation, transitions |
| `css/site.css` | Colours, type and layout |
| `images/` | Photos and logos |

## Adding a news story

Add an entry at the top of `NEWS` in `js/content.js` and put its photo in `images/`. The first four stories show on the home page, and the first one is the large one.

## Still to do before going live

- **Enquiry form:** it does not send anything. It shows a preview message instead. Connect it in the `submit` handler in `js/site.js`, then replace the message in `index.html`.
- **Privacy policy:** the footer links to the page on the current website, so that page needs a home on the new one.
- **Font:** Manrope loads from Google Fonts.
