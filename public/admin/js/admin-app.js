/*
  SR&C admin site: app shell.

  What this file does
  1. Builds the sidebar and top bar once (screens never rebuild them).
  2. Routes: reads the URL hash (#/crm/CR-1007) and renders the matching screen into <main>.
     Screens live in js/screens/*.js and register themselves with SRCA.admin.register().
  3. Sign-in: on load it asks the server who is signed in (/api/auth/me). Nobody → the
     sign-in screen. The role (Admin / Editor / Viewer) comes from the server, so what a
     person sees matches what the API will actually let them do.
  4. Shared helpers every screen needs: permission checks, gated buttons with the
     "why is this disabled" tooltip, look-ups (user by id…), the overdue rule, toasts.

  Why one page with hash routes: the prototype must open straight from disk (file://)
  and keep the role choice while you click around, with working back/forward buttons.
*/
(function () {
  "use strict";

  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var M = window.SRCA_MOCK;

  /* ---------- Roles ----------
     What each role can do in the UI. The real check is on the server (middleware/auth.js):
     hiding a button here is a convenience, not security. */
  var ROLES = {
    admin: { label: "Admin", can: { edit: true, publish: true, approve: true, export: true, users: true } },
    editor: { label: "Editor", can: { edit: true, publish: true, approve: true } },
    viewer: { label: "Viewer", can: {} },
    field: { label: "Field Staff", can: {} },
  };
  /* ---------- Signed-in user and live shell data ----------
     me     = the signed-in staff member from /api/auth/me (null = signed out).
     shell  = small live payload for the sidebar badges and the bell (/api/admin/shell).
     Screens not yet connected to the database still read SRCA_MOCK; these two are real. */
  var me = null;
  var role = "viewer";
  var sessionChecked = false; // don't draw anything until we know whether someone is signed in
  var shell = { today: null, overdue: [], awaitingReview: 0 };

  function setUser(user) {
    me = user;
    role = user && ROLES[user.role] ? user.role : "viewer";
  }

  // Refresh the badge counts. Field Staff don't use the admin site, so they skip it.
  function loadShell() {
    if (!me || me.role === "field") return Promise.resolve();
    return SRCA.api.get("/api/admin/shell").then(function (data) { shell = data; }, function () {});
  }

  function signOut() {
    return SRCA.api.post("/api/auth/logout").catch(function () {}).then(function () {
      setUser(null);
      location.hash = "#/login";
      render();
    });
  }

  function can(perm) { return !!ROLES[role].can[perm]; }

  // Plain-language reason shown in the tooltip on a blocked control.
  function reasonFor(perm) {
    if (role === "viewer") return "Viewer role: you can look at everything but can't change, publish or export it.";
    if (perm === "export") return "Only Admins can export data.";
    if (perm === "users") return "Only Admins can manage users and roles.";
    return "Your role can't do this.";
  }

  /* ---------- Look-ups and business rules shared by screens ---------- */
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  var data = {
    user: function (id) { return byId(M.users, id); },
    staff: function (id) { return byId(M.fieldStaff, id); },
    person: function (id) { return byId(M.users, id) || byId(M.fieldStaff, id); },
    project: function (id) { return byId(M.projects, id); },
    business: function (id) { return byId(M.businesses, id); },
    crm: function (id) { return byId(M.crm, id); },
    entry: function (id) { return byId(M.fieldEntries, id); },
    place: function (key) { var p = M.places[key]; return p ? p.town + ", " + p.province : ""; },
    pillar: function (key) { for (var i = 0; i < M.pillars.length; i++) if (M.pillars[i].key === key) return M.pillars[i].label; return "—"; },
    // What the entry is about: a project or a business.
    subject: function (entry) { var s = entry.projectId ? byId(M.projects, entry.projectId) : byId(M.businesses, entry.businessId); return s ? s.name : "—"; },
    entryType: function (t) { return { "project-visit": "Project visit", "people-served": "People served", "business-metrics": "Business metrics", story: "Story" }[t] || t; },

    // Brief rule: overdue = no reply after 5 business days (spam and closed records don't count).
    waitingDays: function (r) { return ui.businessDaysBetween(r.received, M.meta.today); },
    isOverdue: function (r) {
      return !r.spam && !r.lastResponse && r.status !== "closed" && ui.businessDaysBetween(r.received, M.meta.today) > 5;
    },
    overdue: function () {
      return M.crm.filter(data.isOverdue).sort(function (a, b) { return a.received < b.received ? -1 : 1; });
    },
    // Field entries that need a reviewer: pending ones plus sync conflicts.
    awaitingReview: function () { return M.fieldEntries.filter(function (e) { return e.status === "pending" || e.status === "conflict"; }); },
  };

  /* ---------- Gated controls ----------
     Allowed → a normal button. Not allowed → the same button marked aria-disabled (still
     focusable, so keyboard users can reach it) with a tooltip that says why. A real
     `disabled` button can't take focus, so its explanation would be invisible to keyboard users. */
  var tipCount = 0;
  function gatedButton(perm, opts) {
    var inner = html`${opts.icon ? icon(opts.icon, { size: 18 }) : ""}<span>${opts.label}</span>`;
    var cls = "btn " + (opts.cls || "btn--compact");
    if (can(perm)) {
      return html`<button type="button" class="${cls}" ${ui.raw(opts.attrs || "")}>${inner}</button>`;
    }
    var id = "tip-" + (++tipCount);
    return html`<span class="tip-wrap"><button type="button" class="${cls}" aria-disabled="true" aria-describedby="${id}">${inner}</button><span class="tip ${opts.tipEnd ? "tip--end" : ""}" role="tooltip" id="${id}">${reasonFor(perm)}</span></span>`;
  }

  // Blocked controls do nothing when clicked. Captured early so screen handlers never see the click.
  document.addEventListener("click", function (e) {
    if (e.target.closest('[aria-disabled="true"]')) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  /* ---------- Toasts (demo feedback, e.g. "nothing was downloaded") ---------- */
  function toast(message, iconName) {
    var region = document.querySelector("[data-toasts]");
    var el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = String(html`${icon(iconName || "checkCircle")}<span>${message}</span>`);
    region.appendChild(el);
    setTimeout(function () { el.remove(); }, 4200);
  }

  // Fake "working…" state for buttons in the prototype: shows the loading look, then a toast.
  function fakeBusy(button, message) {
    if (button.getAttribute("aria-busy") === "true") return;
    button.setAttribute("aria-busy", "true");
    setTimeout(function () { button.removeAttribute("aria-busy"); toast(message); }, 1200);
  }

  /* ---------- Navigation ---------- */
  var NAV = [
    { key: "dashboard", label: "Dashboard", icon: "grid" },
    { key: "crm", label: "Website Inquiries", icon: "users", count: function () { return { n: shell.overdue.length, warn: true, label: "overdue" }; } },
    { key: "field-review", label: "Field Review", icon: "clipboard", count: function () { return { n: shell.awaitingReview, label: "awaiting review" }; } },
    { key: "content", label: "Content", icon: "file" },
    { key: "stories", demo: true, label: "Stories & Photos", icon: "image" },
    { key: "projects", label: "Projects & Businesses", icon: "briefcase" },
    { key: "university", demo: true, label: "University Board", icon: "cap" },
    { key: "donor-updates", demo: true, label: "Donor Updates", icon: "mail" },
    { key: "users", label: "Users & Roles", icon: "shield", adminOnly: true },
    { key: "audit", label: "Audit Log", icon: "list" },
    { key: "system", demo: true, label: "System", icon: "server" },
  ];

  // Every route in the app. Screens not built yet fall back to a "next in the build" card.
  var ROUTES = [
    { path: "login", screen: "login", auth: true },
    { path: "login/mfa", screen: "login", auth: true },
    { path: "dashboard", screen: "dashboard", nav: "dashboard" },
    { path: "crm", screen: "crm", nav: "crm" },
    { path: "crm/board", screen: "crm-board", nav: "crm" },
    { path: "crm/:id", screen: "crm-detail", nav: "crm" },
    { path: "field-review", screen: "field-review", nav: "field-review" },
    { path: "field-review/:id", screen: "field-review", nav: "field-review" },
    { path: "field-review/:id/conflict", screen: "field-conflict", nav: "field-review" },
    { path: "content", screen: "content", nav: "content" },
    { path: "content/:page", screen: "content-editor", nav: "content" },
    { path: "stories", screen: "stories", nav: "stories" },
    { path: "stories/:id", screen: "stories", nav: "stories" },
    { path: "projects", screen: "projects", nav: "projects" },
    { path: "projects/business/:id", screen: "business", nav: "projects" },
    { path: "university", screen: "university", nav: "university" },
    { path: "university/teams", screen: "university-teams", nav: "university" },
    { path: "university/:problem", screen: "university-problem", nav: "university" },
    { path: "university/:problem/score/:app", screen: "university-score", nav: "university" },
    { path: "donor-updates", screen: "donor-updates", nav: "donor-updates" },
    { path: "users", screen: "users", nav: "users" },
    { path: "audit", screen: "audit", nav: "audit" },
    { path: "system", screen: "system", nav: "system" },
  ];

  var screens = {};
  function register(key, def) { screens[key] = def; }

  /* ---------- Shell: sidebar ---------- */
  function renderSidebar(activeNav) {
    var items = NAV.filter(function (n) { return !n.adminOnly || can("users"); }); // Users & roles: Admins only
    function navItem(n) {
      var c = n.count ? n.count() : null;
      return html`<li><a href="#/${n.key}" ${n.key === activeNav ? ui.raw('aria-current="page"') : ""}>
        ${icon(n.icon)}<span>${n.label}</span>
        ${c && c.n ? html`<span class="nav-count ${c.warn ? "nav-count--warning" : ""}"><span aria-hidden="true">${c.n}</span><span class="visually-hidden">(${c.n} ${c.label})</span></span>` : ""}
      </a></li>`;
    }
    var el = document.querySelector("[data-sidebar]");
    el.innerHTML = String(html`
      <a class="sidebar__brand" href="#/dashboard" aria-label="SR&amp;C admin, dashboard">
        ${ui.raw(SRCA.MARK)}<span class="sidebar__name">SR&amp;C</span><span class="sidebar__tag">Admin</span>
      </a>
      <nav class="side-nav" aria-label="Admin">
        <ul role="list">
          ${items.filter(n => !n.demo).map(navItem)}
          <li><details class="side-nav__previews" ${items.some(n => n.demo && n.key === activeNav) ? ui.raw("open") : ""}>
            <summary>Demo previews</summary>
            <ul role="list">${items.filter(n => n.demo).map(navItem)}</ul>
          </details></li>
        </ul>
      </nav>
      <div class="sidebar__foot">
        <a href="../index.html">${icon("external", { size: 18 })}<span>View Public Site</span></a>
        <a href="../field/index.html">${icon("phone", { size: 18 })}<span>Open Field App</span></a>
        <a href="#/login" data-signout>${icon("logout", { size: 18 })}<span>Sign Out</span></a>
      </div>`);
  }

  /* ---------- Shell: top bar ---------- */
  function renderTopbar(path) {
    var overdue = shell.overdue; // live from /api/admin/shell
    var el = document.querySelector("[data-topbar]");
    el.innerHTML = String(html`
      <button type="button" class="btn btn--ghost btn--icon topbar__menu" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false" data-menu>${icon("menu")}</button>

      ${path !== "crm" ? html`<form class="topbar__search" role="search" data-search>
        <label class="visually-hidden" for="admin-search">Search website inquiries</label>
        ${icon("search", { size: 18 })}
        <input class="input" id="admin-search" type="search" name="q" placeholder="Search inquiries…" maxlength="255" autocomplete="off">
      </form>` : ""}

      <div class="topbar__spacer"></div>

      <div class="bell">
        <button type="button" class="btn btn--ghost btn--icon bell__btn" aria-expanded="false" aria-controls="bell-panel" data-bell
          aria-label="Notifications: ${overdue.length} overdue ${overdue.length === 1 ? "inquiry" : "inquiries"}">
          ${icon("bell")}${overdue.length ? html`<span class="bell__count" aria-hidden="true">${overdue.length}</span>` : ""}
        </button>
        <div class="popover" id="bell-panel" hidden data-bell-panel>
          <p class="popover__title">${icon("warning", { size: 18 })} Overdue: no reply after 5 business days</p>
          <ul role="list">
            ${overdue.map(function (r) {
              return html`<li><a href="#/crm/${r.accountId}"><span><b>${r.name}</b><br><span class="small muted">${r.type} · ${r.org || "Individual"}</span></span>
                <span class="badge badge--warning">${icon("clock", { size: 15 })}${r.waitingDays} days</span></a></li>`;
            })}
          </ul>
        </div>
      </div>

      <div class="me">
        <span class="avatar" aria-hidden="true">${ui.initials(me.name)}</span>
        <span class="me__text">
          <span class="me__name">${me.name}</span>
          <span class="badge ${role === "viewer" ? "" : "badge--success"}">${icon(role === "viewer" ? "eye" : "shield", { size: 15 })}${ROLES[role].label}</span>
        </span>
        <span class="visually-hidden">Signed in as ${me.name}, role ${ROLES[role].label}</span>
      </div>`);
  }

  /* ---------- Rendering a route ---------- */
  var firstRender = true;
  var lastPath = null;
  function render() {
    var loc = ui.parseHash();
    // A filter or tab change re-renders the same screen. Then focus and scroll should stay put
    // (so a keyboard user changing a dropdown isn't thrown back to the heading).
    var samePath = loc.path === lastPath;
    var keepFocusId = samePath && document.activeElement ? document.activeElement.id : null;
    var keepScroll = window.scrollY;
    if (!loc.path) { location.replace("#/dashboard"); return; }
    var match = ui.matchRoute(ROUTES, loc.path);

    // Sign-in gate. boot() calls render() again once the session check has finished.
    if (!sessionChecked) return;
    var isAuthRoute = !!(match && match.route.auth);
    if (!me && !isAuthRoute) { location.replace("#/login"); return; }
    if (me && isAuthRoute) { location.replace("#/dashboard"); return; }

    var app = document.querySelector("[data-admin-app]");
    var view = document.querySelector("[data-view]");
    closeNav();
    // A link inside a dialog (e.g. "Open in Field Review") changes the route: close the dialog
    // without running its own close action, which would otherwise send the user back.
    document.querySelectorAll("dialog[open]").forEach(function (d) { d.dataset.navigating = "1"; d.close(); });

    if (!match) { match = { route: { screen: "not-found", nav: null }, params: {} }; }
    var route = match.route;
    var screen = screens[route.screen] || screens["not-found"];
    if (!screens[route.screen] && route.screen !== "not-found") screen = soonScreen(route);

    // Users & roles is Admin-only: other roles see an explanation, not the screen.
    if (route.nav === "users" && !can("users")) screen = blockedScreen();
    // Field Staff record entries in the field app; the admin site isn't for them.
    if (me && me.role === "field" && !route.auth) screen = fieldOnlyScreen();

    var ctx = { params: match.params, query: loc.query, role: role, can: can };
    app.classList.toggle("is-auth", !!route.auth);
    if (!route.auth) { renderSidebar(route.nav); renderTopbar(loc.path); }

    var roleNotice = role === "viewer" && !route.auth
      ? html`<div class="notice notice--info role-notice">${icon("eye")}<span><b>Viewer access.</b> You can see everything, but editing, publishing and exporting are switched off.</span></div>`
      : "";
    // Each render gets a brand-new container, so listeners a screen adds in mount() are
    // thrown away with it (no handlers piling up on <main> as you move between screens).
    var page = document.createElement("div");
    page.className = "screen";
    page.innerHTML = String(html`${roleNotice}${screen.render(ctx)}`);
    view.replaceChildren(page);
    document.title = (screen.title ? (typeof screen.title === "function" ? screen.title(ctx) : screen.title) + " · " : "") + "SR&C Admin";
    var focusBefore = document.activeElement;
    if (screen.mount) screen.mount(page, ctx);
    // A screen may put focus somewhere on purpose (e.g. the MFA code field); respect that.
    var screenSetFocus = document.activeElement !== focusBefore && view.contains(document.activeElement);

    // After a route change, move focus to the new heading so screen readers announce the screen.
    // (Not on first load: the skip link should stay the first thing a keyboard user reaches.)
    if (samePath) {
      var again = keepFocusId && document.getElementById(keepFocusId);
      if (again) {
        again.focus({ preventScroll: true });
        // Put the caret back at the end of a search box the user was typing in.
        if (again.setSelectionRange && /^(text|search)$/.test(again.type)) again.setSelectionRange(again.value.length, again.value.length);
      }
      window.scrollTo(0, keepScroll);
    } else if (!firstRender && !screenSetFocus) {
      var h = view.querySelector("h1");
      if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
      window.scrollTo(0, 0);
    }
    firstRender = false;
    lastPath = loc.path;
  }

  // Update the query part of the URL (filters, tabs) without adding a history entry per click.
  function setQuery(changes) {
    var loc = ui.parseHash();
    Object.keys(changes).forEach(function (k) {
      if (changes[k] == null || changes[k] === "") loc.query.delete(k); else loc.query.set(k, changes[k]);
    });
    var q = loc.query.toString();
    location.replace("#/" + loc.path + (q ? "?" + q : ""));
  }

  // Build a link to the current screen with some query values changed (for tabs and chips).
  function hrefWith(changes) {
    var loc = ui.parseHash();
    var params = new URLSearchParams(loc.query.toString());
    Object.keys(changes).forEach(function (k) {
      if (changes[k] == null || changes[k] === "") params.delete(k); else params.set(k, changes[k]);
    });
    var q = params.toString();
    return "#/" + loc.path + (q ? "?" + q : "");
  }

  /* ---------- Dialogs (modals and side drawers) ----------
     Built on the native <dialog> element: showModal() traps focus, makes the page behind
     inert, and closes on Esc, with no extra code. Focus returns to whatever opened it. */
  function openDialog(opts) {
    var dlg = document.createElement("dialog");
    dlg.className = "dlg " + (opts.drawer ? "dlg--drawer" : "dlg--modal") + " " + (opts.cls || "");
    dlg.setAttribute("aria-labelledby", "dlg-title");
    dlg.innerHTML = String(html`
      <div class="dlg__head">
        <h2 class="dlg__title" id="dlg-title">${opts.title}</h2>
        <button type="button" class="btn btn--ghost btn--icon" data-dlg-close aria-label="Close">${icon("close")}</button>
      </div>
      <div class="dlg__body">${opts.body}</div>
      ${opts.foot ? html`<div class="dlg__foot">${opts.foot}</div>` : ""}`);
    var opener = document.activeElement;
    document.body.appendChild(dlg);
    dlg.addEventListener("click", function (e) {
      if (e.target.closest("[data-dlg-close]")) dlg.close();
      else if (e.target === dlg) dlg.close(); // click on the dim backdrop
    });
    dlg.addEventListener("close", function () {
      dlg.remove();
      if (dlg.dataset.navigating) return; // closed because the user followed a link: don't redirect
      if (opts.onClose) opts.onClose();
      else if (opener && document.contains(opener)) opener.focus();
    });
    dlg.showModal();
    if (opts.mount) opts.mount(dlg);
    return dlg;
  }

  /* ---------- Badges shared by several screens (icon + words, never colour alone) ---------- */
  var badges = {
    crmStatus: function (r) {
      var map = {
        "new": ["New", "dot", "badge--outline"],
        "contacted": ["Contacted", "mail", "badge--moss"],
        "in-conversation": ["In conversation", "users", ""],
        "partner-donor": [r.kind === "donor" ? "Donor" : "Partner", "checkCircle", "badge--solid"],
        "closed": ["Closed", "lock", "badge--outline"],
      };
      var m = map[r.status];
      return html`<span class="badge ${m[2]}">${icon(m[1], { size: 15 })}${m[0]}</span>`;
    },
    pillar: function (key) {
      if (!key) return "";
      return html`<span class="badge badge--moss pillar-badge">${data.pillar(key)}</span>`;
    },
    entryStatus: function (e) {
      var map = {
        pending: ["Pending review", "clock", "badge--warning"],
        approved: ["Approved", "checkCircle", "badge--success"],
        rejected: ["Rejected", "xCircle", "badge--danger"],
        conflict: ["Two versions", "conflict", "badge--danger"],
      };
      var m = map[e.status] || ["Not synced", "phone", ""];
      return html`<span class="badge ${m[2]}">${icon(m[1], { size: 15 })}${m[0]}</span>`;
    },
    // Consent for a field entry, from its consent list.
    entryConsent: function (e) {
      if (!e.consent.length) return html`<span class="badge badge--outline">${icon("info", { size: 15 })}No people named</span>`;
      var missing = e.consent.some(function (c) { return !c.given || (c.child && !c.guardianConsent); });
      if (missing) return html`<span class="badge badge--danger">${icon("warning", { size: 15 })}Missing consent</span>`;
      if (e.consent.some(function (c) { return c.child; })) return html`<span class="badge badge--success">${icon("shield", { size: 15 })}Guardian consent</span>`;
      return html`<span class="badge badge--success">${icon("checkCircle", { size: 15 })}Consent recorded</span>`;
    },
    // Consent state for a story/photo in the consent library.
    storyConsent: function (st) {
      var map = {
        recorded: ["Consent recorded", "checkCircle", "badge--success"],
        guardian: ["Guardian consent (child)", "shield", "badge--success"],
        missing: ["Missing consent · can't publish", "warning", "badge--danger"],
        withdrawn: ["Withdrawn", "xCircle", "badge--outline"],
        none: ["No people shown", "info", "badge--outline"],
      };
      var m = map[st.consent];
      return html`<span class="badge ${m[2]}">${icon(m[1], { size: 15 })}${m[0]}</span>`;
    },
  };

  function backLink(href, label) {
    return html`<a class="back-link" href="${href}">${icon("chevronLeft", { size: 18 })}${label}</a>`;
  }

  // Placeholder for screens later in the build order.
  function soonScreen(route) {
    var nav = NAV.filter(function (n) { return n.key === route.nav; })[0];
    var name = nav ? nav.label : "This screen";
    return {
      title: name,
      render: function () {
        return html`<div class="page-head"><div><h1 class="page-title">${name}</h1><p class="page-sub">Coming in the next step of the build.</p></div></div>
          <div class="card soon-card"><p>This screen is built after you've checked the dashboard style. Use the sidebar to get back to the <a href="#/dashboard">dashboard</a>.</p></div>`;
      },
    };
  }

  function blockedScreen() {
    return {
      title: "Users & Roles",
      render: function () {
        return html`<div class="page-head"><div><h1 class="page-title">Users & Roles</h1></div></div>
          <div class="notice notice--warning">${icon("lock")}<span>Only Admins can manage users and roles. Ask an Admin if you need a change.</span></div>`;
      },
    };
  }

  function fieldOnlyScreen() {
    return {
      title: "Field App",
      render: function () {
        return html`<div class="page-head"><div><h1 class="page-title">Use the Field App</h1></div></div>
          <div class="notice notice--info">${icon("phone")}<span>Your account is for recording field entries. <a href="../field/index.html">Open the field app</a>, or <a href="#/login" data-signout>sign out</a>.</span></div>`;
      },
    };
  }

  register("not-found", {
    title: "Not found",
    render: function () {
      return html`<div class="page-head"><div><h1 class="page-title">We Couldn't Find That Screen</h1><p class="page-sub">Check the address, or go back to the <a href="#/dashboard">dashboard</a>.</p></div></div>`;
    },
  });

  /* ---------- Shell interactions (event delegation: the shell re-renders, listeners stay) ---------- */
  function closeNav() {
    var app = document.querySelector("[data-admin-app]");
    if (!app) return;
    app.classList.remove("nav-open");
    var btn = document.querySelector("[data-menu]");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function setBell(open) {
    var btn = document.querySelector("[data-bell]");
    var panel = document.querySelector("[data-bell-panel]");
    if (!btn || !panel) return;
    btn.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t.closest("[data-menu]")) {
      var app = document.querySelector("[data-admin-app]");
      var open = !app.classList.contains("nav-open");
      app.classList.toggle("nav-open", open);
      t.closest("[data-menu]").setAttribute("aria-expanded", String(open));
      if (open) { var first = document.querySelector(".side-nav a"); if (first) first.focus(); }
      return;
    }
    if (t.closest("[data-scrim]")) { closeNav(); return; }
    if (t.closest("[data-bell]")) {
      var panel = document.querySelector("[data-bell-panel]");
      setBell(panel.hidden);
      return;
    }
    if (!t.closest("[data-bell-panel]")) setBell(false);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var panel = document.querySelector("[data-bell-panel]");
    if (panel && !panel.hidden) { setBell(false); document.querySelector("[data-bell]").focus(); return; }
    var app = document.querySelector("[data-admin-app]");
    if (app && app.classList.contains("nav-open")) { closeNav(); document.querySelector("[data-menu]").focus(); }
  });

  // Sign Out (sidebar link, or the link on the field-staff notice).
  document.addEventListener("click", function (e) {
    if (!e.target.closest("[data-signout]")) return;
    e.preventDefault();
    signOut();
  });

  // Any API call that comes back 401 (session expired, account deactivated) lands here.
  document.addEventListener("srca:signed-out", function () {
    if (!me) return;
    setUser(null);
    toast("Your session ended. Please sign in again.", "lock");
    location.hash = "#/login";
    render();
  });

  // Open the live inquiry inbox with the submitted search.
  document.addEventListener("submit", function (e) {
    if (!e.target.matches("[data-search]")) return;
    e.preventDefault();
    var q = e.target.q.value.trim();
    location.hash = "#/crm" + (q ? "?inquiry=" + encodeURIComponent(q) : "");
  });

  window.addEventListener("hashchange", render);

  /* ---------- Public API for screens ---------- */
  SRCA.admin = {
    register: register,
    can: can,
    role: function () { return role; },
    data: data,
    gatedButton: gatedButton,
    reasonFor: reasonFor,
    toast: toast,
    fakeBusy: fakeBusy,
    setQuery: setQuery,
    hrefWith: hrefWith,
    openDialog: openDialog,
    badges: badges,
    backLink: backLink,
    roles: ROLES,
    // Re-draw the current screen in place (keeps focus by id and scroll), e.g. after data loads.
    refresh: render,
    me: function () { return me; },
    shell: function () { return shell; },
    reloadShell: function () { return loadShell().then(render); },
    // Called by the sign-in screen once the server accepts the password (and MFA code).
    signedIn: function (user) {
      setUser(user);
      return loadShell().then(function () {
        if (location.hash === "#/dashboard") render(); else location.hash = "#/dashboard";
      });
    },
  };

  /* ---------- Start-up ----------
     Ask the server who's signed in, fetch the badge counts, then draw the first screen.
     Screens register as their scripts load (all deferred), so wait for the document first. */
  function boot() {
    SRCA.api.get("/api/auth/me")
      .then(function (data) { setUser(data.user); return loadShell(); }, function () { setUser(null); })
      .then(function () { sessionChecked = true; render(); });
  }
  document.addEventListener("DOMContentLoaded", boot);
})();
