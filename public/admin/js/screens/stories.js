/*
  Stories & photos: the consent library.

  Why this screen exists: SR&C publishes photos of real people, sometimes children.
  Every photo carries a consent record, and the rules are visible at a glance:
  - Consent recorded (who, when)       → can be published
  - Guardian consent (child)           → can be published; the child's name never is
  - Missing consent                    → blocked from publishing
  - Withdrawn                          → taken down; the record stays for the audit log

  - #/stories           grid + upload area (shows the automatic compression)
  - #/stories/ST-03     one photo: consent record, where it's used, withdraw
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, D = A.data, M = window.SRCA_MOCK;

  var FILTERS = [
    { key: "", label: "All" },
    { key: "recorded", label: "Consent recorded" },
    { key: "guardian", label: "Guardian consent" },
    { key: "missing", label: "Missing consent" },
    { key: "withdrawn", label: "Withdrawn" },
    { key: "none", label: "No people shown" },
  ];
  function story(id) { return M.stories.filter(function (s) { return s.id === id; })[0]; }
  function kb(mb) { return Math.round(mb * 1000) + " KB"; }

  // Compression is what makes photos affordable to upload from the field and fast to load
  // on the public site. Shown here so staff can see it happening.
  function uploadArea(ctx) {
    if (!ctx.can("edit")) {
      return html`<section class="card upload upload--locked" aria-labelledby="up-title">
        <h2 class="card__title" id="up-title">Add Photos</h2>
        <p class="readonly-line">${icon("lock", { size: 16 })}${A.reasonFor("edit")}</p></section>`;
    }
    return html`<section class="card upload" aria-labelledby="up-title">
      <div class="card__head"><h2 class="card__title" id="up-title">Add Photos</h2><span class="small muted">JPG or PNG, any size</span></div>
      <label class="dropzone" for="photo-input">
        ${icon("upload", { size: 28 })}
        <span><b>Choose photos</b> or drop them here</span>
        <span class="small muted">Each photo is resized to 1600 px and compressed automatically. Record consent before publishing.</span>
      </label>
      <input class="visually-hidden" id="photo-input" type="file" accept="image/*" multiple data-photo-input>
      <ul role="list" class="upload-list" data-upload-list aria-live="polite">
        <li>${icon("checkCircle", { size: 18 })}<span><b>IMG_2041.jpg</b> <span class="muted">(sample)</span></span><span class="upload-list__size">2.4 MB → 180 KB, resized</span></li>
      </ul>
    </section>`;
  }

  /* ================= Grid ================= */
  A.register("stories", {
    title: function (ctx) { var s = ctx.params.id && story(ctx.params.id); return s ? s.title : "Stories & Photos"; },
    render: function (ctx) {
      if (ctx.params.id) return detail(ctx);
      var f = ctx.query.get("consent") || "";
      var list = M.stories.filter(function (s) { return !f || s.consent === f; });
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">Stories &amp; Photos</h1>
          <p class="page-sub">Every photo with its consent record. Photos with missing or withdrawn consent can't be published.</p>
        </div></div>

        ${uploadArea(ctx)}

        <div class="chips" role="group" aria-label="Filter by consent" style="margin:20px 0 16px">
          <span class="chips__label">Consent:</span>
          ${FILTERS.map(function (x) {
            var n = M.stories.filter(function (s) { return !x.key || s.consent === x.key; }).length;
            return html`<a class="chip" href="${A.hrefWith({ consent: x.key || null })}" ${x.key === f ? ui.raw('aria-current="true"') : ""}>${x.label} (${n})</a>`;
          })}
        </div>

        ${list.length ? html`<ul role="list" class="story-grid">${list.map(function (s) {
          return html`<li class="card story-card ${s.consent === "missing" || s.consent === "withdrawn" ? "is-blocked" : ""}">
            <a class="story-card__link" href="#/stories/${s.id}">
              ${ui.photoTile({ kind: s.kind, alt: s.alt }, "story-card__tile")}
              <span class="story-card__title">${s.title}</span>
            </a>
            <p class="small muted">${s.id} · ${D.place(s.place)}</p>
            ${A.badges.storyConsent(s)}
            ${s.usedOn ? html`<p class="small used-on">${icon("external", { size: 14 })}Used on ${s.usedOn}</p>` : ""}
          </li>`;
        })}</ul>` : html`<div class="card empty">${icon("image", { size: 28 })}<p>No photos with this consent state.</p></div>`}`;
    },
    mount: function (page, ctx) {
      if (ctx.params.id) return mountDetail(page, ctx);
      var input = page.querySelector("[data-photo-input]");
      if (!input) return;
      // Demo only: estimate the compressed size locally. Nothing is uploaded.
      input.addEventListener("change", function () {
        var list = page.querySelector("[data-upload-list]");
        Array.prototype.forEach.call(input.files, function (f) {
          var mb = f.size / 1048576;
          var after = Math.min(190, Math.max(60, Math.round(mb * 70)));
          var li = document.createElement("li");
          li.innerHTML = String(html`${icon("checkCircle", { size: 18 })}<span><b>${f.name}</b></span><span class="upload-list__size">${mb.toFixed(1)} MB → ${after} KB, resized</span>`);
          list.prepend(li);
        });
        A.toast("Compressed on this computer. Prototype: nothing was uploaded.", "image");
      });
    },
  });

  /* ================= Detail ================= */
  function detail(ctx) {
    var s = story(ctx.params.id);
    if (!s) return html`${A.backLink("#/stories", "Stories & Photos")}<h1 class="page-title">Photo Not Found</h1>`;
    var entry = s.entryId ? D.entry(s.entryId) : null;
    var canWithdraw = s.consent === "recorded" || s.consent === "guardian" || s.consent === "none";
    return html`
      <div class="page-head"><div>
        ${A.backLink("#/stories", "Stories & Photos")}
        <h1 class="page-title">${s.title}</h1>
        <p class="page-sub">${s.id} · ${D.place(s.place)}</p>
      </div>
      <div class="page-actions">${canWithdraw ? A.gatedButton("edit", { label: "Withdraw From Public Site", icon: "xCircle", cls: "btn--compact btn--danger-outline", attrs: "data-withdraw", tipEnd: true }) : ""}</div></div>

      ${s.consent === "missing" ? html`<p class="notice notice--danger" style="margin-bottom:20px">${icon("warning")}<span><b>Blocked from publishing.</b> People are shown but no consent is recorded. Ask the field officer to record consent, or use a photo without people.</span></p>` : ""}
      ${s.consent === "withdrawn" ? html`<p class="notice" style="margin-bottom:20px">${icon("xCircle")}<span><b>Withdrawn by ${D.user(s.withdrawn.by).name}, ${ui.when(s.withdrawn.at, M.meta.today)}.</b> ${s.withdrawn.reason} It's off the public site; this record stays for the audit log.</span></p>` : ""}

      <div class="split">
        <div class="stack">
          <section class="card" aria-labelledby="ph-title">
            <h2 class="visually-hidden" id="ph-title">Photo</h2>
            ${ui.photoTile({ kind: s.kind, alt: s.alt }, "story-hero")}
            <p class="small muted" style="margin-top:10px">${s.alt.replace("Placeholder: ", "Shows: ")}</p>
          </section>
          <section class="card" aria-labelledby="cr-title">
            <div class="card__head"><h2 class="card__title" id="cr-title">Consent Record</h2>${A.badges.storyConsent(s)}</div>
            ${s.people.length ? html`<div class="table-wrap"><table class="table">
              <caption class="visually-hidden">People shown in this photo and their consent</caption>
              <thead><tr><th scope="col">Name</th><th scope="col">Relationship</th><th scope="col">Date</th><th scope="col">Recorded by</th></tr></thead>
              <tbody>${s.people.map(function (p) {
                return html`<tr>
                  <td><b>${p.name}</b>${p.child ? html`<div><span class="badge badge--warning">${icon("shield", { size: 14 })}Child: name never published</span></div>` : ""}</td>
                  <td>${p.relationship}</td>
                  <td class="nowrap">${p.date ? ui.date(p.date) : html`<span class="badge badge--danger">${icon("warning", { size: 14 })}None</span>`}</td>
                  <td>${D.staff(p.recordedBy).name}</td>
                </tr>`;
              })}</tbody></table></div>` : html`<p class="muted">No people are shown, so no consent is needed.</p>`}
          </section>
        </div>
        <div class="stack">
          <section class="card" aria-labelledby="info-title">
            <div class="card__head"><h2 class="card__title" id="info-title">Details</h2></div>
            <dl class="dl dl--stack">
              <dt>Used on</dt><dd>${s.usedOn || html`<span class="muted">Not used on the site</span>`}</dd>
              <dt>From field entry</dt><dd>${entry ? html`<a href="#/field-review/${entry.id}${entry.status !== "pending" ? "?tab=" + entry.status : ""}">${entry.id}</a> · ${D.subject(entry)}` : html`<span class="muted">Added by staff</span>`}</dd>
              <dt>File</dt><dd>Compressed ${s.size.before} MB → ${kb(s.size.after)}, 1600 px wide</dd>
            </dl>
          </section>
        </div>
      </div>`;
  }

  function mountDetail(page, ctx) {
    var s = story(ctx.params.id);
    var btn = page.querySelector("[data-withdraw]");
    if (!s || !btn) return;
    btn.addEventListener("click", function () {
      A.openDialog({
        title: "Withdraw This Photo?",
        body: html`<p><b>“${s.title}”</b> will come down from ${s.usedOn ? "the " + s.usedOn.split(":")[0] : "the public site"} within a few minutes.</p>
          <p>The consent record and this decision stay in the audit log. To publish it again later, new consent must be recorded.</p>`,
        foot: html`<button type="button" class="btn btn--compact btn--ghost" data-dlg-close>Cancel</button>
          <button type="button" class="btn btn--compact btn--danger" data-confirm-withdraw>${icon("xCircle", { size: 18 })}Withdraw Photo</button>`,
        mount: function (dlg) {
          dlg.querySelector("[data-confirm-withdraw]").addEventListener("click", function (e) {
            e.currentTarget.setAttribute("aria-busy", "true");
            setTimeout(function () { dlg.close(); A.toast("Photo withdrawn. Prototype: nothing was changed on the site.", "xCircle"); }, 900);
          });
        },
      });
    });
  }
})();
