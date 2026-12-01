/*
  Admin dashboard: the "meaningful metric" screen for logged-in staff.

  It answers four questions at a glance, in priority order:
  1. Is anyone waiting on us? (new + overdue inquiries; overdue is the loudest card)
  2. Is field work waiting for review? (pending entries + conflicts)
  3. What have we achieved? (people served, from APPROVED entries only, with an "as of" date)
  4. What changed recently? (latest audit-log rows)

  All numbers are computed from the mock data (SRCA_MOCK), not typed in, so they stay
  consistent with the CRM, field review and audit log screens.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, D = A.data, M = window.SRCA_MOCK;

  // Monday of the demo week: "this week" = Mon 23 – Fri 27 Nov 2026.
  function weekStart(todayIso) {
    var d = new Date(todayIso + "T00:00:00Z");
    var back = (d.getUTCDay() + 6) % 7;
    return new Date(d.getTime() - back * 86400000).toISOString().slice(0, 10);
  }

  // Audit actions → short verbs and icons for the activity feed.
  var ACTION = {
    "Edited": { verb: "edited", icon: "edit" },
    "Published": { verb: "published", icon: "upload" },
    "Approved entry": { verb: "approved", icon: "checkCircle" },
    "Rejected entry": { verb: "rejected", icon: "xCircle" },
    "Exported CSV": { verb: "exported", icon: "download" },
    "Withdrew photo": { verb: "withdrew a photo:", icon: "image" },
    "Changed role": { verb: "changed a role:", icon: "shield" },
  };

  function consentLine(entry) {
    if (!entry.consent.length) return html`<span class="queue__consent">${icon("info", { size: 15 })}No people named</span>`;
    var child = entry.consent.some(function (c) { return c.child; });
    var missing = entry.consent.some(function (c) { return !c.given || (c.child && !c.guardianConsent); });
    if (missing) return html`<span class="queue__consent queue__consent--danger">${icon("warning", { size: 15 })}Missing consent</span>`;
    return html`<span class="queue__consent">${icon("checkCircle", { size: 15 })}${child ? "Consent incl. guardian" : "Consent recorded"}</span>`;
  }

  A.register("dashboard", {
    title: "Dashboard",
    render: function () {
      var today = M.meta.today;
      var me = D.user(M.currentUserId);
      var monday = weekStart(today);

      var realInquiries = M.crm.filter(function (r) { return !r.spam; });
      var newThisWeek = realInquiries.filter(function (r) { return r.received >= monday && r.received <= today; });
      var spamThisWeek = M.crm.filter(function (r) { return r.spam && r.received >= monday; });
      var overdue = D.overdue();
      var awaiting = D.awaitingReview();
      var pending = awaiting.filter(function (e) { return e.status === "pending"; });
      var conflicts = awaiting.length - pending.length;
      var served = M.results.peopleServed;

      var months = M.results.peopleServedByMonth;
      var max = Math.max.apply(null, months.map(function (m) { return m.value; }));

      return html`
        <div class="page-head">
          <div>
            <h1 class="page-title">Good morning, ${me.name.split(" ")[0]}</h1>
            <p class="page-sub">${ui.longDay(today)} · Sample data</p>
          </div>
          <div class="page-actions">
            ${A.gatedButton("export", { label: "Export CSV", icon: "download", cls: "btn--compact btn--outline", attrs: "data-export", tipEnd: true })}
          </div>
        </div>

        <!-- KPI cards: the four numbers staff check first -->
        <section class="kpis" aria-label="Key numbers">
          <article class="card kpi">
            <h2 class="kpi__label">${icon("mail", { size: 18 })}New Inquiries This Week</h2>
            <p class="kpi__value">${newThisWeek.length}</p>
            <p class="kpi__sub">${ui.shortDate(monday)} – ${ui.shortDate(today)} · ${ui.plural(spamThisWeek.length, "more marked as spam", "more marked as spam")}</p>
            <a class="card__link kpi__link" href="#/crm?view=new">See New Inquiries</a>
          </article>

          <article class="card kpi kpi--warning">
            <h2 class="kpi__label">${icon("warning", { size: 18 })}Overdue Inquiries</h2>
            <p class="kpi__value">${overdue.length}</p>
            <p class="kpi__flag">${icon("clock", { size: 16 })}Needs a reply: over 5 business days</p>
            <a class="card__link kpi__link" href="#/crm?view=overdue">Reply to Overdue</a>
          </article>

          <article class="card kpi">
            <h2 class="kpi__label">${icon("clipboard", { size: 18 })}Field Entries to Review</h2>
            <p class="kpi__value">${awaiting.length}</p>
            <p class="kpi__sub">${pending.length} pending · ${ui.plural(conflicts, "sync conflict")}</p>
            <a class="card__link kpi__link" href="#/field-review">Open Review Queue</a>
          </article>

          <article class="card kpi">
            <h2 class="kpi__label">${icon("users", { size: 18 })}People Served</h2>
            <p class="kpi__value">${ui.number(served.published)}</p>
            <p class="kpi__sub">As of ${ui.date(served.asOf)} · from approved field entries</p>
            <p class="kpi__sub"><b>+${ui.number(served.approvedSince)}</b> approved since; the public site updates on Dec 1.</p>
          </article>
        </section>

        <div class="dash-grid">
          <!-- Overdue inquiries: who has been waiting longest -->
          <section class="card" aria-labelledby="overdue-title">
            <div class="card__head">
              <div><h2 class="card__title" id="overdue-title">Waiting for a Reply</h2><p class="small muted">No reply after 5 business days · longest wait first</p></div>
              <a class="card__link" href="#/crm?view=overdue">All Overdue</a>
            </div>
            <div class="table-wrap">
              <table class="table">
                <caption class="visually-hidden">Inquiries with no reply after 5 business days, longest wait first</caption>
                <thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Owner</th><th scope="col" class="num">Waiting<span class="visually-hidden"> (business days)</span></th></tr></thead>
                <tbody>
                  ${overdue.map(function (r) {
                    var owner = r.owner ? D.user(r.owner) : null;
                    return html`<tr>
                      <td><a class="nowrap" href="#/crm/${r.id}">${r.name}</a><div class="small muted">${r.org || "Individual"}</div></td>
                      <td>${r.type}</td>
                      <td>${owner ? html`<span class="who"><span class="avatar" aria-hidden="true">${ui.initials(owner.name)}</span>${owner.name}</span>` : html`<span class="muted">Unassigned</span>`}</td>
                      <td class="num"><span class="badge badge--warning">${icon("clock", { size: 15 })}${D.waitingDays(r)} days</span></td>
                    </tr>`;
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <!-- Review queue preview -->
          <section class="card" aria-labelledby="queue-title">
            <div class="card__head">
              <h2 class="card__title" id="queue-title">Review Queue</h2>
              <a class="card__link" href="#/field-review">See All ${awaiting.length}</a>
            </div>
            <ul class="queue" role="list">
              ${pending.slice(0, 3).map(function (e) {
                var by = D.staff(e.recordedBy);
                return html`<li class="queue__item">
                  <span class="queue__thumbs">${e.photos.length ? ui.photoTile(e.photos[0]) : ui.photoTile({ kind: "none", alt: "No photos attached" })}${e.photos.length > 1 ? html`<span class="queue__more">+${e.photos.length - 1}<span class="visually-hidden"> more photos</span></span>` : ""}</span>
                  <span>
                    <span class="queue__title">${D.subject(e)}</span><br>
                    <span class="queue__meta">${D.entryType(e.type)} · ${M.places[e.place].town}</span><br>
                    <span class="queue__meta">${by.name}, ${ui.shortDate(e.date)}</span><br>
                    ${consentLine(e)}
                  </span>
                  <a class="btn btn--compact btn--outline" href="#/field-review/${e.id}" aria-label="Review ${D.subject(e)}, ${D.entryType(e.type)}">Review</a>
                </li>`;
              })}
            </ul>
          </section>
        </div>

        <div class="dash-grid">
          <!-- Chart: plain HTML bars (no chart library), readable as a list -->
          <section class="card" aria-labelledby="chart-title">
            <div class="card__head">
              <h2 class="card__title" id="chart-title">People Served by Month</h2>
              <span class="badge badge--moss">${icon("checkCircle", { size: 15 })}Approved entries only</span>
            </div>
            <figure>
              <ol class="bars" role="list">
                ${months.map(function (m) {
                  var label = ui.monthLong(m.month) + ": " + ui.number(m.value) + " people" + (m.partial ? " so far" : "");
                  return html`<li>
                    <span class="visually-hidden">${label}</span>
                    <span class="bars__value" aria-hidden="true">${ui.number(m.value)}</span>
                    <span class="bars__bar ${m.partial ? "bars__bar--partial" : ""}" style="--h:${Math.round((m.value / max) * 100)}%" aria-hidden="true"></span>
                  </li>`;
                })}
              </ol>
              <div class="bars-labels" aria-hidden="true">${months.map(function (m) { return html`<span>${ui.month(m.month)}${m.partial ? "*" : ""}</span>`; })}</div>
              <figcaption class="chart-note">
                <span class="key"><i></i>Full month</span>
                <span class="key"><i class="partial"></i>* November so far (to ${ui.shortDate(today)})</span>
              </figcaption>
            </figure>
          </section>

          <!-- Recent activity, straight from the audit log -->
          <section class="card" aria-labelledby="activity-title">
            <div class="card__head">
              <h2 class="card__title" id="activity-title">Recent Activity</h2>
              <a class="card__link" href="#/audit">Audit Log</a>
            </div>
            <ul class="feed" role="list">
              ${M.auditLog.slice(0, 6).map(function (a) {
                var who = D.user(a.by), act = ACTION[a.action] || { verb: a.action.toLowerCase(), icon: "dot" };
                return html`<li>
                  <span class="feed__icon" aria-hidden="true">${icon(act.icon, { size: 17 })}</span>
                  <span><span class="feed__text"><b>${who.name}</b> ${act.verb} ${a.item}</span><br>
                  <span class="feed__time">${ui.when(a.at, M.meta.today)}</span></span>
                </li>`;
              })}
            </ul>
          </section>
        </div>`;
    },

    // Demo-only behaviour: Export shows the loading state, then says nothing was downloaded.
    mount: function (view) {
      var btn = view.querySelector("[data-export]");
      if (btn) btn.addEventListener("click", function () {
        A.fakeBusy(btn, "Prototype: the CSV export would download here. Nothing was exported.");
      });
    },
  });
})();
