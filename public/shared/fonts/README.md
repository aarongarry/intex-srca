# Self-hosted fonts

Every font the site uses is served from here (no Google Fonts link anywhere), so pages don't wait
on a second server and the browser caches the fonts with the site. All are under the SIL Open Font
License 1.1, which allows self-hosting and bundling with software; the fonts may not be sold on
their own.

| File | Font | Used by | Weights | Size | 
|---|---|---|---|---|
| `figtree-variable.woff2` | Figtree (variable) | Staff apps: admin and field (body text) | 300–900 | 20 KB |
| `young-serif-400.woff2` | Young Serif | Staff apps: admin and field (headings) | 400 | 18.5 KB |
| `bricolage-grotesque-latin.woff2`, `-latin-ext.woff2` | Bricolage Grotesque (variable, widths 75–100%) | Public website headings | 200–800 | 131 + 54 KB |
| `atkinson-hyperlegible-next-latin.woff2`, `-latin-ext.woff2` | Atkinson Hyperlegible Next (variable) | Public website body text | 200–800 | 34 + 19 KB |
| `atkinson-hyperlegible-next-italic-latin.woff2`, `-latin-ext.woff2` | Atkinson Hyperlegible Next Italic | Public website italics | 200–800 | 38 + 20 KB |

The public fonts are split into Latin and Latin Extended files (`unicode-range` in
`public/css/styles.css`), so a page downloads the extended file only if its text needs it. The
public pages preload the two Latin files so the first view doesn't redraw in a fallback font.

Sources: Google Fonts, downloaded 2026-12-01 (Figtree, Young Serif) and 2026-12-03 (Bricolage
Grotesque, Atkinson Hyperlegible Next).

**Why self-host for the field app?** Field staff use slow, costly connections. Serving the fonts
from our own site avoids an extra connection to Google and lets the app cache them for offline use;
the field app only loads Figtree and Young Serif (~39 KB, well under its 1 MB first-load budget).
