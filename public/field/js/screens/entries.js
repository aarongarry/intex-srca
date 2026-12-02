/*
  Field app: My Reports, one report, and Fix a Mistake.

  #/entries          All my reports, grouped by what (if anything) the worker needs to do:
                     "Needs you" → "Waiting to send" → "Sent".
  #/entries/:id      One report: where it stands, the office's note if it was sent back,
                     and the actions that make sense for that status.
  #/entries/:id/fix  Change the date, numbers or note of a report the office hasn't
                     approved yet. Saved on the phone like a new report and sent the same
                     way. If someone else changed it first, the office sees both versions
                     and chooses: nothing is overwritten.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var F = SRCA.field, S = SRCA.store;

  function group(title, items) {
    if (!items.length) return "";
    return html`<section class="f-section"><h2 class="f-h2">${title}</h2><ul role="list" class="rows">${items.map(F.row)}</ul></section>`;
  }

  F.register("entries", {
    title: "My reports",
    render: function () {
      var all = F.myReports();
      var needs = all.filter(function (r) { return r.status === "problem" || r.status === "rejected"; });
      var waiting = all.filter(function (r) { return ["waiting", "sending", "fixsaved"].indexOf(r.status) >= 0; });
      var sent = all.filter(function (r) { return needs.indexOf(r) < 0 && waiting.indexOf(r) < 0; });
      return html`
        <h1 class="f-title">My Reports</h1>
        ${all.length ? html`${group("Needs You", needs)}${group("Waiting to Send", waiting)}${group("Sent", sent)}`
          : html`<p class="f-section muted">No reports yet.</p><a class="btn btn--primary f-btn f-section" href="#/new">Record New Report</a>`}`;
    },
  });

  /* ---------- One report ---------- */
  var confirmDelete = false;
  F.register("entry", {
    title: "Report",
    render: function (ctx) {
      var r = F.myReports().filter(function (x) { return x.id === ctx.params.id; })[0];
      if (!r) return html`<a class="back-link f-link" href="#/entries">${icon("chevronLeft", { size: 20 })}My Reports</a>
        <h1 class="f-title">Report Not Found</h1><p class="f-sub">It may be older than 90 days.</p>`;
      var local = F.data.reports.filter(function (x) { return x.id === r.id; })[0];
      var canFix = !r.onPhone && (r.serverStatus === "Pending" || r.serverStatus === "Rejected") && r.status !== "fixsaved";
      var canDelete = r.onPhone && (r.status === "waiting" || r.status === "problem") && !(local && local.received);
      return html`
        <a class="back-link f-link" href="#/entries">${icon("chevronLeft", { size: 20 })}My Reports</a>
        <h1 class="f-title">${r.project}</h1>
        <p class="f-sub">${F.typeLabel(r.type)} · ${ui.date(r.date)}</p>
        <p class="f-section">${F.status(r)}</p>

        ${r.status === "problem" ? html`<div class="notice notice--danger f-section">${icon("warning")}<span><b>The office's system couldn't accept this report:</b> ${r.error}</span></div>` : ""}
        ${r.status === "rejected" ? html`<div class="notice notice--danger f-section">${icon("xCircle")}<span><b>Note from the office:</b> ${r.reviewNotes || "No note was left. Contact the office."}</span></div>` : ""}
        ${r.status === "fixwaiting" ? html`<div class="notice notice--info f-section">${icon("conflict")}<span>Someone changed this report before your fix arrived, so the office has both versions and will choose. You don't need to do anything.</span></div>` : ""}
        ${r.status === "waiting" ? html`<div class="notice notice--warning f-section">${icon("phone")}<span>This report is safe on your phone and will send by itself when there's signal.</span></div>` : ""}

        ${local ? html`<div class="f-card f-section"><dl class="summary">
            ${local.metrics.length ? html`<div><dt>Numbers</dt><dd>${local.metrics.map(function (m) { return html`${metricName(m.metricTypeId)}: ${m.value}<br>`; })}</dd></div>` : ""}
            <div><dt>Photos</dt><dd>${local.photos.length || "None"}${local.received && local.photosNeeded && local.photosNeeded.length ? " (" + local.photosNeeded.length + " still to send)" : ""}</dd></div>
            ${local.voiceNotes && local.voiceNotes.length ? html`<div><dt>Voice notes</dt><dd>${local.voiceNotes.length}</dd></div>` : ""}
            ${local.notes ? html`<div><dt>Note</dt><dd>${local.notes}</dd></div>` : ""}
            <div><dt>Location</dt><dd>${local.locationSource === "GPS" ? "Found" : "Project's location"}</dd></div>
          </dl></div>` : sentSummary(r)}

        ${canFix ? html`<a class="btn btn--outline f-btn f-section" href="#/entries/${r.id}/fix" data-fix>${icon("edit", { size: 22 })}${r.serverStatus === "Rejected" ? "Send a Correction" : "Fix a Mistake"}</a>
          ${navigator.onLine === false ? html`<p class="small muted center-note">You need signal to open the report for fixing.</p>` : ""}` : ""}
        ${canDelete ? html`<button type="button" class="btn btn--ghost f-btn f-section" data-delete>${confirmDelete ? "Tap again to delete it from this phone" : "Delete This Report"}</button>` : ""}`;
    },
    mount: function (page, ctx) {
      var del = page.querySelector("[data-delete]");
      if (del) del.addEventListener("click", function () {
        if (!confirmDelete) { confirmDelete = true; F.refresh(); return; }
        confirmDelete = false;
        var id = ctx.params.id;
        S.photos.removeForReport(id).then(function () { return S.reports.remove(id); })
          .then(F.reload).then(function () { F.toast("Report deleted from this phone.", "xCircle"); location.hash = "#/entries"; });
      });
    },
  });

  /* What a sent report said, so the worker can check it for mistakes. Built from the
     copy of "my reports" the phone keeps (routes/field.js GET /entries), so it also
     works with no signal. Same layout as the summary of a report still on the phone. */
  function sentSummary(r) {
    var nums = (r.metrics || []).map(function (m) {
      return m.name + ": " + (m.unit === "SBD" ? "SBD " : "") + ui.number(m.value);
    });
    if (!nums.length && !r.photos && !r.voice && !r.notes) return "";
    return html`<div class="f-card f-section"><dl class="summary">
      ${nums.length ? html`<div><dt>Numbers</dt><dd>${nums.map(function (n) { return html`${n}<br>`; })}</dd></div>` : ""}
      <div><dt>Photos</dt><dd>${r.photos || "None"}</dd></div>
      ${r.voice ? html`<div><dt>Voice notes</dt><dd>${r.voice}</dd></div>` : ""}
      ${r.notes ? html`<div><dt>Note</dt><dd class="summary__note">${r.notes}</dd></div>` : ""}
    </dl></div>`;
  }

  function metricName(id) {
    var s = S.setup.get(null);
    var t = s && s.metricTypes.filter(function (m) { return m.id === id; })[0];
    return t ? t.name : "Number";
  }

  /* ---------- Fix a mistake ----------
     Loads the report's current version from the server (needs signal), lets the worker
     change the date, numbers and note, then saves the change on the phone for sync. */
  var loaded = {}; // entryId → server copy, so re-renders don't refetch
  F.register("fix", {
    title: "Fix a mistake",
    render: function (ctx) {
      var id = ctx.params.id, e = loaded[id];
      var back = html`<a class="back-link f-link" href="#/entries/${id}">${icon("chevronLeft", { size: 20 })}Back</a>`;
      if (!e) return html`${back}<h1 class="f-title">Fix a Mistake</h1>
        <p class="f-sub" data-load-msg>${navigator.onLine === false ? "You need signal to open this report. Try again when you're connected." : "Opening the report…"}</p>`;
      var s = S.setup.get({ metricTypes: [], projects: [] });
      var p = s.projects.filter(function (x) { return x.id === e.projectId; })[0];
      var ids = p ? p.metricIds : e.metrics.map(function (m) { return m.metricTypeId; });
      var business = e.type === "Business update";
      return html`${back}
        <h1 class="f-title">Fix a Mistake</h1>
        <p class="f-sub">${p ? p.name : ""} · ${F.typeLabel(e.type)}</p>
        <div class="notice notice--danger" role="alert" data-error hidden>${icon("warning")}<span data-error-text></span></div>
        <form class="f-form f-section" data-fix-form novalidate>
          <div class="field"><label class="field__label" for="fix-date">Date</label>
            <input class="input" type="date" id="fix-date" name="date" value="${e.date}"></div>
          ${ids.map(function (mid) {
            var t = s.metricTypes.filter(function (m) { return m.id === mid; })[0];
            if (!t || (!business && t.unit === "SBD")) return "";
            var cur = e.metrics.filter(function (m) { return m.metricTypeId === mid; })[0];
            return html`<div class="field"><label class="field__label" for="fix-${mid}">${t.name}${t.unit === "SBD" ? " (SBD)" : ""}</label>
              <input class="input" type="number" min="0" inputmode="decimal" id="fix-${mid}" data-fix-metric="${mid}"
                data-period-start="${cur ? cur.periodStart : ""}" data-period-end="${cur ? cur.periodEnd : ""}" value="${cur ? cur.value : ""}"></div>`;
          })}
          <div class="field"><label class="field__label" for="fix-notes">${e.type === "Success story" ? "The story" : "Note"}</label>
            <textarea class="textarea" id="fix-notes" name="notes" rows="5" maxlength="4000">${e.notes || ""}</textarea></div>
          <button type="submit" class="btn btn--primary f-btn f-btn--big">${icon("checkCircle", { size: 22 })}Save the Fix</button>
          <p class="small muted center-note">Photos and people can't be changed here. Tell the office if one is wrong.</p>
        </form>`;
    },
    mount: function (page, ctx) {
      var id = ctx.params.id;
      if (!loaded[id]) {
        if (navigator.onLine === false) return;
        SRCA.sync.request("GET", "/api/field/entries/" + id).then(function (e) { loaded[id] = e; F.refresh(); },
          function (err) { var m = page.querySelector("[data-load-msg]"); if (m) m.textContent = err.message; });
        return;
      }
      var e = loaded[id], form = page.querySelector("[data-fix-form]");
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var metrics = [];
        var bad = false;
        form.querySelectorAll("[data-fix-metric]").forEach(function (inp) {
          if (inp.value === "") return;
          var v = Number(inp.value);
          if (!(v >= 0)) bad = true;
          metrics.push({ metricTypeId: Number(inp.getAttribute("data-fix-metric")), value: v,
            periodStart: inp.getAttribute("data-period-start") || form.date.value,
            periodEnd: inp.getAttribute("data-period-end") || form.date.value });
        });
        if (bad || !form.date.value) {
          var box = page.querySelector("[data-error]");
          box.querySelector("[data-error-text]").textContent = bad ? "Numbers can't be below 0." : "Choose the date.";
          box.hidden = false;
          return;
        }
        var fix = {
          id: S.uuid(), kind: "fix", state: "waiting", createdAt: new Date().toISOString(),
          entryId: id, baseVersion: e.version, projectName: (S.setup.get({ projects: [] }).projects.filter(function (p) { return p.id === e.projectId; })[0] || {}).name,
          entryType: e.type, entryDate: form.date.value, notes: form.notes.value.trim(), metrics: metrics,
        };
        S.reports.put(fix).then(F.reload).then(function () {
          delete loaded[id];
          F.toast("Fix saved. It will send by itself.", "checkCircle");
          location.hash = "#/entries/" + id;
          SRCA.sync.run();
        });
      });
    },
  });
})();
