/*
  Content: edit the public website's text.

  - #/content         every editable page and its state (site text / draft / published)
  - #/content/<key>   editor: the page's text grouped by section, a preview of the real page,
                      and version history in a side panel

  Live data: /api/admin/content (routes/admin-content.js). Which text is editable is decided on
  the server (lib/content-fields.js), so this screen just draws the form it's given.

  How saving works: "Save Draft" stores a new numbered version (not live). "Publish" makes the
  newest version live on the public site. Old versions are kept and can be restored as a new
  draft, so nothing is ever overwritten.

  Photos: photo fields show the current photo with a "Change Photo" button, which opens the
  photo picker (js/photo-picker.js): SR&C's built-in photos, photos staff uploaded, or upload a
  new one (with the people/consent questions). The choice is saved with the text, as a draft.

  Not editable here on purpose: results numbers (they come from approved field entries) and
  link addresses.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin;
  var API = "/api/admin/content";

  var list = { pages: null, error: null, loading: false };
  // The page being edited. `values` keeps what's typed, so a redraw never loses it.
  var ed = { key: null, data: null, values: null, error: null, loading: false, dirty: false, previewVersion: null };

  function today() { return (A.shell() && A.shell().today) || new Date().toISOString().slice(0, 10); }
  function when(iso) { return iso ? ui.when(iso, today()) : "—"; }

  var STATE = {
    "default": ["Site text · not edited", "info", "badge--outline"],
    draft: ["Draft · not live yet", "edit", "badge--outline"],
    changes: ["Unpublished changes", "clock", "badge--warning"],
    published: ["Published", "checkCircle", "badge--success"],
  };
  function stateBadge(state) {
    var m = STATE[state] || STATE["default"];
    return html`<span class="badge ${m[2]}">${icon(m[1], { size: 15 })}${m[0]}</span>`;
  }

  /* ---------- Leaving with unsaved changes ---------- */
  window.addEventListener("beforeunload", function (e) {
    if (ed.dirty) { e.preventDefault(); e.returnValue = ""; }
  });
  // In-app links (sidebar, back link, sign out): ask first. Captured early so the app's own
  // link handlers don't run if the user chooses to stay.
  document.addEventListener("click", function (e) {
    if (!ed.dirty) return;
    var a = e.target.closest("a[href]");
    if (!a || a.target === "_blank" || a.closest("dialog")) return;
    if (window.confirm("Leave without saving? Your changes to this page will be lost.")) { ed.dirty = false; ed.values = null; }
    else { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  /* ================= Pages list ================= */
  function loadList() {
    if (list.loading || list.pages) return;
    list.loading = true;
    SRCA.api.get(API).then(function (d) { list.pages = d.pages; list.error = null; },
      function (err) { if (err.status !== 401) list.error = err.message; })
      .then(function () { list.loading = false; if (ui.parseHash().path === "content") A.refresh(); });
  }

  function loading(what, error) {
    if (error) return html`<section class="card empty">${icon("warning", { size: 28 })}<p><b>Couldn't load ${what}.</b> ${error}</p>
      <button type="button" class="btn btn--compact btn--outline" data-retry>Try Again</button></section>`;
    return html`<section class="card empty" aria-busy="true">${icon("clock", { size: 28 })}<p>Loading ${what}…</p></section>`;
  }

  A.register("content", {
    title: "Website Content",
    render: function (ctx) {
      var canEdit = ctx.can("edit");
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">Website Content</h1>
          <p class="page-sub">The public website's text. Editors and Admins can change it and publish it; results numbers come from approved field entries.</p>
        </div></div>
        ${!list.pages ? loading("the pages", list.error) : html`<section class="card">
          <div class="table-wrap">
            <table class="table">
              <caption class="visually-hidden">Public website pages</caption>
              <thead><tr><th scope="col">Page</th><th scope="col">Last saved</th><th scope="col">Live since</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                ${list.pages.map(function (p) {
                  return html`<tr>
                    <td><a href="#/content/${p.key}">${p.label}</a><div class="small muted">${p.path}</div></td>
                    <td>${p.editedBy ? html`${p.editedBy}<div class="small muted">${when(p.editedAt)}</div>` : html`<span class="muted">Never edited here</span>`}</td>
                    <td class="nowrap">${p.liveSince ? html`${ui.shortDate(p.liveSince)}<div class="small muted">version ${p.liveVersion}</div>` : html`<span class="muted">Site text</span>`}</td>
                    <td class="num"><a class="btn btn--compact btn--ghost" href="#/content/${p.key}" aria-label="${canEdit ? "Edit" : "View"} ${p.label}">${icon(canEdit ? "edit" : "eye", { size: 16 })}${canEdit ? "Edit" : "View"}</a></td>
                  </tr>`;
                })}
              </tbody>
            </table>
          </div>
        </section>`}`;
    },
    mount: function (page) {
      ed.dirty = false; ed.values = null;
      loadList();
      var retry = page.querySelector("[data-retry]");
      if (retry) retry.addEventListener("click", function () { list.error = null; A.refresh(); });
    },
  });

  /* ================= Editor ================= */
  function loadPage(key, force) {
    if (ed.loading || (!force && ed.key === key && ed.data)) return;
    if (ed.key !== key) { ed.key = key; ed.data = null; ed.values = null; ed.dirty = false; ed.error = null; }
    ed.loading = true;
    // The photo library, so photo fields can show their current photo (redraws when it arrives).
    SRCA.photoPicker.load().then(function () { if (ui.parseHash().path === "content/" + key) A.refresh(); }, function () {});
    SRCA.api.get(API + "/" + encodeURIComponent(key)).then(function (d) {
      ed.data = d; ed.error = null;
      if (force || !ed.values) { ed.values = startingValues(d); ed.dirty = false; }
      ed.previewVersion = d.draft ? d.draft.version : d.liveVersion;
    }, function (err) { if (err.status !== 401) ed.error = err.message; })
      .then(function () { ed.loading = false; if (ui.parseHash().path === "content/" + key) A.refresh(); });
  }

  // Default text, then the live edits, then the newer draft (a draft holds every changed field).
  function startingValues(d) {
    var values = {};
    var over = d.draft ? d.draft.fields : d.live;
    d.sections.forEach(function (s) {
      s.fields.forEach(function (f) { values[f.path] = Object.prototype.hasOwnProperty.call(over, f.path) ? over[f.path] : f.value; });
    });
    return values;
  }

  // How each kind of field appears in a text box, and how it's read back.
  function toBox(f, v) { return f.kind === "lines" ? v.join("\n") : f.kind === "paragraphs" ? v.join("\n\n") : v; }
  function fromBox(kind, text) {
    if (kind === "lines") return text.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    if (kind === "paragraphs") return text.split(/\n\s*\n/).map(function (x) { return x.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    return text;
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  var fieldCount = 0;

  // A photo field: the photo in this spot now, its name and description, and buttons to change it.
  function photoFieldHtml(f, value, readonly) {
    var id = "cf-" + (++fieldCount);
    var changed = !same(value, f.value);
    var p = value && value !== "none" ? SRCA.photoPicker.find(value) : null;
    var title = value === "none" ? "No photo" : p ? p.title : value === "default" ? "The site's original photo" : "Loading…";
    return html`<div class="field field--photo" role="group" aria-labelledby="${id}">
      <span class="field__label" id="${id}">${f.label}${changed ? html` <span class="changed-tag">${icon("edit", { size: 13 })}Edited</span>` : ""}</span>
      <div class="photo-field">
        <span class="photo-field__thumb">${p ? html`<img src="${p.thumb}" alt="" loading="lazy" decoding="async">` : icon("image", { size: 28 })}</span>
        <div class="photo-field__info">
          <p class="photo-field__title">${title}</p>
          ${p ? html`<p class="small muted">${p.alt}</p>` : ""}
          ${readonly ? "" : html`<div class="btn-row">
            <button type="button" class="btn btn--compact btn--outline" data-change-photo="${f.path}">${icon("image", { size: 16 })}Change Photo</button>
            ${f.optional && value !== "none" ? html`<button type="button" class="btn btn--compact btn--ghost" data-no-photo="${f.path}">${icon("close", { size: 16 })}No Photo</button>` : ""}
          </div>`}
        </div>
      </div>
      ${f.hint ? html`<span class="field__hint">${f.hint}</span>` : ""}
    </div>`;
  }

  function fieldHtml(f, value, readonly) {
    if (f.kind === "image") return photoFieldHtml(f, value, readonly);
    var id = "cf-" + (++fieldCount);
    var hintId = id + "-hint";
    var changed = !same(value, f.value);
    var hint = [f.hint, f.kind === "lines" ? "One item per line." : f.kind === "paragraphs" ? "Leave a blank line between paragraphs." : "Up to " + f.max + " characters."]
      .filter(Boolean).filter(function (h, i, a) { return a.indexOf(h) === i; }).join(" ");
    var attrs = ui.raw('id="' + id + '" data-path="' + f.path.replace(/"/g, "") + '" data-kind="' + f.kind + '" aria-describedby="' + hintId + '"' + (readonly ? " readonly" : ""));
    var box = f.kind === "line" || f.kind === "email"
      ? html`<input class="input" type="${f.kind === "email" ? "email" : "text"}" maxlength="${f.max}" value="${value}" ${attrs}>`
      : html`<textarea class="textarea" rows="${f.kind === "paragraphs" ? 8 : f.kind === "lines" ? Math.min(12, value.length + 1) : 3}" ${f.kind === "text" ? ui.raw('maxlength="' + f.max + '"') : ""} ${attrs}>${toBox(f, value)}</textarea>`;
    return html`<div class="field">
      <label class="field__label" for="${id}">${f.label}${changed ? html` <span class="changed-tag">${icon("edit", { size: 13 })}Edited</span>` : ""}</label>
      ${box}
      <span class="field__hint" id="${hintId}">${hint}</span>
    </div>`;
  }

  function statusLine(d) {
    var live = d.history.filter(function (h) { return h.version === d.liveVersion; })[0];
    return html`<span class="content-status">${stateBadge(d.state)}
      ${live ? html`<span>Live: version ${live.version}, published ${when(live.publishedAt)} by ${live.publishedBy}.</span>` : html`<span>The live page shows the original site text.</span>`}
      ${d.draft ? html`<span><b>Draft: version ${d.draft.version}</b>, saved ${when(d.draft.savedAt)} by ${d.draft.savedBy}. Not live yet.</span>` : ""}</span>`;
  }

  function previewSrc(d, version) {
    return "/preview/" + encodeURIComponent(d.page.key) + (version ? "?version=" + version : "");
  }

  A.register("content-editor", {
    title: function (ctx) { return ed.data && ed.key === ctx.params.page ? (ctx.can("edit") ? "Edit " : "View ") + ed.data.page.label : "Website Content"; },
    render: function (ctx) {
      var key = ctx.params.page;
      var back = A.backLink("#/content", "Website Content");
      if (ed.key !== key || !ed.data) return html`${back}<h1 class="page-title">Edit Page</h1>${loading("this page", ed.key === key ? ed.error : null)}`;
      var d = ed.data, editable = ctx.can("edit");
      fieldCount = 0;
      return html`
        <div class="page-head">
          <div>${back}
            <h1 class="page-title">${editable ? "Edit" : "View"}: ${d.page.label}</h1>
            <p class="page-sub">${statusLine(d)}</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn--compact btn--ghost" data-history>${icon("clock", { size: 18 })}Version History</button>
            ${A.gatedButton("edit", { label: "Save Draft", icon: "file", cls: "btn--compact btn--outline", attrs: "data-save" })}
            ${A.gatedButton("publish", { label: "Publish", icon: "upload", cls: "btn--compact btn--primary", attrs: "data-publish", tipEnd: true })}
          </div>
        </div>
        <div class="notice notice--danger" role="alert" data-error ${ed.error ? "" : ui.raw("hidden")}>${icon("warning")}<span data-error-text>${ed.error || ""}</span></div>
        <div class="editor">
          <form class="editor__form" data-editor-form novalidate>
            ${d.sections.map(function (s) {
              return html`<fieldset class="card section-form">
                <legend class="card__title">${s.title}</legend>
                ${s.note ? html`<p class="notice notice--info">${icon("info")}<span>${s.note}</span></p>` : ""}
                ${s.fields.map(function (f) { return fieldHtml(f, ed.values[f.path], !editable); })}
              </fieldset>`;
            })}
          </form>
          <div class="editor__preview">
            <p class="sub-title">Preview ${icon("eye", { size: 16 })}</p>
            <div class="preview">
              <div class="preview__bar"><span></span><span></span><span></span><span class="preview__url">${d.page.path}${ed.previewVersion ? " · version " + ed.previewVersion : ""}</span></div>
              <iframe class="preview__frame" src="${previewSrc(d, ed.previewVersion)}" title="Preview of the ${d.page.label} page" loading="lazy"></iframe>
            </div>
            <p class="small muted">Shows the last saved version at phone width. Save a draft to update it.
              <a href="${previewSrc(d, ed.previewVersion)}" target="_blank" rel="noopener">Open full-size preview</a> ·
              <a href="${d.page.path}" target="_blank" rel="noopener">View live page</a></p>
          </div>
        </div>`;
    },
    mount: function (pg, ctx) {
      var key = ctx.params.page;
      loadPage(key);
      var retry = pg.querySelector("[data-retry]");
      if (retry) retry.addEventListener("click", function () { ed.error = null; loadPage(key, true); A.refresh(); });
      if (!ed.data || ed.key !== key) return;

      var form = pg.querySelector("[data-editor-form]");
      form.addEventListener("submit", function (e) { e.preventDefault(); });

      // Photo fields: open the picker, then keep the choice like typed text (saved with the draft).
      var fieldsByPath = {};
      ed.data.sections.forEach(function (s) { s.fields.forEach(function (f) { fieldsByPath[f.path] = f; }); });
      form.addEventListener("click", function (e) {
        var change = e.target.closest("[data-change-photo]"), none = e.target.closest("[data-no-photo]");
        if (none) { ed.values[none.dataset.noPhoto] = "none"; ed.dirty = true; A.refresh(); return; }
        if (!change) return;
        var f = fieldsByPath[change.dataset.changePhoto];
        SRCA.photoPicker.open({
          current: ed.values[f.path],
          canUpload: ctx.can("edit"),
          canDelete: ctx.role === "admin",
          onPick: function (photo) {
            ed.values[f.path] = photo.ref;
            // The page's own description box for this photo (if it has one) takes the new
            // photo's description, so screen readers don't describe the old photo.
            if (f.altPath && Object.prototype.hasOwnProperty.call(ed.values, f.altPath)) ed.values[f.altPath] = photo.alt;
            ed.dirty = true;
            A.refresh();
            A.toast("Photo chosen. Save a draft to see it in the preview.", "image");
          },
        });
      });
      // Keep typed text in memory as it changes (survives redraws) and mark the page unsaved.
      form.addEventListener("input", function (e) {
        var box = e.target.closest("[data-path]");
        if (!box) return;
        ed.values[box.dataset.path] = fromBox(box.dataset.kind, box.value);
        ed.dirty = true;
      });

      var errorBox = pg.querySelector("[data-error]");
      function showError(msg) {
        ed.error = msg;
        errorBox.querySelector("[data-error-text]").textContent = msg;
        errorBox.hidden = false;
        errorBox.scrollIntoView({ block: "nearest" });
      }

      // Every field is sent; the server keeps only those that differ from the site text.
      function save() {
        return SRCA.api.post(API + "/" + encodeURIComponent(key) + "/drafts", { fields: ed.values, baseVersion: ed.data.latestVersion })
          .then(function (r) { ed.dirty = false; return r.version; });
      }
      function busy(button, on) { if (on) button.setAttribute("aria-busy", "true"); else button.removeAttribute("aria-busy"); }
      function reload() { list.pages = null; ed.error = null; loadPage(key, true); }

      var saveBtn = pg.querySelector("[data-save]");
      if (saveBtn && !saveBtn.hasAttribute("aria-disabled")) saveBtn.addEventListener("click", function () {
        if (saveBtn.getAttribute("aria-busy") === "true") return;
        if (!ed.dirty) { A.toast("No changes to save.", "info"); return; }
        busy(saveBtn, true);
        save().then(function (v) {
          A.toast("Draft saved as version " + v + ". It isn't live until you publish it.", "file");
          reload();
        }, function (err) { showError(err.message); })
          .then(function () { busy(saveBtn, false); });
      });

      var pubBtn = pg.querySelector("[data-publish]");
      if (pubBtn && !pubBtn.hasAttribute("aria-disabled")) pubBtn.addEventListener("click", function () {
        if (pubBtn.getAttribute("aria-busy") === "true") return;
        var d = ed.data;
        if (!ed.dirty && !d.draft) { A.toast("Nothing new to publish: the live page already shows this text.", "info"); return; }
        if (!window.confirm("Publish " + d.page.label + " to the live website now?")) return;
        busy(pubBtn, true);
        // Unsaved typing is saved as a new version first, then that version goes live.
        (ed.dirty ? save() : Promise.resolve(d.draft.version)).then(function (version) {
          return SRCA.api.post(API + "/" + encodeURIComponent(key) + "/publish", { version: version });
        }).then(function () {
          A.toast(d.page.label + " is live. Visitors see the new text now.", "upload");
          reload();
        }, function (err) { showError(err.message); })
          .then(function () { busy(pubBtn, false); });
      });

      pg.querySelector("[data-history]").addEventListener("click", function () { openHistory(key); });
    },
  });

  /* ---------- Version history ---------- */
  var VSTATE = {
    Published: ["Live now", "badge--success", "checkCircle"],
    Draft: ["Draft", "badge--warning", "edit"],
    Submitted: ["Draft", "badge--warning", "edit"],
    Archived: ["Earlier version", "badge--outline", "clock"],
  };

  function openHistory(key) {
    var d = ed.data;
    A.openDialog({
      drawer: true,
      title: "Version History · " + d.page.label,
      body: html`
        <p class="muted small">Preview any saved version. Restore as draft to edit it, or restore and publish to put it back on the website.</p>
        ${d.history.length ? html`<ol class="versions-list" role="list">
          ${d.history.map(function (v) {
            // Only the newest draft is "the" draft; older ones were replaced by a later save.
            var s = !v.usable ? ["Older format · not used by the site", "badge--outline", "info"]
              : v.status === "Draft" && v.version !== d.latestVersion ? ["Earlier draft", "badge--outline", "clock"]
              : VSTATE[v.status] || VSTATE.Archived;
            return html`<li class="versions-list__item">
              <div class="versions-list__top"><b>Version ${v.version}</b><span class="badge ${s[1]}">${icon(s[2], { size: 15 })}${s[0]}</span></div>
              <p class="small muted">Saved by ${v.savedBy} · ${when(v.savedAt)}${v.publishedAt ? html`<br>Published by ${v.publishedBy} · ${when(v.publishedAt)}` : ""}</p>
              ${v.usable ? html`<div class="btn-row">
                <a class="btn btn--compact btn--ghost" href="${previewSrc(d, v.version)}" target="_blank" rel="noopener">${icon("eye", { size: 16 })}Preview</a>
                ${v.version !== d.latestVersion ? A.gatedButton("edit", { label: "Restore as draft", icon: "refresh", cls: "btn--compact btn--outline", attrs: 'data-restore="' + v.version + '"' }) : ""}
                ${v.version !== d.latestVersion && v.status !== "Published" ? A.gatedButton("publish", { label: "Restore and publish", cls: "btn--compact btn--primary", attrs: 'data-restore="' + v.version + '" data-restore-live' }) : ""}
              </div>` : ""}
            </li>`;
          })}
        </ol>` : html`<p>No versions yet. The live page shows the original site text.</p>`}
        <p class="small" role="status" data-restore-status></p>`,
      mount: function (dlg) {
        dlg.addEventListener("click", function (e) {
          var t = e.target.closest("[data-restore]");
          if (!t || t.getAttribute("aria-disabled") === "true" || t.getAttribute("aria-busy") === "true") return;
          const publish = t.hasAttribute("data-restore-live");
          if (publish && !window.confirm("Publish version " + t.dataset.restore + " of " + d.page.label + " to the website?" +
            (ed.dirty ? " This also replaces unsaved edits." : ""))) return;
          if (!publish && ed.dirty && !window.confirm("Restoring replaces unsaved edits. Continue?")) return;
          const status = dlg.querySelector("[data-restore-status]");
          status.textContent = publish ? "Restoring and publishing…" : "Restoring draft…";
          const actions = [...dlg.querySelectorAll("[data-restore]")];
          actions.forEach(button => { button.disabled = true; });
          t.setAttribute("aria-busy", "true");
          SRCA.api.post(API + "/" + encodeURIComponent(key) + "/versions/" + t.dataset.restore + "/restore", { baseVersion: d.latestVersion, publish })
            .then(function (r) {
              dlg.close();
              const result = "Version " + t.dataset.restore + (r.published ? " restored to the live site." : " restored as draft " + r.version + ".");
              A.toast(result + (r.removedPhotos ? " Unavailable photos were replaced with their defaults." : ""), "refresh");
              list.pages = null; ed.dirty = false; loadPage(key, true);
            }, function (err) {
              actions.forEach(button => { button.disabled = false; });
              t.removeAttribute("aria-busy");
              status.textContent = err.message;
            });
        });
      },
    });
  }
})();
