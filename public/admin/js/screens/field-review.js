/*
  Field review: staff check entries recorded on the field app before they count.

  Why a review step: only APPROVED entries feed the public "people served" figure and the
  donor updates, so every number SR&C publishes has been checked by a person.

  Screens
  - #/field-review?tab=pending|approved|rejected   entry cards
  - #/field-review/FE-1043                          same list + a detail drawer (dialog)
  - #/field-review/FE-1047/conflict                 two versions side by side (sync conflict)

  Rules shown: rejecting needs a reason (it goes back to the field officer); children in
  photos need a guardian's consent; Viewers can look but not approve or reject.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, D = A.data, M = window.SRCA_MOCK;

  var TABS = [
    { key: "pending", label: "Pending", test: function (e) { return e.status === "pending" || e.status === "conflict"; } },
    { key: "approved", label: "Approved", test: function (e) { return e.status === "approved"; } },
    { key: "rejected", label: "Rejected", test: function (e) { return e.status === "rejected"; } },
  ];
  var returnFocusTo = null; // after closing the drawer, focus goes back to the card that opened it

  // One line describing the numbers in an entry.
  function metricsLine(e) {
    var m = e.metrics;
    if (e.type === "business-metrics") return ui.plural(m.employees, "employee") + " · " + ui.number(m.hours) + " hours · " + ui.sbd(m.revenue) + " revenue";
    if (e.type === "story") return "Story with " + ui.plural(e.photos.length, "photo");
    if (m.peopleServed) return ui.plural(m.peopleServed, "person", "people") + " served";
    return "Site check (no people counted)";
  }

  function typeBadge(e) {
    var ic = { "project-visit": "mapPin", "people-served": "users", "business-metrics": "chart", story: "book" }[e.type];
    return html`<span class="badge badge--outline">${icon(ic, { size: 15 })}${D.entryType(e.type)}</span>`;
  }

  function entryCard(e, tab) {
    var by = D.staff(e.recordedBy);
    return html`<article class="card entry" aria-labelledby="t-${e.id}">
      <div class="entry__thumbs">
        ${e.photos.length ? e.photos.slice(0, 3).map(function (p) { return ui.photoTile(p, "entry__tile"); }) : html`<span class="entry__nophoto">${icon("camera", { size: 18 })}No photos</span>`}
      </div>
      <div class="entry__body">
        <div class="entry__badges">${typeBadge(e)}${A.badges.pillar(e.pillar)}${A.badges.entryStatus(e)}</div>
        <h2 class="entry__title" id="t-${e.id}">${D.subject(e)}</h2>
        <p class="entry__meta">${e.id} · Recorded by ${by.name} · ${ui.date(e.date)}</p>
        <p class="entry__place">${icon("mapPin", { size: 16 })}${D.place(e.place)}</p>
        <p class="entry__metrics">${metricsLine(e)}</p>
        <div class="entry__foot">
          ${A.badges.entryConsent(e)}
          ${e.status === "conflict"
            ? html`<a class="btn btn--compact btn--forest" href="#/field-review/${e.id}/conflict" data-open="${e.id}">${icon("conflict", { size: 16 })}Resolve Conflict</a>`
            : html`<a class="btn btn--compact btn--outline" href="#/field-review/${e.id}${tab !== "pending" ? "?tab=" + tab : ""}" data-open="${e.id}" aria-label="Open entry ${e.id}, ${D.subject(e)}">Open Entry</a>`}
        </div>
      </div>
    </article>`;
  }

  /* ---------- Drawer ---------- */
  // "Placeholder: reading corner…" → "Reading corner…" (the tile itself says it's a placeholder).
  function caption(alt) { var t = alt.replace(/^Placeholder:\s*/, ""); return t.charAt(0).toUpperCase() + t.slice(1); }

  function consentList(e) {
    if (!e.consent.length) return html`<p class="muted">No people are named in this entry.</p>`;
    return html`<ul role="list" class="consent-list">${e.consent.map(function (c) {
      var ok = c.given && (!c.child || c.guardianConsent);
      return html`<li>
        <span class="consent-list__name">${c.name}</span>
        ${c.child ? html`<span class="badge badge--warning">${icon("shield", { size: 15 })}Child · guardian ${c.guardian}</span>` : ""}
        ${ok ? html`<span class="badge badge--success">${icon("checkCircle", { size: 15 })}${c.child ? "Guardian consent given" : "Consent given"}</span>`
             : html`<span class="badge badge--danger">${icon("warning", { size: 15 })}Missing consent</span>`}
      </li>`;
    })}</ul>`;
  }

  function drawerBody(e) {
    var by = D.staff(e.recordedBy);
    var m = e.metrics;
    var hasChild = e.consent.some(function (c) { return c.child; });
    return html`
      <div class="entry__badges">${typeBadge(e)}${A.badges.pillar(e.pillar)}${A.badges.entryStatus(e)}</div>
      <dl class="dl">
        <dt>Project or business</dt><dd>${D.subject(e)}</dd>
        <dt>Recorded by</dt><dd>${by.name} (${by.area})</dd>
        <dt>Date</dt><dd>${ui.date(e.date)}</dd>
        ${e.type === "business-metrics" ? html`
          <dt>Employees</dt><dd>${m.employees}</dd><dt>Hours worked</dt><dd>${ui.number(m.hours)}</dd><dt>Monthly revenue</dt><dd>${ui.sbd(m.revenue)}</dd>` :
          m.peopleServed != null ? html`<dt>People served</dt><dd>${ui.number(m.peopleServed)}</dd>` : ""}
      </dl>

      <section aria-labelledby="d-note"><h3 class="sub-title" id="d-note">Note From the Field</h3><p class="message">${e.note}</p></section>

      <section aria-labelledby="d-photos">
        <h3 class="sub-title" id="d-photos">Photos (${e.photos.length})</h3>
        ${e.photos.length ? html`<ul role="list" class="photo-grid">${e.photos.map(function (p) {
          return html`<li>${ui.photoTile(p, "photo-grid__tile")}<span class="small">${caption(p.alt)}</span>
            <span class="small muted">Compressed: ${p.before} MB → ${Math.round(p.after * 1000)} KB</span></li>`;
        })}</ul>` : html`<p class="muted">No photos attached.</p>`}
      </section>

      <section aria-labelledby="d-consent">
        <h3 class="sub-title" id="d-consent">Consent</h3>
        ${hasChild ? html`<p class="notice notice--warning">${icon("shield")}<span>A child appears in this entry. It can only be published with a guardian's consent, and the child's name is never shown publicly.</span></p>` : ""}
        ${consentList(e)}
      </section>

      <section aria-labelledby="d-place">
        <h3 class="sub-title" id="d-place">Location</h3>
        <p class="gps">${icon("mapPin", { size: 18 })}<span><b>${D.place(e.place)}</b><br>
          <span class="small">GPS ${e.gps.lat.toFixed(4)}, ${e.gps.lng.toFixed(4)} · accurate to ±${e.gps.accuracy} m</span></span></p>
      </section>

      ${e.review ? html`<section aria-labelledby="d-review">
        <h3 class="sub-title" id="d-review">Review</h3>
        <p>${e.status === "approved" ? "Approved" : "Rejected"} by ${D.user(e.review.by).name}, ${ui.when(e.review.at, M.meta.today)}.</p>
        ${e.review.reason ? html`<p class="notice notice--danger">${icon("xCircle")}<span><b>Reason sent to ${by.name}:</b> ${e.review.reason}</span></p>` : ""}
      </section>` : ""}

      <div class="reject-box" data-reject-box hidden>
        <label class="field__label" for="reject-reason">Reason for rejecting (sent to ${by.name})</label>
        <textarea class="textarea" id="reject-reason" rows="3" placeholder="What needs fixing, and how…" aria-describedby="reject-hint"></textarea>
        <span class="field__hint" id="reject-hint">Required. Be specific so the entry can be fixed in the field.</span>
      </div>`;
  }

  function drawerFoot(e) {
    if (e.status !== "pending") return html`<button type="button" class="btn btn--compact btn--outline" data-dlg-close>Close</button>`;
    return html`
      <span data-reject-start>${A.gatedButton("approve", { label: "Reject", icon: "xCircle", cls: "btn--compact btn--outline btn--danger-outline", attrs: "data-reject" })}</span>
      <span data-reject-confirm hidden>
        <button type="button" class="btn btn--compact btn--ghost" data-reject-cancel>Cancel</button>
        <span class="tip-wrap"><button type="button" class="btn btn--compact btn--danger" data-reject-send aria-disabled="true" aria-describedby="tip-reason">${icon("xCircle", { size: 18 })}Confirm Reject</button><span class="tip tip--end" role="tooltip" id="tip-reason">Add a reason first.</span></span>
      </span>
      ${A.gatedButton("approve", { label: "Approve", icon: "check", cls: "btn--compact btn--primary", attrs: "data-approve", tipEnd: true })}`;
  }

  function openDrawer(e, tab) {
    A.openDialog({
      drawer: true,
      title: D.subject(e) + " · " + D.entryType(e.type),
      body: drawerBody(e),
      foot: drawerFoot(e),
      onClose: function () {
        returnFocusTo = e.id;
        location.hash = "#/field-review" + (tab !== "pending" ? "?tab=" + tab : "");
      },
      mount: function (dlg) {
        var box = dlg.querySelector("[data-reject-box]");
        var reason = dlg.querySelector("#reject-reason");
        var send = dlg.querySelector("[data-reject-send]");
        dlg.addEventListener("click", function (ev) {
          var t = ev.target.closest("button");
          if (!t || t.getAttribute("aria-disabled") === "true") return;
          if (t.hasAttribute("data-approve")) {
            t.setAttribute("aria-busy", "true");
            setTimeout(function () { dlg.close(); A.toast(e.id + " approved. Prototype: not saved, so the counts don't change."); }, 900);
          } else if (t.hasAttribute("data-reject")) {
            box.hidden = false;
            dlg.querySelector("[data-reject-start]").hidden = true;
            dlg.querySelector("[data-reject-confirm]").hidden = false;
            reason.focus();
          } else if (t.hasAttribute("data-reject-cancel")) {
            box.hidden = true; reason.value = "";
            dlg.querySelector("[data-reject-start]").hidden = false;
            dlg.querySelector("[data-reject-confirm]").hidden = true;
            send.setAttribute("aria-disabled", "true");
            dlg.querySelector("[data-reject]").focus();
          } else if (t.hasAttribute("data-reject-send")) {
            t.setAttribute("aria-busy", "true");
            setTimeout(function () { dlg.close(); A.toast(e.id + " rejected with your reason. Prototype: nothing was sent.", "xCircle"); }, 900);
          }
        });
        // "Confirm Reject" only becomes active once a reason is typed.
        if (reason) reason.addEventListener("input", function () {
          if (reason.value.trim()) send.removeAttribute("aria-disabled"); else send.setAttribute("aria-disabled", "true");
        });
      },
    });
  }

  /* ---------- List (+ drawer) ---------- */
  A.register("field-review", {
    title: function (ctx) { return ctx.params.id ? ctx.params.id + " · Field Review" : "Field Review"; },
    render: function (ctx) {
      var tab = ctx.query.get("tab") || "pending";
      var current = TABS.filter(function (t) { return t.key === tab; })[0] || TABS[0];
      var list = M.fieldEntries.filter(function (e) { return e.status && current.test(e); })
        .sort(function (a, b) { return a.status === "conflict" ? -1 : b.status === "conflict" ? 1 : a.date < b.date ? 1 : -1; });
      return html`
        <div class="page-head">
          <div><h1 class="page-title">Field Review</h1>
            <p class="page-sub">Entries from the field app. Only approved entries count toward published results.</p></div>
          <div class="page-actions">${A.gatedButton("export", { label: "Export CSV", icon: "download", cls: "btn--compact btn--outline", attrs: "data-export", tipEnd: true })}</div>
        </div>
        <nav class="tabs" aria-label="Review status">
          ${TABS.map(function (t) {
            return html`<a href="#/field-review${t.key === "pending" ? "" : "?tab=" + t.key}" ${t.key === current.key ? ui.raw('aria-current="page"') : ""}>
              ${t.label} <span class="count">${M.fieldEntries.filter(function (e) { return e.status && t.test(e); }).length}</span></a>`;
          })}
        </nav>
        ${list.length ? html`<div class="entries">${list.map(function (e) { return entryCard(e, current.key); })}</div>`
          : html`<div class="card empty">${icon("checkCircle", { size: 28 })}<p><b>Nothing here.</b> All caught up.</p></div>`}`;
    },
    mount: function (page, ctx) {
      var tab = ctx.query.get("tab") || "pending";
      var exp = page.querySelector("[data-export]");
      if (exp) exp.addEventListener("click", function () { A.fakeBusy(exp, "Prototype: the entries CSV would download here. Nothing was exported."); });
      if (ctx.params.id) {
        var e = D.entry(ctx.params.id);
        if (e && e.status) openDrawer(e, tab);
      } else if (returnFocusTo) {
        var back = page.querySelector('[data-open="' + returnFocusTo + '"]');
        returnFocusTo = null;
        if (back) back.focus();
      }
    },
  });

  /* ---------- Sync conflict ---------- */
  A.register("field-conflict", {
    title: "Resolve conflict",
    render: function (ctx) {
      var e = D.entry(ctx.params.id);
      if (!e || !e.versions) return html`${A.backLink("#/field-review", "Field Review")}<h1 class="page-title">No Conflict Here</h1><p class="page-sub">This entry has only one version.</p>`;
      var mine = e.versions.mine, theirs = e.versions.theirs;
      var rows = [
        { label: "Employees", a: mine.metrics.employees, b: theirs.metrics.employees },
        { label: "Hours worked", a: ui.number(mine.metrics.hours), b: ui.number(theirs.metrics.hours) },
        { label: "Monthly revenue", a: ui.sbd(mine.metrics.revenue), b: ui.sbd(theirs.metrics.revenue) },
        { label: "Note", a: mine.note, b: theirs.note },
      ];
      var changed = rows.filter(function (r) { return String(r.a) !== String(r.b); }).length;

      function version(v, side, title) {
        var who = D.person(v.by);
        return html`<section class="card version" aria-labelledby="v-${side}">
          <div class="card__head"><div>
            <h2 class="card__title" id="v-${side}">${title}</h2>
            <p class="small muted">${who.name} · ${ui.when(v.at, M.meta.today)} · ${side === "field" ? "edited on the phone, offline" : "edited in the admin site"}</p>
          </div></div>
          <dl class="compare">
            ${rows.map(function (r) {
              var diff = String(r.a) !== String(r.b);
              return html`<div class="compare__row ${diff ? "is-changed" : ""}">
                <dt>${r.label}${diff ? html` <span class="changed-tag">${icon("conflict", { size: 14 })}Different</span>` : ""}</dt>
                <dd>${side === "field" ? r.a : r.b}</dd>
              </div>`;
            })}
          </dl>
          ${A.gatedButton("approve", { label: "Keep This Version", icon: "check", cls: "btn--compact " + (side === "field" ? "btn--forest" : "btn--outline"), attrs: 'data-keep="' + side + '"' })}
        </section>`;
      }

      return html`
        <div class="page-head"><div>
          ${A.backLink("#/field-review", "Field Review")}
          <h1 class="page-title">Two Versions of This Entry</h1>
          <p class="page-sub">${e.id} · ${D.subject(e)} · ${D.entryType(e.type)}, ${ui.date(e.date)}</p>
        </div></div>
        <div class="notice notice--warning conflict-note">${icon("conflict")}<span><b>${D.staff(e.recordedBy).name} edited this entry on the phone while offline, and ${D.user(theirs.by).name} changed it here before the phone synced.</b>
          ${ui.plural(changed, "field differs", "fields differ")}, marked "Different". Nothing is deleted until you choose; the version you don't keep stays in the audit log.</span></div>
        <div class="versions">
          ${version(mine, "field", "Field Version")}
          ${version(theirs, "office", "Office Version")}
        </div>`;
    },
    mount: function (page) {
      page.querySelectorAll("[data-keep]").forEach(function (b) {
        b.addEventListener("click", function () {
          A.fakeBusy(b, "Kept the " + (b.dataset.keep === "field" ? "field" : "office") + " version. Prototype: not saved.");
        });
      });
    },
  });
})();
