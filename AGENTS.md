# AGENTS.md

Guidance for coding agents working in this repository.

## What this is

Goldfish Pad is a single static page: a scratchpad that clears itself a few seconds after the user stops typing. A goldfish swims to the end of the text and eats it character by character.

It is published with GitHub Pages from the root of the `main` branch at <https://dongss.github.io/goldfish-memory/>. There is no backend, no build step, no `package.json` and no test suite.

## Files

```
index.html            page structure and the default (English) strings
style.css             styles
i18n.js               interface strings for every language
app.js                countdown, goldfish animation, language switching
favicon.svg           icon
fonts/                subset LXGW WenKai (two weights) and its license, OFL.txt
tools/subset_font.py  rebuilds the font subset
.nojekyll             tells GitHub Pages to publish the files as they are
```

## Rules that must keep holding

The page promises that text never leaves it and never persists. Do not weaken any of these.

- No network. Do not add `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, analytics, CDN links, web fonts or any third-party resource.
- No storage. Do not add `localStorage`, `sessionStorage`, `IndexedDB`, cookies or a service worker. Language and duration choices are deliberately not saved.
- Keep the Content Security Policy in `index.html` as strict as it is (`default-src 'none'`, `connect-src 'none'`). Because of `style-src 'self'`, inline `<style>` blocks and `style=""` attributes do not work. Use classes, or set styles from JavaScript through `element.style`.
- Keep the clearing behaviour:
  - after the text is cleared, the textarea is replaced with a new element so the browser's undo history is dropped;
  - the text is cleared on `pagehide`, and again on `pageshow` if the browser restored it;
  - when the tab is hidden, the text is still cleared on time, without animation.
- Keep `autocomplete`, `autocorrect`, `autocapitalize` and `spellcheck` turned off on the textarea.
- Keep every asset path relative. The site is served from a subpath.
- Respect `prefers-reduced-motion`: the text is cleared at once and the goldfish does not move.

## Interface text

- All strings live in `i18n.js`. `index.html` repeats the English ones. That is what link previews, search engines and browsers without JavaScript see; the script then switches to the browser's language. Change both together.
- Every language block must have exactly the same keys as `en`.
- Tone: plain and functional. Say what a control does or what state the page is in. Do not personify the goldfish, and do not add jokes, slogans or clever asides.
- In Latin-script languages use the straight apostrophe `'`. The curly one is full-width in this font.
- To add a language, copy an existing block and use the lowercase primary language subtag as its key. It appears in the menu automatically.
- The language menu is a custom listbox (a button plus `role="listbox"`), not a native `<select>`, so it always opens below the button in the same order on every platform. Keep it usable from the keyboard.
- The menu lists languages in the order of the blocks in `i18n.js`: English first, then Latin-script languages alphabetically by their own name, then other scripts. Browser language detection is `detectLang` in `app.js`; Chinese variants are handled there as a special case.
- Translations other than Simplified Chinese were machine-made and have not been reviewed by native speakers.

## Font subset

`fonts/` holds only the glyphs the interface uses. After changing any string in `index.html` or `i18n.js`, rebuild it:

```bash
npm install --no-save @fontsource/lxgw-wenkai
pip install fonttools brotli
python3 tools/subset_font.py
```

The script prints the characters the source font lacks, if any. Characters outside the subset fall back to a system font, so a stale subset degrades the look but breaks nothing. Text typed into the pad always uses the system font.

## Checking a change

```bash
node --check app.js && node --check i18n.js
python3 -m http.server 8000   # then open http://localhost:8000
```

Then check by hand:

- type, stop, and watch the countdown finish and the text get eaten;
- type while the goldfish is eating: it stops and the countdown restarts;
- the clear button, the copy button and each duration;
- each language in the menu, at a desktop width and at about 360 px;
- undo after clearing does not bring the text back;
- the console shows no errors, and the Network panel shows no requests while typing.

## Commits

- Commit and push only when asked.
- Never commit local file paths, user or host names, email addresses, keys or tokens. Do not mention the local setup in any committed file.
- The project is MIT licensed (`LICENSE`). `fonts/OFL.txt` must stay next to the font files.
