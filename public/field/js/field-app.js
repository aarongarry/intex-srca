/*
  SR&C Field: app shell.

  1. Sign-in gate: nobody signed in on this phone → the sign-in screen. Once signed in,
     the app works with no signal at all (who you are and your projects are saved on
     the phone), and stays signed in for 30 days so reports can send unattended.
  2. App bar with the connection strip: always says, in words, whether reports are
     safe on the phone, sending, or all sent. Tap it to open Sync.
  3. Bottom tab bar (Home · New report · My reports · Sync). Built once; screens render
     into <main>.
  4. Hash routes (#/new/project…) so the phone's back button works between steps.
  5. The list of "my reports": reports still on this phone merged with the server's
     list, each with one plain status (Saved on phone, Sent, Approved, Sent back…).

  Kept deliberately small (no libraries) for low-cost Android phones on costly data.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var S = SRCA.store, Sync = SRCA.sync;

  /* ---------- Data the screens read (refreshed from storage, then re-rendered) ---------- */
  var data = { reports: [], server: [] };

  function reload() {
    return S.reports.all().then(function (list) {
      data.reports = list;
      data.server = (S.server.get({ entries: [] }).entries) || [];
    });
  }

  // Friendly names for report types (database names are on the right).
  var TYPES = {
    "Project visit": { label: "Project visit", icon: "mapPin" },
    "People served": { label: "People helped", icon: "users" },
    "Business update": { label: "Business numbers", icon: "chart" },
    "Success story": { label: "Story", icon: "book" },
    "Baseline": { label: "Starting totals", icon: "list" },
  };
  function typeLabel(t) { return (TYPES[t] || {}).label || t; }
  function typeIcon(t) { return (TYPES[t] || {}).icon || "file"; }

  /*
    One list for "My reports": everything still on the phone, then everything the server
    knows about. A report that has been sent but isn't in the server list yet (we haven't
    refreshed) shows as "Sent". Each item gets a status key that maps to words + icon.
  */
  function myReports() {
    var items = [], seen = {};
    var fixesFor = {};
    data.reports.forEach(function (r) {
      if (r.kind === "fix") { fixesFor[r.entryId] = r; return; }
      seen[r.id] = true;
      items.push({
        id: r.id, onPhone: true, project: r.projectName, type: r.entryType, date: r.entryDate,
        createdAt: r.createdAt, photos: r.photos.length,
        status: r.state === "waiting" ? (r.received ? "sending" : "waiting") : r.state === "problem" ? "problem" : "sent",
        error: r.error,
      });
    });
    data.server.forEach(function (e) {
      if (seen[e.id]) return;
      var status = e.status === "Approved" ? "approved" : e.status === "Rejected" ? "rejected" : "review";
      if (e.fixWaiting) status = "fixwaiting";
      items.push({ id: e.id, onPhone: false, project: e.project, type: e.type, date: e.date,
        photos: e.photos, status: status, reviewNotes: e.reviewNotes, version: e.version, serverStatus: e.status,
        // What was reported (routes/field.js GET /entries), shown on the report page.
        notes: e.notes, voice: e.voice || 0, metrics: e.metrics || [] });
    });
    // A fix waiting on the phone is shown on the report it changes.
    items.forEach(function (it) { if (fixesFor[it.id] && fixesFor[it.id].state === "waiting") it.status = "fixsaved"; });
    return items.sort(function (a, b) { return (b.date + (b.createdAt || "")) > (a.date + (a.createdAt || "")) ? 1 : -1; });
  }

  // Reports (and fixes) still waiting to leave the phone.
  function waitingCount() { return data.reports.filter(function (r) { return r.state === "waiting"; }).length; }
  function needsAction() { return myReports().filter(function (i) { return i.status === "problem" || i.status === "rejected"; }); }

  // Status words + icon. Uses the field.css status colours (fstatus--saved, --synced…).
  var STATUS = {
    waiting: ["Saved on phone · waiting to send", "phone", "saved"],
    sending: ["Sending photos…", "cloudUp", "uploading"],
    problem: ["Needs fixing before it can send", "warning", "rejected"],
    sent: ["Sent", "checkCircle", "synced"],
    review: ["Sent · the office will check it", "clock", "synced"],
    approved: ["Approved", "checkCircle", "approved"],
    rejected: ["Sent back · see the note", "xCircle", "rejected"],
    fixsaved: ["Your change is saved · waiting to send", "phone", "saved"],
    fixwaiting: ["Your change is with the office", "conflict", "conflict"],
  };
  function status(item) {
    var m = STATUS[item.status] || STATUS.sent;
    return html`<span class="fstatus fstatus--${m[2]}">${icon(m[1], { size: 16 })}${m[0]}</span>`;
  }

  function lastSyncText() {
    var t = S.lastSync.get(null);
    if (!t) return "Not sent yet";
    var d = new Date(t);
    var today = new Date().toDateString() === d.toDateString();
    return (today ? "today at " : d.toLocaleDateString([], { month: "short", day: "numeric" }) + " at ") +
      d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  // The one-line connection message used by the app bar and Home.
  function connection() {
    var n = waitingCount(), st = Sync.state;
    var saved = ui.plural(n, "report", "reports");
    if (navigator.onLine === false) return { cls: "offline", icon: "wifiOff", text: n ? "No signal · " + saved + " saved on phone" : "No signal · you can still record reports" };
    if (st.running && st.progress) return { cls: "syncing", icon: "refresh", text: st.progress.label + "…" };
    if (st.needsSignIn) return { cls: "offline", icon: "lock", text: "Sign in to send " + saved };
    if (n) return { cls: "offline", icon: "phone", text: saved + " waiting to send" };
    if (!S.lastSync.get(null)) return { cls: "online", icon: "checkCircle", text: "Ready · nothing to send yet" };
    return { cls: "online", icon: "checkCircle", text: "All sent · " + lastSyncText() };
  }

  /* ---------- Shell ---------- */
  function renderAppbar() {
    var me = S.me.get(null);
    var p = connection();
    document.querySelector("[data-appbar]").innerHTML = String(html`
      <div class="appbar__row">
        <a class="appbar__brand" href="#/home" aria-label="SR&amp;C Field, home">${ui.raw(SRCA.MARK)}<span class="appbar__name">SR&amp;C Field</span></a>
        ${me ? html`<a class="avatar appbar__me" href="#/account" aria-label="Your account: ${me.name}">${ui.initials(me.name)}</a>` : ""}
      </div>
      ${me ? html`<a class="pill pill--${p.cls}" href="#/sync" aria-label="${p.text}. Open Sync.">${icon(p.icon, { size: 18 })}<span aria-hidden="true">${p.text}</span>${icon("chevronRight", { size: 18, cls: "pill__chev" })}</a>` : ""}`);
  }

  // Three tabs so "New report" (the main job) sits in the exact centre of the bar.
  // Sync isn't a tab: it opens from the status bar at the top of every screen, which is
  // where people look when they wonder "did it send?"
  var TABS = [
    { key: "home", label: "Home", icon: "home", href: "#/home" },
    { key: "new", label: "New report", icon: "plus", href: "#/new", big: true },
    { key: "entries", label: "My reports", icon: "list", href: "#/entries" },
  ];
  function renderTabbar(active) {
    var attention = needsAction().length;
    document.querySelector("[data-tabbar]").innerHTML = String(html`<ul role="list">
      ${TABS.map(function (t) {
        var cur = t.key === active ? ui.raw('aria-current="page"') : "";
        if (t.big) return html`<li><a class="tab-new" href="${t.href}" ${cur}><span class="tab-new__circle">${icon(t.icon, { size: 28 })}</span>${t.label}</a></li>`;
        return html`<li><a href="${t.href}" ${cur}>${icon(t.icon, { size: 24 })}${t.label}
          ${t.key === "entries" && attention ? html`<span class="tab-count" aria-hidden="true">${attention}</span><span class="visually-hidden">, ${attention} need your attention</span>` : ""}</a></li>`;
      })}</ul>`);
  }

  /* ---------- Routing ----------
     live: true → re-draw the screen when sync status changes (status screens only; never
     the report form, so nothing a worker is typing gets disturbed). */
  var ROUTES = [
    { path: "signin", screen: "signin", bare: true },
    { path: "home", screen: "home", tab: "home", live: true },
    { path: "new", screen: "new", tab: "new" },
    { path: "new/:step", screen: "new", tab: "new" },
    { path: "saved", screen: "saved", tab: "new", live: true },
    { path: "entries", screen: "entries", tab: "entries", live: true },
    { path: "entries/:id", screen: "entry", tab: "entries", live: true },
    { path: "entries/:id/fix", screen: "fix", tab: "entries" },
    { path: "sync", screen: "sync", tab: "sync", live: true },
    // Opened from your initials (top right). Not a tab, so no tab is highlighted.
    { path: "account", screen: "account", tab: null, live: true },
  ];
  var screens = {};
  function register(key, def) { screens[key] = def; }

  var first = true, lastPath = null, currentRoute = null;
  function render() {
    var loc = ui.parseHash();
    if (!loc.path) { location.replace("#/home"); return; }
    var m = ui.matchRoute(ROUTES, loc.path) || { route: { screen: "missing", tab: null }, params: {} };

    // Sign-in gate. (The phone remembers who signed in, so this works offline too.)
    var me = S.me.get(null);
    if (!me && m.route.screen !== "signin") { location.replace("#/signin"); return; }
    if (me && m.route.screen === "signin") { location.replace("#/home"); return; }

    currentRoute = m.route;
    var screen = screens[m.route.screen] || missing;
    var samePath = loc.path === lastPath;
    var keepId = samePath && document.activeElement ? document.activeElement.id : null, keepY = window.scrollY;

    document.querySelector("[data-app]").classList.toggle("is-bare", !!m.route.bare);
    renderAppbar();
    renderTabbar(m.route.tab);

    var view = document.querySelector("[data-view]");
    // First render only: keep anything typed into the built-in sign-in form (index.html)
    // while the scripts were still downloading.
    var typed = {};
    if (first) view.querySelectorAll("input[id]").forEach(function (i) { if (i.value) typed[i.id] = i.value; });
    var page = document.createElement("div"); // fresh container: old listeners go with it
    var ctx = { params: m.params, query: loc.query };
    page.innerHTML = String(screen.render(ctx));
    view.replaceChildren(page);
    Object.keys(typed).forEach(function (id) { var el = document.getElementById(id); if (el && !el.value) el.value = typed[id]; });
    document.title = (screen.title ? (typeof screen.title === "function" ? screen.title(ctx) : screen.title) + " · " : "") + "SR&C Field";
    var before = document.activeElement;
    if (screen.mount) screen.mount(page, ctx);
    var screenFocused = document.activeElement !== before && view.contains(document.activeElement);

    if (samePath) {
      if (keepId && document.getElementById(keepId)) document.getElementById(keepId).focus({ preventScroll: true });
      window.scrollTo(0, keepY);
    } else if (!first && !screenFocused) {
      var h = view.querySelector("h1");
      if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
      window.scrollTo(0, 0);
    }
    first = false;
    lastPath = loc.path;
  }

  var missing = {
    title: "Not found",
    render: function () {
      return html`<h1 class="f-title">Page Not Found</h1><a class="btn btn--outline f-btn soon-note" href="#/home">Back to Home</a>`;
    },
  };

  /* ---------- Toasts ---------- */
  function toast(message, iconName) {
    var region = document.querySelector("[data-toasts]");
    var el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = String(html`${icon(iconName || "checkCircle")}<span>${message}</span>`);
    region.appendChild(el);
    setTimeout(function () { el.remove(); }, 4200);
  }

  // Sync progress: refresh the data, then the chrome; re-draw the screen only on status screens.
  Sync.onChange(function () {
    reload().then(function () {
      if (!S.me.get(null)) return;
      renderAppbar();
      if (currentRoute) renderTabbar(currentRoute.tab);
      if (currentRoute && currentRoute.live) render();
    });
  });
  window.addEventListener("online", function () { renderAppbar(); });
  window.addEventListener("offline", function () { renderAppbar(); });
  window.addEventListener("hashchange", function () { reload().then(render); });

  /* ---------- Installing to the home screen ----------
     Android Chrome fires beforeinstallprompt when the app can be installed. We keep it and
     show our own "Add to home screen" card on Home, which calls prompt() when tapped. */
  var installEvent = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    installEvent = e;
    if (currentRoute && currentRoute.screen === "home") render();
  });
  window.addEventListener("appinstalled", function () { installEvent = null; });

  // Service worker: keeps the app itself on the phone so it opens with no signal (sw.js).
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(function () {});
    });
  }

  SRCA.field = {
    register: register,
    me: function () { return S.me.get(null); },
    data: data,
    reload: reload,
    myReports: myReports,
    waitingCount: waitingCount,
    needsAction: needsAction,
    connection: connection,
    lastSyncText: lastSyncText,
    typeLabel: typeLabel,
    typeIcon: typeIcon,
    status: status,
    toast: toast,
    refresh: render,
    installEvent: function () { return installEvent; },
    clearInstallEvent: function () { installEvent = null; },
  };

  document.addEventListener("DOMContentLoaded", function () {
    reload().then(function () {
      render();
      Sync.start();
    });
  });
})();
