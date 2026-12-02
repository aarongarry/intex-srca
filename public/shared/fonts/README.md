# Self-hosted fonts (field app)

| File | Font | Weights | Size | License |
|---|---|---|---|---|
| `figtree-variable.woff2` | Figtree (variable) | 300–900 (the app uses 400 and 700) | 20 KB | SIL Open Font License 1.1 |
| `young-serif-400.woff2` | Young Serif | 400 | 18.5 KB | SIL Open Font License 1.1 |

Source: Google Fonts (latin subset), downloaded 2026-12-01. The OFL allows
self-hosting and bundling with software; the fonts may not be sold on their own.

**Why self-host for the field app?** Field staff use slow, costly connections.
Serving the fonts from our own site avoids an extra connection to Google, lets the
browser cache them with the app, and keeps the total at ~39 KB (well under the field
app's 1 MB first-load budget). The admin site and public site have no bandwidth limit and keep
the Google Fonts link.
