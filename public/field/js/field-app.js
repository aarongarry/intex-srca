/*
  SR&C Field: app shell.

  1. App bar with the persistent connection/sync pill, and the bottom tab bar
     (Home · New entry · My entries · Sync). Built once; screens render into <main>.
  2. Hash routes (#/home, #/entries/FE-1046…) so the app opens from disk and the
     phone's back button works.
  3. Connection state for the demo: offline / syncing / online. In the real app this
     would come from the browser's network status and the upload queue; here it's
     switched from the Sync screen so each state can be shown in a presentation.
  4. Helpers shared by field screens: the signed-in staff member, their entries,
     the status label for each sync state.

  Kept deliberately small (no libraries) for low-cost Android phones on costly data.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var M = window.SRCA_MOCK;

  var me = M.fieldStaff.filter(function (f) { return f.id === M.currentFieldStaffId; })[0];

  /* ---------- Demo connection state ---------- */
  var CONN = ["offline", "syncing", "online"];
  var conn = sessionStorage.getItem("srca-field-conn");
  if (CONN.indexOf(conn) < 0) conn = "offline"; // start offline: the hardest, most important case

  /* ---------- Data helpers ---------- */
  function myEntries() {
    return M.fieldEntries.filter(function (e) { return e.recordedBy === me.id; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  }
  // Entries still on the phone (not yet fully uploaded).
  function waiting() { return myEntries().filter(function (e) { return e.syncState === "saved" || e.syncState === "uploading"; }); }
  function photosWaitingMB() {
    return waiting().reduce(function (mb, e) {
      var left = e.syncState === "uploading" ? e.photos.slice(e.upload.done) : e.photos;
      return mb + left.reduce(function (n, p) { return n + p.after; }, 0);
    }, 0);
  }
  function needsAction() { return myEntries().filter(function (e) { return e.syncState === "rejected" || e.syncState === "conflict"; }); }
  function subject(e) {
    var list = e.projectId ? M.projects : M.businesses, id = e.projectId || e.businessId;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    return "Entry";
  }
  function typeLabel(t) { return { "project-visit": "Project visit", "people-served": "People served", "business-metrics": "Business metrics", story: "Story" }[t]; }
  function typeIcon(t) { return { "project-visit": "mapPin", "people-served": "users", "business-metrics": "chart", story: "book" }[t]; }

  // What each sync state is called on the phone. Always icon + words.
  function status(e) {
    var s = e.syncState;
    var map = {
      saved: ["Saved on phone", "phone"],
      uploading: ["Uploading photos " + (e.upload ? e.upload.done + "/" + e.upload.total : ""), "cloudUp"],
      synced: ["Synced · waiting for review", "clock"],
      approved: ["Approved", "checkCircle"],
      rejected: ["Rejected", "xCircle"],
      conflict: ["Conflict · needs your choice", "conflict"],
    };
    var m = map[s];
    return html`<span class="fstatus fstatus--${s}">${icon(m[1], { size: 16 })}${m[0]}</span>`;
  }

  function pillContent() {
    var n = waiting().length;
    if (conn === "offline") return { cls: "offline", icon: "wifiOff", text: "Offline · " + ui.plural(n, "entry", "entries") + " saved on phone" };
    if (conn === "syncing") return { cls: "syncing", icon: "refresh", text: "Syncing 1 of " + n + "…" };
    return { cls: "online", icon: "checkCircle", text: "All synced · 10:42" };
  }

  /* ---------- Shell ---------- */
  function renderAppbar() {
    var p = pillContent();
    // Two rows: the brand bar, then a full-width status strip. At 360px the full sentence
    // ("Offline · 2 entries saved on phone") doesn't fit beside the logo, and a cut-off
    // status message is worse than none, so it gets its own line.
    document.querySelector("[data-appbar]").innerHTML = String(html`
      <div class="appbar__row">
        <a class="appbar__brand" href="#/home" aria-label="SR&amp;C Field, home">${ui.raw(SRCA.MARK)}<span class="appbar__name">SR&amp;C Field</span></a>
        <span class="avatar appbar__me" aria-hidden="true">${ui.initials(me.name)}</span>
      </div>
      <a class="pill pill--${p.cls}" href="#/sync" aria-label="Connection: ${p.text}. Open sync settings.">${icon(p.icon, { size: 18 })}<span aria-hidden="true">${p.text}</span>${icon("chevronRight", { size: 18, cls: "pill__chev" })}</a>`);
  }

  var TABS = [
    { key: "home", label: "Home", icon: "home", href: "#/home" },
    { key: "new", label: "New entry", icon: "plus", href: "#/new", big: true },
    { key: "entries", label: "My entries", icon: "list", href: "#/entries" },
    { key: "sync", label: "Sync", icon: "refresh", href: "#/sync" },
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

  /* ---------- Routing ---------- */
  var ROUTES = [
    { path: "signin", screen: "signin", bare: true },
    { path: "home", screen: "home", tab: "home" },
    { path: "new", screen: "new", tab: "new" },
    { path: "new/:type", screen: "new-form", tab: "new" },
    { path: "saved", screen: "saved", tab: "new" },
    { path: "entries", screen: "entries", tab: "entries" },
    { path: "entries/:id", screen: "entry", tab: "entries" },
    { path: "entries/:id/conflict", screen: "conflict", tab: "entries" },
    { path: "sync", screen: "sync", tab: "sync" },
  ];
  var screens = {};
  function register(key, def) { screens[key] = def; }

  var first = true, lastPath = null;
  function render() {
    var loc = ui.parseHash();
    if (!loc.path) { location.replace("#/home"); return; }
    var m = ui.matchRoute(ROUTES, loc.path) || { route: { screen: "missing", tab: null }, params: {} };
    var screen = screens[m.route.screen] || soon(m.route);
    var samePath = loc.path === lastPath;
    var keepId = samePath && document.activeElement ? document.activeElement.id : null, keepY = window.scrollY;

    document.querySelector("[data-app]").classList.toggle("is-bare", !!m.route.bare);
    renderAppbar();
    renderTabbar(m.route.tab);

    var view = document.querySelector("[data-view]");
    var page = document.createElement("div"); // fresh container: old listeners go with it
    var ctx = { params: m.params, query: loc.query };
    page.innerHTML = String(screen.render(ctx));
    view.replaceChildren(page);
    document.title = (screen.title || "SR&C Field") + (screen.title ? " · SR&C Field" : "");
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

  function soon(route) {
    return {
      title: "Coming next",
      render: function () {
        return html`<h1 class="f-title">Coming Next</h1>
          <p class="f-sub">This screen is built in the next step, after you've checked the Home screen.</p>
          <a class="btn btn--outline f-btn soon-note" href="#/home">Back to Home</a>`;
      },
    };
  }

  /* ---------- Toasts (demo feedback) ---------- */
  function toast(message, iconName) {
    var region = document.querySelector("[data-toasts]");
    var el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = String(html`${icon(iconName || "checkCircle")}<span>${message}</span>`);
    region.appendChild(el);
    setTimeout(function () { el.remove(); }, 4200);
  }

  function setConn(next) {
    conn = next;
    sessionStorage.setItem("srca-field-conn", conn);
    render();
  }

  window.addEventListener("hashchange", render);

  SRCA.field = {
    register: register,
    me: me,
    conn: function () { return conn; },
    setConn: setConn,
    myEntries: myEntries,
    waiting: waiting,
    photosWaitingMB: photosWaitingMB,
    needsAction: needsAction,
    subject: subject,
    typeLabel: typeLabel,
    typeIcon: typeIcon,
    status: status,
    toast: toast,
    refresh: render,
  };

  document.addEventListener("DOMContentLoaded", render);
})();
