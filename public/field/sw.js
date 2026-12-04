/*
  SR&C Field: service worker (keeps the app itself on the phone).

  Why: a field worker in a village with no signal must still be able to open the app and
  record a report. The first visit (with signal) downloads the app's files once (~150 KB
  of code, styles and fonts); after that the app opens instantly from the phone, signal
  or not, and never re-downloads files it already has unless they've changed.

  What it does and doesn't store:
  - App files (HTML, CSS, JS, fonts, icons): stored, served from the phone first, and
    quietly refreshed in the background when there's signal ("stale-while-revalidate").
  - /api/... and /media/... : never stored here. Reports and photos live in IndexedDB
    (js/store.js), and server data must always be fresh. Photos of people must also never
    sit in a shared cache.

  Releasing a change: bump VERSION below. Phones pick up the new files the next time the
  app is opened with signal, and the old copy is deleted.
*/
const VERSION = "srca-field-v18"; // v18: shared brand (main) + sharper photos (photos.js)

// Everything the app needs to open and work offline (paths relative to /field/).
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/field.css",
  "./js/store.js",
  "./js/photos.js",
  "./js/sync.js",
  "./js/field-app.js",
  "./js/screens/signin.js",
  "./js/screens/home.js",
  "./js/screens/new.js",
  "./js/screens/entries.js",
  "./js/screens/sync.js",
  "./js/screens/account.js",
  "./icons/icon-192.png",
  "../shared/css/tokens.css",
  "../css/styles.css",
  "../shared/css/app.css",
  "../shared/js/icons.js",
  "../shared/js/ui.js",
  "../shared/js/api.js",
  // The fonts the app uses (no italics), Latin and Latin Extended, so names with accents
  // still show in the brand fonts offline.
  "../shared/fonts/lato-400-latin.woff2",
  "../shared/fonts/lato-400-latin-ext.woff2",
  "../shared/fonts/lato-700-latin.woff2",
  "../shared/fonts/lato-700-latin-ext.woff2",
  "../shared/fonts/playfair-display-700-latin.woff2",
  "../shared/fonts/playfair-display-700-latin-ext.woff2",
  "../assets/logo/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION)
      // cache: "reload" skips the browser's HTTP cache so we store the real latest files.
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("srca-field-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;           // let the browser handle it
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/media/")) return; // always live, never cached

  // Opening the app (any /field/ page address): ask the server first when there's signal
  // (the page is tiny), so a new version is never hidden behind an old copy; with no
  // signal, open the copy stored on the phone.
  // cache: "no-cache" makes the browser check with the server (a cheap "not changed" reply
  // if nothing changed) instead of reusing an old copy from its own HTTP cache, which once
  // served the pre-launch prototype page next to the new scripts and left a blank screen.
  if (req.mode === "navigate" && url.pathname.startsWith("/field")) {
    event.respondWith(
      fetch(url.pathname, { cache: "no-cache", credentials: "same-origin" })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put("./index.html", copy));
          }
          return res;
        })
        .catch(() => caches.open(VERSION).then((c) => c.match("./index.html")))
    );
    return;
  }

  // App files: answer from the phone straight away, refresh the stored copy in the background
  // (again checking with the server, not the browser's own HTTP cache).
  event.respondWith(
    caches.open(VERSION).then((cache) =>
      cache.match(req).then((cached) => {
        const fresh = fetch(req, { cache: "no-cache" }).then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || fresh;
      })
    )
  );
});
