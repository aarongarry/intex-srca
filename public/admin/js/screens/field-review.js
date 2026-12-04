/*
  Field review: staff check entries recorded on the field app before they count.

  Why a review step: only APPROVED entries feed the public results and the donor updates,
  so every number SR&C publishes has been checked by a person.

  Live data: GET /api/admin/field-entries (routes/admin-field-review.js). Approve, reject,
  choose-a-version and export all go to the server, which re-checks the role and records
  each action in the audit log.

  Screens
  - #/field-review?tab=pending|approved|rejected   entry cards
  - #/field-review/<entry id>                       same list + a detail drawer (dialog)
  - #/field-review/<entry id>/conflict              two versions side by side (sync conflict)

  Voice notes: workers can record one instead of typing (often in Pijin). The drawer plays
  each one and lets an Admin or Editor type what was said, so the words can be searched,
  quoted and used in donor updates. Transcripts are typed by staff, never by an AI service,
  because a story's voice note can name the people in it.

  Rules shown: rejecting needs a reason (it goes back to the field officer); children in
  photos need a guardian's consent; Viewers can look but not approve or reject.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin;
  var API = "/api/admin/field-entries";

  /* ---------- Data ----------
     Cached for 30 seconds so moving between the list, the drawer and the conflict screen
     doesn't refetch every time. Any approve/reject/resolve clears it. */
  var cache = null, fetchedAt = 0, cachedFor = null, loading = false, loadError = null;
  var CACHE_MS = 30000;

  function load() {
    var me = A.me();
    if (loading || !me || (cache && cachedFor === me.id && Date.now() - fetchedAt < CACHE_MS)) return;
    loading = true;
    SRCA.api.get(API)
      .then(function (data) { cache = data.entries; fetchedAt = Date.now(); cachedFor = me.id; loadError = null; })
      .catch(function (err) { if (err.status !== 401) loadError = err.message; })
      .then(function () {
        loading = false;
        // Only redraw if the user is still on a Field Review screen.
        if (ui.parseHash().path.indexOf("field-review") === 0) A.refresh();
      });
  }
  // Drop the cached list (not just mark it old) so a stale "two versions" or "pending" state
  // is never shown again after a decision: the screen shows "Loading…" until fresh data arrives.
  function invalidate() { cache = null; fetchedAt = 0; }
  function find(id) { return (cache || []).filter(function (e) { return e.id === id; })[0] || null; }

  // A pending entry with a competing version from the phone can't be approved until someone chooses.
  /* A second version is waiting: either an offline edit that crossed with someone else's, or a
     fix the field officer sent after the office had already approved or rejected the report.
     Both need a reviewer, so both count, whatever the report's status (before Dec 4 only pending
     reports counted, and late fixes were invisible here while the dashboard counted them). */
  function hasConflict(e) { return e.revisions.length > 0; }
  function shortId(id) { return id.slice(0, 8).toUpperCase(); }

  var TABS = [
    { key: "pending", label: "Pending", test: function (e) { return e.status === "pending"; } },
    { key: "conflict", label: "Sync conflicts", test: hasConflict },
    { key: "approved", label: "Approved", test: function (e) { return e.status === "approved"; } },
    { key: "rejected", label: "Rejected", test: function (e) { return e.status === "rejected"; } },
  ];
  var returnFocusTo = null; // after closing the drawer, focus goes back to the card that opened it

  /* ---------- Small pieces ---------- */
  var TYPE_ICON = { "Project visit": "mapPin", "People served": "users", "Business update": "chart", "Success story": "book", "Baseline": "list" };

  function typeBadge(e) {
    return html`<span class="badge badge--outline">${icon(TYPE_ICON[e.type] || "clipboard", { size: 15 })}${e.type}</span>`;
  }
  function pillarBadge(e) { return html`<span class="badge badge--moss pillar-badge">${e.pillar}</span>`; }
  // A pending report with two versions reads as "conflict". An approved or rejected one keeps its
  // status (that's what the public site is using) and gets the conflict badge beside it.
  function statusBadge(e) {
    if (!hasConflict(e)) return A.badges.entryStatus({ status: e.status });
    if (e.status === "pending") return A.badges.entryStatus({ status: "conflict" });
    return html`${A.badges.entryStatus({ status: e.status })}${A.badges.entryStatus({ status: "conflict" })}`;
  }

  function consentBadge(e) {
    var map = {
      missing: ["Missing consent", "warning", "badge--danger"],
      guardian: ["Guardian consent", "shield", "badge--success"],
      recorded: ["Consent recorded", "checkCircle", "badge--success"],
      none: ["No people named", "info", "badge--outline"],
    };
    var m = map[e.consent] || map.none;
    return html`<span class="badge ${m[2]}">${icon(m[1], { size: 15 })}${m[0]}</span>`;
  }

  // "2 stations · 9 people", using each result's unit (SBD amounts as currency).
  function metricValue(m) { return m.unit === "SBD" ? ui.sbd(m.value) : ui.number(m.value) + " " + m.unit; }
  function metricsLine(e) {
    if (e.type === "Success story") return "Story with " + ui.plural(e.photos.length, "photo");
    if (!e.metrics.length) return "Site check (no numbers recorded)";
    return e.metrics.map(metricValue).join(" · ");
  }
  /*
    Running totals (routes/admin-field-review.js totalChanges): approving this report would
    change a public total. A big jump (to under half, or over double) is shown as a warning,
    because it's usually a visit count typed as a total ("1" instead of 977) or an extra zero.
  */
  function changeText(c) { return c.name + ": " + metricValue({ value: c.from, unit: c.unit }) + " → " + metricValue({ value: c.to, unit: c.unit }); }
  function changeLine(e) {
    var big = (e.totalChanges || []).filter(function (c) { return c.big; });
    if (!big.length) return "";
    return html`<p class="entry__warn">${icon("warning", { size: 16 })}<span>Big change to a public total: ${big.map(changeText).join(" · ")}</span></p>`;
  }
  function changeNotice(e) {
    if (!e.totalChanges || !e.totalChanges.length) return "";
    var big = e.totalChanges.some(function (c) { return c.big; });
    return html`<div class="notice ${big ? "notice--warning" : "notice--info"}">${icon(big ? "warning" : "info")}<span>
      <b>${big ? "Check this before approving." : "Approving updates a public total."}</b>
      These numbers are running totals, so the public site will show the new number in place of the old one:
      ${e.totalChanges.map(function (c) { return html`<br>${changeText(c)}`; })}
      ${big ? html`<br>If the worker counted only what they saw on this visit, reject it with a note asking for the whole project's total.` : ""}</span></div>`;
  }

  // "1 voice note · not typed up yet": shown on the card so staff can spot the ones to do.
  function voiceLine(e) {
    if (!e.voice || !e.voice.length) return "";
    var todo = e.voice.filter(function (v) { return !v.transcript; }).length;
    return html`<p class="entry__voice small">${icon("mic", { size: 16 })}${ui.plural(e.voice.length, "voice note")}${todo ? " · " + (todo === e.voice.length ? "not typed up yet" : todo + " not typed up yet") : " · typed up"}</p>`;
  }
  function secs(n) { n = Math.round(n || 0); return n < 60 ? n + " sec" : Math.floor(n / 60) + " min " + (n % 60) + " sec"; }

  // One voice note in the drawer: a player, then the transcript. Admins and Editors get a
  // box to type it; Viewers just read it. preload="none" so opening the drawer doesn't
  // download every recording (they're small, ~15 KB a minute, but office internet in
  // Honiara isn't fast either).
  function voiceItem(v, i) {
    var canType = A.can("edit");
    return html`<li class="voice-note">
      <p class="voice-note__head">${icon("mic", { size: 16 })}<b>Voice note ${i + 1}</b><span class="muted small">${secs(v.seconds)}</span></p>
      <audio controls preload="none" src="/media/voice/${v.id}" aria-label="Voice note ${i + 1}, ${secs(v.seconds)}"></audio>
      ${canType ? html`
        <label class="field__label" for="tr-${v.id}">What was said</label>
        <textarea class="textarea" id="tr-${v.id}" rows="3" maxlength="8000" data-transcript="${v.id}"
          placeholder="Type what the worker said, in English if you can…">${v.transcript || ""}</textarea>
        <div class="voice-note__foot">
          <span class="small muted" data-transcript-status="${v.id}">${v.transcript ? "Typed by " + (v.transcribedBy || "staff") + (v.transcribedAt ? ", " + ui.date(v.transcribedAt.slice(0, 10)) : "") : "Not typed up yet"}</span>
          <button type="button" class="btn btn--compact btn--outline" data-save-transcript="${v.id}">${icon("check", { size: 16 })}Save</button>
        </div>`
      : html`<p class="message">${v.transcript || "Not typed up yet."}</p>`}
    </li>`;
  }
  function voiceSection(e) {
    if (!e.voice || !e.voice.length) return "";
    return html`<section aria-labelledby="d-voice"><h3 class="sub-title" id="d-voice">Voice Notes (${e.voice.length})</h3>
      <ul role="list" class="voice-notes">${e.voice.map(voiceItem)}</ul></section>`;
  }

  // Save a transcript. Uses the field API's transcript route (routes/field.js), which
  // re-checks the role (Admin/Editor) and writes the audit log.
  function saveTranscript(dlg, button, id) {
    var box = dlg.querySelector('[data-transcript="' + id + '"]');
    var status = dlg.querySelector('[data-transcript-status="' + id + '"]');
    button.setAttribute("aria-busy", "true");
    SRCA.api.put("/api/field/voice/" + id + "/transcript", { transcript: box.value.trim() }).then(function () {
      status.textContent = box.value.trim() ? "Saved just now" : "Not typed up yet";
      // Update the cached copy so the card's "not typed up yet" is right without a reload.
      (cache || []).forEach(function (e) {
        (e.voice || []).forEach(function (v) { if (v.id === id) v.transcript = box.value.trim() || null; });
      });
      A.toast("Transcript saved.");
    }, function (err) {
      status.textContent = err.message;
    }).then(function () { button.removeAttribute("aria-busy"); });
  }

  // Honiara is both a community and its own province: say it once.
  function place(e) { return e.community === e.province ? e.community : e.community + ", " + e.province; }

  function entryCard(e, tab) {
    return html`<article class="card entry" aria-labelledby="t-${e.id}">
      <div class="entry__thumbs">
        ${e.photos.length ? e.photos.slice(0, 3).map(function (p) { return photoImg(p, "entry__tile", true); })
          : html`<span class="entry__nophoto">${icon("camera", { size: 18 })}No photos</span>`}
      </div>
      <div class="entry__body">
        <div class="entry__badges">${typeBadge(e)}${pillarBadge(e)}${statusBadge(e)}</div>
        <h2 class="entry__title" id="t-${e.id}">${e.project}</h2>
        <p class="entry__meta">Entry ${shortId(e.id)} · Recorded by ${e.recordedBy} · ${ui.date(e.date)}</p>
        <p class="entry__place">${icon("mapPin", { size: 16 })}${place(e)}</p>
        <p class="entry__metrics">${metricsLine(e)}</p>
        ${changeLine(e)}
        ${voiceLine(e)}
        <div class="entry__foot">
          ${consentBadge(e)}
          ${hasConflict(e)
            ? html`<a class="btn btn--compact btn--forest" href="#/field-review/${e.id}/conflict" data-open="${e.id}">${icon("conflict", { size: 16 })}Resolve Conflict</a>`
            : html`<a class="btn btn--compact btn--outline" href="#/field-review/${e.id}${tab !== "pending" ? "?tab=" + tab : ""}" data-open="${e.id}" aria-label="Open entry for ${e.project}, ${ui.date(e.date)}">Open Entry</a>`}
        </div>
      </div>
    </article>`;
  }

  /* ---------- Drawer ---------- */
  /* Withdraw controls (brief: "Staff can withdraw an item and it comes off the public site").
     One button per photo and per person. Clicking it opens a small reason box under that row
     instead of a pop-up, so the reviewer keeps their place in the drawer. Admin and Editor
     only: A.gatedButton shows Viewers a disabled button with the reason. */
  // Server timestamps are UTC ("YYYY-MM-DDTHH:MM:SS"); show the reviewer's own calendar day, so
  // something withdrawn at 6 pm in Utah doesn't read as the next day.
  function localDay(iso) {
    return iso ? new Date(iso + "Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";
  }
  function withdrawButton(kind, id, label) {
    return A.gatedButton("approve", { label: label, icon: "xCircle", cls: "btn--compact btn--danger-outline",
      attrs: 'data-withdraw-start="' + kind + ":" + id + '"', tipEnd: true });
  }
  function withdrawBox(kind, id, what) {
    var fid = "wd-" + kind + "-" + id;
    return html`<div class="withdraw-box" data-withdraw-box="${kind}:${id}" hidden>
      <label class="field__label" for="${fid}">Why is ${what} being withdrawn?</label>
      <textarea class="textarea" id="${fid}" rows="2" maxlength="1000" placeholder="For example: family asked for it to be removed"></textarea>
      <div class="btn-row">
        <button type="button" class="btn btn--compact btn--ghost" data-withdraw-cancel="${kind}:${id}">Cancel</button>
        <button type="button" class="btn btn--compact btn--danger" data-withdraw-send="${kind}:${id}">${icon("xCircle", { size: 18 })}Withdraw</button>
      </div>
    </div>`;
  }

  function peopleList(e) {
    if (!e.people.length) {
      return e.consent === "missing"
        ? html`<p class="notice notice--danger">${icon("warning")}<span>Someone is shown or quoted, but no consent is recorded. Reject the entry so the field officer can record it.</span></p>`
        : html`<p class="muted">No people are named in this entry.</p>`;
    }
    return html`<ul role="list" class="consent-list">${e.people.map(function (c) {
      // "Who gave consent and when": the date comes from the phone when the person was added.
      var given = c.grantedAt ? "given " + localDay(c.grantedAt) : "";
      return html`<li>
        <span class="consent-list__name">${c.name}</span>
        ${c.isMinor ? html`<span class="badge badge--warning">${icon("shield", { size: 15 })}Child · guardian ${c.guardian}</span>` : ""}
        ${c.withdrawn ? html`<span class="badge badge--danger">${icon("xCircle", { size: 15 })}Consent withdrawn${c.withdrawnAt ? " " + localDay(c.withdrawnAt) : ""}</span>`
          : html`<span class="badge badge--success">${icon("checkCircle", { size: 15 })}${c.isMinor ? "Guardian consent given" : "Consent given"}</span>`}
        <span class="small muted">${c.method} · ${c.scope}${given ? " · " + given : ""}</span>
        ${c.withdrawn ? "" : withdrawButton("consent", c.id, "Withdraw Consent")}
        ${c.withdrawn ? "" : withdrawBox("consent", c.id, c.name + "'s consent")}
      </li>`;
    })}</ul>
    ${e.people.some(function (c) { return !c.withdrawn; }) ? html`<p class="small muted">Withdrawing someone's consent takes down every photo of them and any story about them. The record stays here for the audit log.</p>` : ""}`;
  }

  /* Real photo from /media (routes/media.js). Staff see every photo there, approved or
     not, which is what a reviewer needs. size=thumb is the ~20 KB copy the phone made, so a
     list of reports stays light on a slow office connection; the detail view loads the
     full photo. If the file is missing (still uploading from the phone, or the server's
     disk was replaced), the error handler below swaps in the old placeholder tile. */
  function photoImg(p, cls, thumb) {
    return html`<img class="photo-img ${cls}" src="/media/${p.id}${thumb ? "?size=thumb" : ""}" alt="${p.alt || p.caption || "Field photo"}" loading="lazy" decoding="async" data-photo>`;
  }

  // One listener for every photo on the page (images don't bubble "error", so capture it).
  // Kept out of the markup so no inline onerror handlers are needed.
  document.addEventListener("error", function (ev) {
    var img = ev.target;
    if (!img || img.tagName !== "IMG" || !img.hasAttribute("data-photo")) return;
    var tile = document.createElement("span");
    tile.innerHTML = String(ui.photoTile({ alt: img.alt + " (photo not available yet)" }, img.className.replace("photo-img", "")));
    img.replaceWith(tile.firstChild);
  }, true);

  function photoList(e) {
    if (!e.photos.length) return html`<p class="muted">No photos attached.</p>`;
    return html`<ul role="list" class="photo-grid">${e.photos.map(function (p) {
      // Click the photo to open the full-size copy in a new tab.
      return html`<li><a href="/media/${p.id}" target="_blank" rel="noopener" aria-label="Open full-size photo">${photoImg(p, "photo-grid__tile", false)}</a>
        <span class="small">${p.caption || p.alt}</span>
        ${p.showsPeople ? html`<span class="small ${p.hasConsent ? "muted" : ""}">${p.hasConsent ? "Shows people · consent recorded" : "Shows people · no consent recorded"}</span>` : ""}
        ${p.bytes ? html`<span class="small muted">${Math.round(p.bytes / 1024)} KB after compression</span>` : ""}
        ${p.withdrawn ? html`<span class="small"><b>Withdrawn from the public site</b>${p.withdrawnAt ? " " + localDay(p.withdrawnAt) : ""}${p.withdrawnReason ? ": " + p.withdrawnReason : ""}</span>`
          : p.consentWithdrawn ? html`<span class="small"><b>Off the public site:</b> a person in it withdrew consent</span>`
          : html`${withdrawButton("photo", p.id, "Withdraw Photo")}${withdrawBox("photo", p.id, "this photo")}`}</li>`;
    })}</ul>`;
  }

  function drawerBody(e) {
    var hasChild = e.people.some(function (c) { return c.isMinor; });
    return html`
      <div class="entry__badges">${typeBadge(e)}${pillarBadge(e)}${statusBadge(e)}</div>
      ${changeNotice(e)}
      <dl class="dl">
        <dt>Project or business</dt><dd>${e.project}</dd>
        <dt>Recorded by</dt><dd>${e.recordedBy}</dd>
        <dt>Date</dt><dd>${ui.date(e.date)}</dd>
        <dt>Entry</dt><dd>${shortId(e.id)} · version ${e.version}</dd>
        ${e.metrics.map(function (m) { return html`<dt>${m.name}</dt><dd>${metricValue(m)}</dd>`; })}
      </dl>

      <section aria-labelledby="d-note"><h3 class="sub-title" id="d-note">${e.type === "Success story" ? "The Story" : "Note From the Field"}</h3>
        <p class="message">${e.notes || "No note."}</p></section>

      ${voiceSection(e)}

      <section aria-labelledby="d-photos"><h3 class="sub-title" id="d-photos">Photos (${e.photos.length})</h3><div data-photos-list>${photoList(e)}</div></section>

      <section aria-labelledby="d-consent">
        <h3 class="sub-title" id="d-consent">Consent</h3>
        ${hasChild ? html`<p class="notice notice--warning">${icon("shield")}<span>A child appears in this entry. It can only be published with a guardian's consent, and the child's name is never shown publicly.</span></p>` : ""}
        <div data-people-list>${peopleList(e)}</div>
      </section>

      <section aria-labelledby="d-place">
        <h3 class="sub-title" id="d-place">Location</h3>
        <p class="gps">${icon("mapPin", { size: 18 })}<span><b>${place(e)}</b><br>
          <span class="small">GPS ${e.lat.toFixed(4)}, ${e.lng.toFixed(4)}</span></span></p>
      </section>

      ${e.status !== "pending" ? html`<section aria-labelledby="d-review">
        <h3 class="sub-title" id="d-review">Review</h3>
        <p>${e.status === "approved" ? "Approved" : "Rejected"} by ${e.reviewedBy}${e.reviewedAt ? ", " + ui.date(e.reviewedAt.slice(0, 10)) : ""}.</p>
        ${e.reviewNotes ? html`<p class="notice notice--danger">${icon("xCircle")}<span><b>Reason sent to ${e.recordedBy}:</b> ${e.reviewNotes}</span></p>` : ""}
      </section>` : ""}

      <p class="small" role="alert" data-error hidden></p>

      <div class="reject-box" data-reject-box hidden>
        <label class="field__label" for="reject-reason">${e.status === "approved" ? "Why is this approval being undone? (sent to " + e.recordedBy + ")" : "Reason for rejecting (sent to " + e.recordedBy + ")"}</label>
        <textarea class="textarea" id="reject-reason" rows="3" maxlength="2000" placeholder="What needs fixing, and how…" aria-describedby="reject-hint"></textarea>
        <span class="field__hint" id="reject-hint">Required. Be specific so the entry can be fixed in the field.</span>
      </div>`;
  }

  function drawerFoot(e) {
    /* Approved by mistake: "Undo Approval" reuses the reject reason box below and sends it to
       /unapprove, which marks the entry Rejected. Public totals, photos and map counts only read
       approved entries, so it comes off the site at once. Same roles as approving. */
    if (hasConflict(e) && e.status !== "pending") return html`
      <button type="button" class="btn btn--compact btn--outline" data-dlg-close>Close</button>
      <a class="btn btn--compact btn--forest" href="#/field-review/${e.id}/conflict">${icon("conflict", { size: 16 })}Review the Phone's Fix</a>`;
    if (e.status === "approved") return html`
      <button type="button" class="btn btn--compact btn--outline" data-dlg-close>Close</button>
      <span data-reject-start>${A.gatedButton("approve", { label: "Undo Approval", icon: "xCircle", cls: "btn--compact btn--outline btn--danger-outline", attrs: "data-reject" })}</span>
      <span data-reject-confirm hidden>
        <button type="button" class="btn btn--compact btn--ghost" data-reject-cancel>Cancel</button>
        <span class="tip-wrap"><button type="button" class="btn btn--compact btn--danger" data-reject-send aria-disabled="true" aria-describedby="tip-reason">${icon("xCircle", { size: 18 })}Confirm: Reject Report</button><span class="tip tip--end" role="tooltip" id="tip-reason">Add a reason first.</span></span>
      </span>`;
    if (e.status !== "pending") return html`<button type="button" class="btn btn--compact btn--outline" data-dlg-close>Close</button>`;
    if (hasConflict(e)) return html`<a class="btn btn--compact btn--forest" href="#/field-review/${e.id}/conflict">${icon("conflict", { size: 16 })}Choose a Version First</a>`;
    return html`
      <span data-reject-start>${A.gatedButton("approve", { label: "Reject", icon: "xCircle", cls: "btn--compact btn--outline btn--danger-outline", attrs: "data-reject" })}</span>
      <span data-reject-confirm hidden>
        <button type="button" class="btn btn--compact btn--ghost" data-reject-cancel>Cancel</button>
        <span class="tip-wrap"><button type="button" class="btn btn--compact btn--danger" data-reject-send aria-disabled="true" aria-describedby="tip-reason">${icon("xCircle", { size: 18 })}Confirm Reject</button><span class="tip tip--end" role="tooltip" id="tip-reason">Add a reason first.</span></span>
      </span>
      ${A.gatedButton("approve", { label: "Approve", icon: "check", cls: "btn--compact btn--primary", attrs: "data-approve", tipEnd: true })}`;
  }

  // Send a review decision, then close the drawer and reload the list and sidebar badge.
  function decide(dlg, button, path, body, done) {
    var error = dlg.querySelector("[data-error]");
    button.setAttribute("aria-busy", "true");
    error.hidden = true;
    SRCA.api.post(API + "/" + path, body).then(function () {
      invalidate();
      dlg.close();
      A.toast(done);
      A.reloadShell();
    }, function (err) {
      button.removeAttribute("aria-busy");
      error.textContent = err.message;
      error.hidden = false;
      // Someone else reviewed it first: refresh so the list shows the real state.
      if (err.status === 409) invalidate();
    });
  }

  /* Send a withdrawal, then redraw the drawer's photo and consent lists in place (the drawer
     stays open: a reviewer may be withdrawing several things). The cached entry is updated
     too, and the list is reloaded in the background so the card badges catch up. */
  function withdraw(dlg, button, e, key) {
    var kind = key.split(":")[0], id = key.slice(kind.length + 1);
    var box = dlg.querySelector('[data-withdraw-box="' + key + '"]');
    var reason = box.querySelector("textarea").value.trim();
    var error = dlg.querySelector("[data-error]");
    if (!reason) { box.querySelector("textarea").focus(); A.toast("Add a short reason first.", "warning"); return; }
    button.setAttribute("aria-busy", "true");
    error.hidden = true;
    var path = API + "/" + e.id + (kind === "photo" ? "/photos/" : "/consents/") + id + "/withdraw";
    SRCA.api.post(path, { reason: reason }).then(function () {
      var now = new Date().toISOString().slice(0, 19);
      if (kind === "photo") {
        e.photos.forEach(function (p) { if (p.id === id) { p.withdrawn = true; p.withdrawnAt = now; p.withdrawnReason = reason; } });
      } else {
        e.people.forEach(function (c) { if (String(c.id) === id) { c.withdrawn = true; c.withdrawnAt = now; } });
        // Photos that showed this person are now hidden by the public view; reload to mark them.
        invalidate();
      }
      dlg.querySelector("[data-photos-list]").innerHTML = String(photoList(e));
      dlg.querySelector("[data-people-list]").innerHTML = String(peopleList(e));
      A.toast(kind === "photo" ? "Photo withdrawn. It's off the public site." : "Consent withdrawn. Everything it covered is off the public site.", "xCircle");
    }, function (err) {
      button.removeAttribute("aria-busy");
      error.textContent = err.message;
      error.hidden = false;
      if (err.status === 409) invalidate();
    });
  }

  function openDrawer(e, tab) {
    A.openDialog({
      drawer: true,
      title: e.project + " · " + e.type,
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
          if (!t || t.getAttribute("aria-disabled") === "true" || t.getAttribute("aria-busy") === "true") return;
          if (t.hasAttribute("data-withdraw-start")) {
            var startKey = t.getAttribute("data-withdraw-start");
            var box0 = dlg.querySelector('[data-withdraw-box="' + startKey + '"]');
            box0.hidden = false; t.hidden = true;
            box0.querySelector("textarea").focus();
            return;
          } else if (t.hasAttribute("data-withdraw-cancel")) {
            var cancelKey = t.getAttribute("data-withdraw-cancel");
            dlg.querySelector('[data-withdraw-box="' + cancelKey + '"]').hidden = true;
            var startBtn = dlg.querySelector('[data-withdraw-start="' + cancelKey + '"]');
            startBtn.hidden = false; startBtn.focus();
            return;
          } else if (t.hasAttribute("data-withdraw-send")) {
            withdraw(dlg, t, e, t.getAttribute("data-withdraw-send"));
            return;
          }
          if (t.hasAttribute("data-save-transcript")) {
            saveTranscript(dlg, t, t.getAttribute("data-save-transcript"));
          } else if (t.hasAttribute("data-approve")) {
            decide(dlg, t, e.id + "/approve", {}, "Approved. It now counts toward the published results.");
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
            if (e.status === "approved") {
              decide(dlg, t, e.id + "/unapprove", { reason: reason.value.trim() }, "Approval undone. The report is rejected and off the public results.");
            } else {
              decide(dlg, t, e.id + "/reject", { reason: reason.value.trim() }, "Rejected. Your reason was saved for " + e.recordedBy + ".");
            }
          }
        });
        // "Confirm Reject" only becomes active once a reason is typed.
        if (reason) reason.addEventListener("input", function () {
          if (reason.value.trim()) send.removeAttribute("aria-disabled"); else send.setAttribute("aria-disabled", "true");
        });
      },
    });
  }

  function exportCsv(button) {
    if (button.getAttribute("aria-busy") === "true") return;
    button.setAttribute("aria-busy", "true");
    SRCA.api.download(API + "/export.csv").then(function () {
      A.toast("Field entries downloaded. The export was recorded in the audit log.", "download");
    }, function (err) { A.toast(err.message, "warning"); })
      .then(function () { button.removeAttribute("aria-busy"); });
  }

  function loadingState() {
    if (loadError) return html`<div class="card empty">${icon("warning", { size: 28 })}<p><b>Couldn't load field entries.</b> ${loadError}</p>
      <button type="button" class="btn btn--compact btn--outline" data-retry>Try Again</button></div>`;
    return html`<div class="card empty" aria-busy="true">${icon("clock", { size: 28 })}<p>Loading field entries…</p></div>`;
  }

  /* ---------- List (+ drawer) ---------- */
  A.register("field-review", {
    title: function (ctx) { return ctx.params.id ? "Entry " + shortId(ctx.params.id) + " · Field Review" : "Field Review"; },
    render: function (ctx) {
      var tab = ctx.query.get("tab") || "pending";
      var current = TABS.filter(function (t) { return t.key === tab; })[0] || TABS[0];
      var entries = cache || [];
      // Conflicts first (they block approval), then newest first (the server's order).
      var list = entries.filter(current.test).sort(function (a, b) { return hasConflict(b) - hasConflict(a); });
      return html`
        <div class="page-head">
          <div><h1 class="page-title">Field Review</h1>
            <p class="page-sub">Entries from the field app. Only approved entries count toward published results.</p></div>
          <div class="page-actions">${A.gatedButton("export", { label: "Export CSV", icon: "download", cls: "btn--compact btn--outline", attrs: "data-export", tipEnd: true })}</div>
        </div>
        <nav class="tabs" aria-label="Review status">
          ${TABS.map(function (t) {
            return html`<a href="#/field-review${t.key === "pending" ? "" : "?tab=" + t.key}" ${t.key === current.key ? ui.raw('aria-current="page"') : ""}>
              ${t.label} <span class="count">${cache ? entries.filter(t.test).length : "–"}</span></a>`;
          })}
        </nav>
        ${!cache ? loadingState()
          : list.length ? html`<div class="entries">${list.map(function (e) { return entryCard(e, current.key); })}</div>`
          : html`<div class="card empty">${icon("checkCircle", { size: 28 })}<p><b>Nothing here.</b> ${current.key === "pending" ? "All caught up." : "No entries yet."}</p></div>`}`;
    },
    mount: function (page, ctx) {
      var tab = ctx.query.get("tab") || "pending";
      load();
      var exp = page.querySelector("[data-export]");
      if (exp) exp.addEventListener("click", function () { exportCsv(exp); });
      var retry = page.querySelector("[data-retry]");
      if (retry) retry.addEventListener("click", function () { loadError = null; invalidate(); A.refresh(); });
      if (!cache) return;
      if (ctx.params.id) {
        var e = find(ctx.params.id);
        if (e) openDrawer(e, tab);
        else A.toast("That entry wasn't found. It may have been removed.", "warning");
      } else if (returnFocusTo) {
        var back = page.querySelector('[data-open="' + returnFocusTo + '"]');
        returnFocusTo = null;
        if (back) back.focus();
      }
    },
  });

  /* ---------- Sync conflict ----------
     The server kept one version (the "current" row) and saved the phone's competing edit
     whole in field_entry_revisions. Staff compare them here and keep one; nothing is lost,
     because the version not kept is written to the audit log. */
  function versionRows(e, revision) {
    var p = revision.proposed || {};
    var rows = [];
    var proposedMetrics = p.metrics || {};
    var names = e.metrics.map(function (m) { return m.name; });
    Object.keys(proposedMetrics).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    names.forEach(function (n) {
      var cur = e.metrics.filter(function (m) { return m.name === n; })[0];
      var hasNew = Object.prototype.hasOwnProperty.call(proposedMetrics, n);
      var unit = cur ? cur.unit : "";
      rows.push({
        label: n,
        a: cur ? metricValue(cur) : "Not recorded",
        b: hasNew ? metricValue({ value: proposedMetrics[n], unit: unit }) : (cur ? metricValue(cur) : "Not recorded"),
      });
    });
    rows.push({ label: "Date", a: ui.date(e.date), b: p.entry_date ? ui.date(p.entry_date) : ui.date(e.date) });
    rows.push({ label: "Note", a: e.notes || "No note.", b: p.notes != null ? p.notes : (e.notes || "No note.") });
    return rows;
  }

  A.register("field-conflict", {
    title: "Resolve conflict",
    render: function (ctx) {
      var back = A.backLink("#/field-review", "Field Review");
      if (!cache) return html`${back}<h1 class="page-title">Two Versions of This Entry</h1>${loadingState()}`;
      var e = find(ctx.params.id);
      if (!e || !hasConflict(e)) return html`${back}<h1 class="page-title">No Conflict Here</h1><p class="page-sub">This entry has only one version, or someone already chose.</p>`;
      var revision = e.revisions[0];
      var rows = versionRows(e, revision);
      var changed = rows.filter(function (r) { return String(r.a) !== String(r.b); }).length;

      function version(side, title, who) {
        return html`<section class="card version" aria-labelledby="v-${side}">
          <div class="card__head"><div>
            <h2 class="card__title" id="v-${side}">${title}</h2>
            <p class="small muted">${who}</p>
          </div></div>
          <dl class="compare">
            ${rows.map(function (r) {
              var diff = String(r.a) !== String(r.b);
              return html`<div class="compare__row ${diff ? "is-changed" : ""}">
                <dt>${r.label}${diff ? html` <span class="changed-tag">${icon("conflict", { size: 14 })}Different</span>` : ""}</dt>
                <dd>${side === "current" ? r.a : r.b}</dd>
              </div>`;
            })}
          </dl>
          ${A.gatedButton("approve", { label: "Keep This Version", icon: "check", cls: "btn--compact " + (side === "proposed" ? "btn--forest" : "btn--outline"), attrs: 'data-keep="' + side + '"' })}
        </section>`;
      }

      return html`
        <div class="page-head"><div>
          ${back}
          <h1 class="page-title">Two Versions of This Entry</h1>
          <p class="page-sub">Entry ${shortId(e.id)} · ${e.project} · ${e.type}, ${ui.date(e.date)}</p>
        </div></div>
        <div class="notice notice--warning conflict-note">${icon("conflict")}<span>${e.status === "pending"
          ? html`<b>${revision.submittedBy} edited this entry on a phone while offline, but it had already been changed by the time the phone synced.</b>`
          : html`<b>${revision.submittedBy} sent a fix from the phone after this report was already ${e.status}.</b> ${e.status === "approved" ? "Keeping the phone version updates the published results right away." : "Keeping the phone version updates the report; it stays rejected."}`}
          ${ui.plural(changed, "field differs", "fields differ")}, marked "Different". Nothing is deleted until you choose, and the version you don't keep is saved in the audit log.</span></div>
        <p class="small" role="alert" data-error hidden></p>
        <div class="versions">
          ${version("current", "Saved Version", "Version " + e.version + " · recorded by " + e.recordedBy + (e.status === "rejected" ? " · rejected, so not counted" : e.status === "approved" ? " · the one counted now" : " · the one in review now"))}
          ${version("proposed", "Phone Version", revision.submittedBy + " · " + ui.date(revision.submittedAt.slice(0, 10)) + " · edited offline from version " + revision.baseVersion)}
        </div>`;
    },
    mount: function (page, ctx) {
      load();
      var e = find(ctx.params.id);
      var error = page.querySelector("[data-error]");
      page.querySelectorAll("[data-keep]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (b.getAttribute("aria-disabled") === "true" || b.getAttribute("aria-busy") === "true" || !e) return;
          b.setAttribute("aria-busy", "true");
          error.hidden = true;
          var keep = b.dataset.keep;
          SRCA.api.post(API + "/" + e.id + "/revisions/" + e.revisions[0].id + "/resolve", { keep: keep }).then(function () {
            invalidate();
            A.toast((keep === "proposed" ? "Kept the phone version." : "Kept the saved version.") + (e.status === "pending" ? " The entry is ready to review." : ""));
            location.hash = "#/field-review/" + e.id;
            A.reloadShell();
          }, function (err) {
            b.removeAttribute("aria-busy");
            error.textContent = err.message;
            error.hidden = false;
            if (err.status === 409) invalidate();
          });
        });
      });
    },
  });
})();
