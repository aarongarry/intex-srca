/*
  Admin dashboard: the "meaningful metric" screen for logged-in staff (IS 403).

  It answers four questions at a glance, in priority order:
  1. Is anyone waiting on us? (new + overdue inquiries; overdue is the loudest card)
  2. Is field work waiting for review? (pending entries + sync conflicts)
  3. What have we achieved? (public results, from APPROVED field entries only, each with an "as of" date)
  4. What changed recently? (latest audit-log rows)

  Data: GET /api/admin/dashboard (routes/admin-dashboard.js), which reads the database
  views, so these numbers always match the CRM, the review queue and the public site.

  How loading works with the app's synchronous render(): the first render shows a
  loading card; mount() fetches the data, stores it in `cache`, then asks the app to
  re-render, and this time render() has data. The cache is reused for 30 seconds so
  moving between screens doesn't refetch on every click.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin;

  var cache = null;       // last successful /api/admin/dashboard response
  var loadError = null;   // message to show if the last fetch failed
  var fetchedAt = 0;      // when we last started a fetch (ms)
  var cachedFor = null;   // user id the cache belongs to (a new sign-in on this computer refetches)
  var CACHE_MS = 30 * 1000;

  // Audit actions → short verbs and icons for the activity feed.
  var ACTION = {
    login: { verb: "signed in", icon: "lock" },
    logout: { verb: "signed out", icon: "logout" },
    insert: { verb: "added", icon: "plus" },
    update: { verb: "edited", icon: "edit" },
    "delete": { verb: "deleted", icon: "xCircle" },
    publish: { verb: "published", icon: "upload" },
    approve: { verb: "approved", icon: "checkCircle" },
    reject: { verb: "rejected", icon: "xCircle" },
    "export": { verb: "exported", icon: "download" },
    withdraw: { verb: "withdrew", icon: "image" },
  };

  // Turn an audit row's table + record into words ("a field entry", "page home v1"…).
  var TABLE_WORDS = {
    field_entries: "a field entry", content_revisions: "page", accounts: "CRM record",
    inquiries: "an inquiry", media: "a photo", consents: "a consent record", users: "",
  };
  function auditItem(a) {
    if (a.action === "login" || a.action === "logout") return "";
    var word = TABLE_WORDS[a.table];
    if (word === undefined) return a.table.replace(/_/g, " ") + " " + a.record;
    // Field entries are identified by a long UUID: the words alone are clearer.
    return a.table === "field_entries" || a.table === "inquiries" ? word : word + " " + a.record;
  }

  // Greeting by the viewer's local time (they may be in Utah or Honiara).
  function greeting() {
    var h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }

  function consentLine(consent) {
    var map = {
      none: ["info", "No people named", ""],
      recorded: ["checkCircle", "Consent recorded", ""],
      guardian: ["checkCircle", "Consent incl. guardian", ""],
      missing: ["warning", "Missing consent", "queue__consent--danger"],
    };
    var m = map[consent] || map.none;
    return html`<span class="queue__consent ${m[2]}">${icon(m[0], { size: 15 })}${m[1]}</span>`;
  }

  function loadingView() {
    return html`
      <div class="page-head"><div><h1 class="page-title">Dashboard</h1>
        <p class="page-sub">${loadError ? "Couldn't load the latest numbers." : "Loading the latest numbers…"}</p></div></div>
      ${loadError
        ? html`<div class="notice notice--danger" role="alert">${icon("warning")}<span>${loadError} <button type="button" class="btn btn--compact btn--outline" data-retry>Try Again</button></span></div>`
        : html`<div class="card" aria-busy="true"><p class="muted">Loading…</p></div>`}`;
  }

  A.register("dashboard", {
    title: "Dashboard",
    render: function () {
      var me = A.me();
      if (!cache || !me || cachedFor !== me.id) return loadingView();

      var d = cache, k = d.kpis;
      var toReview = k.entriesPending + k.conflicts;

      return html`
        <div class="page-head">
          <div>
            <h1 class="page-title">${greeting()}, ${me ? me.firstName : ""}</h1>
            <p class="page-sub">${ui.longDay(d.today)} · Live data</p>
          </div>
          <div class="page-actions">
            ${A.gatedButton("export", { label: "Export CSV", icon: "download", cls: "btn--compact btn--outline", attrs: "data-export", tipEnd: true })}
          </div>
        </div>

        ${loadError ? html`<div class="notice notice--warning" role="status">${icon("warning")}<span>Showing numbers from a moment ago: ${loadError}</span></div>` : ""}

        <!-- KPI cards: the four numbers staff check first -->
        <section class="kpis" aria-label="Key numbers">
          <article class="card kpi">
            <h2 class="kpi__label">${icon("mail", { size: 18 })}New Inquiries This Week</h2>
            <p class="kpi__value">${ui.number(k.newThisWeek)}</p>
            <p class="kpi__sub">${ui.shortDate(d.weekStart)} – ${ui.shortDate(d.today)}</p>
            <a class="card__link kpi__link" href="#/crm?view=new">See New Inquiries</a>
          </article>

          <article class="card kpi ${k.overdue ? "kpi--warning" : ""}">
            <h2 class="kpi__label">${icon("warning", { size: 18 })}Overdue Inquiries</h2>
            <p class="kpi__value">${ui.number(k.overdue)}</p>
            <p class="kpi__flag">${icon("clock", { size: 16 })}No staff reply after 5 business days</p>
            <a class="card__link kpi__link" href="#/crm?view=overdue">Reply to Overdue</a>
          </article>

          <article class="card kpi">
            <h2 class="kpi__label">${icon("clipboard", { size: 18 })}Field Entries to Review</h2>
            <p class="kpi__value">${ui.number(toReview)}</p>
            <p class="kpi__sub">${k.entriesPending} pending · ${ui.plural(k.conflicts, "sync conflict")}</p>
            <a class="card__link kpi__link" href="#/field-review">Open Review Queue</a>
          </article>

          <article class="card kpi">
            <h2 class="kpi__label">${icon("users", { size: 18 })}Partners &amp; Donors</h2>
            <p class="kpi__value">${ui.number(k.partnersDonors)}</p>
            <p class="kpi__sub">CRM records with status Partner/Donor · ${ui.plural(k.openInquiries, "inquiry", "inquiries")} awaiting a reply</p>
            <a class="card__link kpi__link" href="#/crm">Open CRM</a>
          </article>
        </section>

        <div class="dash-grid">
          <!-- Overdue inquiries: who has been waiting longest -->
          <section class="card" aria-labelledby="overdue-title">
            <div class="card__head">
              <div><h2 class="card__title" id="overdue-title">Waiting for a Reply</h2><p class="small muted">No staff reply after 5 business days · longest wait first</p></div>
              <a class="card__link" href="#/crm?view=overdue">All Overdue</a>
            </div>
            ${d.overdue.length ? html`
            <div class="table-wrap">
              <table class="table">
                <caption class="visually-hidden">Inquiries with no staff reply after 5 business days, longest wait first</caption>
                <thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Owner</th><th scope="col" class="num">Waiting<span class="visually-hidden"> (business days)</span></th></tr></thead>
                <tbody>
                  ${d.overdue.map(function (r) {
                    return html`<tr>
                      <td><a class="nowrap" href="#/crm/${r.accountId}">${r.name}</a><div class="small muted">${r.org || "Individual"}</div></td>
                      <td>${r.type}</td>
                      <td>${r.ownerName ? html`<span class="who"><span class="avatar" aria-hidden="true">${ui.initials(r.ownerName)}</span>${r.ownerName}</span>` : html`<span class="muted">Unassigned</span>`}</td>
                      <td class="num"><span class="badge badge--warning">${icon("clock", { size: 15 })}${r.waitingDays} days</span></td>
                    </tr>`;
                  })}
                </tbody>
              </table>
            </div>` : html`<p class="empty">${icon("checkCircle", { size: 18 })} Nobody is waiting. Every inquiry has had a reply within 5 business days.</p>`}
          </section>

          <!-- Review queue preview: oldest pending entries first -->
          <section class="card" aria-labelledby="queue-title">
            <div class="card__head">
              <h2 class="card__title" id="queue-title">Review Queue</h2>
              <a class="card__link" href="#/field-review">See All ${toReview}</a>
            </div>
            ${d.reviewQueue.length ? html`
            <ul class="queue" role="list">
              ${d.reviewQueue.map(function (e) {
                var tile = e.photoCount
                  ? ui.photoTile({ kind: "photo", alt: ui.plural(e.photoCount, "photo") + " attached" })
                  : ui.photoTile({ kind: "none", alt: "No photos attached" });
                return html`<li class="queue__item">
                  <span class="queue__thumbs">${tile}${e.photoCount > 1 ? html`<span class="queue__more">+${e.photoCount - 1}<span class="visually-hidden"> more photos</span></span>` : ""}</span>
                  <span>
                    <span class="queue__title">${e.project}</span><br>
                    <span class="queue__meta">${e.entryType} · ${e.community}</span><br>
                    <span class="queue__meta">${e.recordedBy}, ${ui.shortDate(e.entryDate)}</span><br>
                    ${consentLine(e.consent)}
                  </span>
                  <a class="btn btn--compact btn--outline" href="#/field-review/${e.entryId}" aria-label="Review ${e.project}, ${e.entryType}">Review</a>
                </li>`;
              })}
            </ul>` : html`<p class="empty">${icon("checkCircle", { size: 18 })} No field entries are waiting for review.</p>`}
          </section>
        </div>

        <div class="dash-grid">
          <!-- Public results: exactly what the public site shows, calculated from approved entries -->
          <section class="card" aria-labelledby="results-title">
            <div class="card__head">
              <h2 class="card__title" id="results-title">Public Results</h2>
              <span class="badge badge--moss">${icon("checkCircle", { size: 15 })}Approved entries only</span>
            </div>
            ${d.impact.length ? html`
            <div class="table-wrap">
              <table class="table">
                <caption class="visually-hidden">Results shown on the public site, with the date each figure is current to</caption>
                <thead><tr><th scope="col">Result</th><th scope="col" class="num">Total</th><th scope="col">As of</th></tr></thead>
                <tbody>
                  ${d.impact.map(function (m) {
                    var value = m.unit === "SBD" ? ui.sbd(m.total) : ui.number(m.total) + " " + m.unit;
                    return html`<tr><td>${m.name}</td><td class="num">${value}</td><td>${ui.date(m.asOf)}</td></tr>`;
                  })}
                </tbody>
              </table>
            </div>` : html`<p class="empty">No approved results yet. Approve field entries to publish results.</p>`}
          </section>

          <!-- Recent activity, straight from the audit log -->
          <section class="card" aria-labelledby="activity-title">
            <div class="card__head">
              <h2 class="card__title" id="activity-title">Recent Activity</h2>
              <a class="card__link" href="#/audit">Audit Log</a>
            </div>
            <ul class="feed" role="list">
              ${d.activity.map(function (a) {
                var act = ACTION[a.action] || { verb: a.action, icon: "dot" };
                return html`<li>
                  <span class="feed__icon" aria-hidden="true">${icon(act.icon, { size: 17 })}</span>
                  <span><span class="feed__text"><b>${a.who}</b> ${act.verb} ${auditItem(a)}</span><br>
                  <span class="feed__time">${ui.when(a.at, d.today)}</span></span>
                </li>`;
              })}
            </ul>
          </section>
        </div>`;
    },

    mount: function (view) {
      // Fetch fresh numbers if they're older than 30 seconds or belong to someone who signed out.
      var me = A.me();
      if (me && (Date.now() - fetchedAt > CACHE_MS || cachedFor !== me.id)) {
        fetchedAt = Date.now();
        cachedFor = me.id;
        SRCA.api.get("/api/admin/dashboard")
          .then(function (data) { cache = data; loadError = null; })
          .catch(function (err) { if (err.status !== 401) loadError = err.message; })
          .then(function () {
            // Only redraw if the user is still on the dashboard.
            if (SRCA.ui.parseHash().path === "dashboard") A.refresh();
          });
      }

      var retry = view.querySelector("[data-retry]");
      if (retry) retry.addEventListener("click", function () { fetchedAt = 0; loadError = null; A.refresh(); });

      // CSV export arrives with the CRM screen (Admins only, logged in the audit log).
      var btn = view.querySelector("[data-export]");
      if (btn) btn.addEventListener("click", function () {
        A.toast("CSV export is coming with the CRM screen.", "info");
      });
    },
  });
})();
