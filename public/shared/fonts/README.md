# Self-hosted fonts

All three sites (public website, admin, field app) use the same two fonts, set up once in
`public/shared/css/tokens.css` (`--font-display`, `--font-body`). The files come from Google
Fonts but are served from here rather than from Google's servers:

- the field app's offline cache (`public/field/sw.js`) only stores files from our own site, so a
  Google-hosted font would fall back to a system font with no signal;
- it saves a second connection on slow, costly field connections;
- the browser caches the fonts with the rest of the site.

Both are under the SIL Open Font License 1.1, which allows self-hosting and bundling with
software; the fonts may not be sold on their own.

| File | Font | Used for | Size |
|---|---|---|---|
| `playfair-display-700-latin.woff2`, `-latin-ext.woff2` | Playfair Display Bold | Logo, headings, page titles, big numbers | 22 + 12 KB |
| `lato-400-latin.woff2`, `-latin-ext.woff2` | Lato Regular | All body text: paragraphs, forms, tables, labels, navigation | 13 + 2 KB |
| `lato-700-latin.woff2`, `-latin-ext.woff2` | Lato Bold | Buttons, labels, emphasis | 13 + 2 KB |
| `lato-400-italic-latin.woff2`, `-latin-ext.woff2` | Lato Italic | Italic text (public site and admin only) | 14 + 2 KB |

Only these weights exist on purpose: don't use `font-weight` values other than 400 and 700, or the
browser fakes them.

Each font is split into Latin and Latin Extended files (`unicode-range` in `tokens.css`), so a page
downloads the extended file only if its text needs it (names with accents). The pages preload the
Playfair and Lato Regular Latin files so the first view doesn't redraw in a fallback font, and every
`@font-face` uses `font-display: swap`, so text shows at once in the fallback (Georgia for
headings, the system sans-serif for body text) if the fonts are slow or missing.

Playfair's default numbers dip below the line ("old-style"); `tokens.css` switches them to
full-height numbers everywhere.

Source: Google Fonts, downloaded 2026-12-03.
