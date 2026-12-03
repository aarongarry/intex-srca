/*
  Photo picker for the admin Content page: choose a photo for a spot on the public website,
  from SR&C's built-in photos or from photos staff uploaded, or upload a new one.

    SRCA.photoPicker.load()        fetch the library (cached); resolves to { library, uploaded }
    SRCA.photoPicker.find(ref)     a photo from the cached library by its reference, or null
    SRCA.photoPicker.open({ current, canUpload, onPick })
                                   the picker dialog; onPick(photo) gets { ref, title, alt, thumb, ... }

  Data: /api/admin/photos (routes/admin-photos.js).

  Uploading a photo asks about people and consent before anything is sent, because the public
  site may only show people who agreed (or whose parent or guardian agreed, if under 18):
    1. Are there people in the photo?
    2. If yes: do you have their consent? Verbal or written (or no: then the photo can't be used).
       Written consent can include a photo of the signed form.
  The photo is shrunk in the browser first (js/photo-prep.js), then sent in steps: details as
  JSON, then each file as raw JPEG (see the route file for why).
*/
window.SRCA = window.SRCA || {};

SRCA.photoPicker = (function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var API = "/api/admin/photos";
  var cache = null, loading = null;

  function load(force) {
    if (cache && !force) return Promise.resolve(cache);
    if (!loading || force) {
      loading = SRCA.api.get(API).then(function (d) { cache = d; loading = null; return d; },
        function (err) { loading = null; throw err; });
    }
    return loading;
  }
  function all() { return cache ? cache.uploaded.concat(cache.library) : []; }
  function find(ref) {
    for (var i = 0, list = all(); i < list.length; i++) if (list[i].ref === ref) return list[i];
    return null;
  }

  // Send one file as raw JPEG (PUT). SRCA.api only speaks JSON, so this is its own small fetch.
  function putFile(id, part, blob) {
    return fetch(API + "/" + encodeURIComponent(id) + "/file?part=" + part, {
      method: "PUT", credentials: "same-origin", headers: { "Content-Type": "image/jpeg", Accept: "application/json" }, body: blob,
    }).then(function (res) {
      if (res.ok) return;
      return res.json().catch(function () { return {}; }).then(function (d) {
        var err = new Error(d.error || "The upload didn't finish. Please try again.");
        err.status = res.status;
        if (res.status === 401) document.dispatchEvent(new CustomEvent("srca:signed-out"));
        throw err;
      });
    }, function () { throw new Error("Can't reach the server. Check your connection and try again."); });
  }

  /* ---------- The picker ---------- */
  function tile(p, current, canDelete) {
    var isCurrent = p.ref === current;
    var people = !p.people ? ""
      : p.people.children ? "Shows children · consent on file"
      : p.people.consent === "written" ? "People · written consent" : "People · verbal consent";
    return html`<li class="photo-tile${p.blocked ? " is-blocked" : ""}${isCurrent ? " is-current" : ""}">
      <button type="button" class="photo-tile__pick" data-pick="${p.ref}" ${p.blocked ? ui.raw('aria-disabled="true"') : ""}
        aria-label="${p.title}${isCurrent ? " (in use here)" : ""}${p.blocked ? ". " + p.blocked : ""}">
        <span class="photo-tile__img"><img src="${p.thumb}" alt="" loading="lazy" decoding="async"></span>
        <span class="photo-tile__title">${p.title}</span>
        ${isCurrent ? html`<span class="badge badge--success">${icon("check", { size: 14 })}In use here</span>` : ""}
        ${p.blocked ? html`<span class="photo-tile__note">${icon("lock", { size: 14 })}${p.blocked}</span>` : people ? html`<span class="photo-tile__note">${icon("user", { size: 14 })}${people}</span>` : ""}
      </button>
      ${p.people && p.people.hasForm ? html`<a class="photo-tile__form small" href="${API}/${p.id}/consent-form" target="_blank" rel="noopener">${icon("file", { size: 14 })}Consent form</a>` : ""}
      ${canDelete && p.source === "upload" ? html`<button type="button" class="btn btn--compact btn--ghost" data-remove-photo="${p.id}" aria-label="Delete ${p.title} from library">Delete from library</button>` : ""}
    </li>`;
  }

  function open(opts) {
    var state = { tab: opts.current?.startsWith("media:") ? "uploaded" : "library", q: "", view: "grid" };
    var dlg = SRCA.admin.openDialog({
      cls: "dlg--wide",
      title: "Choose a Photo",
      body: html`<p class="muted" aria-busy="true">${icon("clock", { size: 18 })} Loading photos…</p>`,
      mount: function (d) {
        loadPhotos();
        d.addEventListener("click", onClick);
        d.addEventListener("input", function (e) {
          if (e.target.matches("[data-picker-search]")) { state.q = e.target.value; drawGrid(); }
        });
      },
    });
    function body() { return dlg.querySelector(".dlg__body"); }

    function loadPhotos(force) {
      load(force).then(function () { if (dlg.open) draw(); }, function (err) {
        if (!dlg.open) return;
        body().innerHTML = String(html`
          <p class="notice notice--danger" role="alert">${icon("warning")}<span>${err.message}</span></p>
          <button type="button" class="btn btn--compact btn--outline" data-picker-retry>Retry loading photos</button>`);
      });
    }

    function list() {
      var src = state.tab === "uploaded" ? cache.uploaded : cache.library;
      var q = state.q.trim().toLowerCase();
      return q ? src.filter(function (p) { return (p.title + " " + p.alt).toLowerCase().indexOf(q) !== -1; }) : src;
    }

    function draw() {
      state.view = "grid";
      body().innerHTML = String(html`
        <div class="picker-bar">
          <div class="segmented" role="radiogroup" aria-label="Which photos">
            <label><input type="radio" name="picker-tab" value="library" ${state.tab === "library" ? ui.raw("checked") : ""}><span>SR&amp;C Photos (${cache.library.length})</span></label>
            <label><input type="radio" name="picker-tab" value="uploaded" ${state.tab === "uploaded" ? ui.raw("checked") : ""}><span>Uploaded (${cache.uploaded.length})</span></label>
          </div>
          <input class="input picker-search" type="search" placeholder="Search photos" aria-label="Search photos" value="${state.q}" data-picker-search>
          ${opts.canUpload ? html`<button type="button" class="btn btn--compact btn--primary" data-upload>${icon("upload", { size: 18 })}Upload a New Photo</button>` : ""}
        </div>
        <p class="small" role="status" data-picker-status></p>
        <div data-grid></div>`);
      body().querySelectorAll('input[name="picker-tab"]').forEach(function (r) {
        r.addEventListener("change", function () { state.tab = r.value; drawGrid(); });
      });
      drawGrid();
    }
    function drawGrid() {
      var box = body().querySelector("[data-grid]");
      if (!box) return;
      var items = list();
      box.innerHTML = String(items.length
        ? html`<ul class="photo-grid" role="list">${items.map(function (p) { return tile(p, opts.current, opts.canDelete); })}</ul>`
        : html`<p class="muted">${state.tab === "uploaded" && !cache.uploaded.length ? "No photos have been uploaded yet." : "No photos match your search."}</p>`);
    }

    function onClick(e) {
      var remove = e.target.closest("[data-remove-photo]");
      if (remove) {
        if (!window.confirm("Delete this uploaded photo from the library? Older versions may show a default photo if restored.")) return;
        remove.disabled = true;
        var status = body().querySelector("[data-picker-status]");
        SRCA.api.del(API + "/" + encodeURIComponent(remove.dataset.removePhoto)).then(function () {
          cache.uploaded = cache.uploaded.filter(function (p) { return p.id !== remove.dataset.removePhoto; });
          if (!dlg.open) return;
          drawGrid();
          status.textContent = "Photo deleted from the library.";
        }, function (err) {
          remove.disabled = false;
          status.textContent = err.message;
        });
        return;
      }

      var retry = e.target.closest("[data-picker-retry]");
      if (retry) { retry.disabled = true; loadPhotos(true); return; }
      var pick = e.target.closest("[data-pick]");
      if (pick) {
        if (pick.getAttribute("aria-disabled") === "true") { SRCA.admin.toast(find(pick.dataset.pick).blocked, "lock"); return; }
        var p = find(pick.dataset.pick);
        dlg.close();
        if (p && opts.onPick) opts.onPick(p);
        return;
      }
      if (e.target.closest("[data-upload]")) { drawUpload(); return; }
      if (e.target.closest("[data-back]")) { draw(); return; }
    }

    /* ---------- Upload form ---------- */
    function yesNo(name, legend, extra) {
      return html`<fieldset class="field choice">
        <legend class="field__label">${legend}</legend>
        <div class="segmented" role="radiogroup">
          ${(extra || [["yes", "Yes"], ["no", "No"]]).map(function (o) {
            return html`<label><input type="radio" name="${name}" value="${o[0]}" required><span>${o[1]}</span></label>`;
          })}
        </div>
      </fieldset>`;
    }

    function drawUpload() {
      state.view = "upload";
      body().innerHTML = String(html`
        <form class="upload-form" data-upload-form novalidate>
          <button type="button" class="btn btn--compact btn--ghost" data-back>${icon("chevronLeft", { size: 16 })}Back to Photos</button>
          <div class="field">
            <label class="field__label" for="up-file">Photo</label>
            <input class="input" id="up-file" type="file" accept="image/jpeg,image/png,image/webp" required data-file>
            <span class="field__hint">It's kept sharp (up to 2560 pixels wide) and any location data is removed before uploading.</span>
            <img class="upload-form__preview" alt="" hidden data-preview>
          </div>
          <div class="field">
            <label class="field__label" for="up-title">Name</label>
            <input class="input" id="up-title" maxlength="120" required data-title>
            <span class="field__hint">A short name so staff can find it later, e.g. “New tank in Auki”.</span>
          </div>
          <div class="field">
            <label class="field__label" for="up-alt">Description</label>
            <textarea class="textarea" id="up-alt" rows="2" maxlength="300" required data-alt></textarea>
            <span class="field__hint">What the photo shows. It's read aloud to people who can't see it.</span>
          </div>
          ${yesNo("people", "Are there people in this photo?")}
          <div data-consent hidden>
            ${yesNo("consent", "Do you have their consent (or a parent's or guardian's, for anyone under 18)?",
              [["verbal", "Yes, verbal"], ["written", "Yes, written"], ["none", "No"]])}
            <p class="notice notice--danger" hidden data-no-consent>${icon("warning")}<span>Without consent, this photo can't be used on the website. Choose a different photo, or ask for consent first.</span></p>
            <div data-consent-details hidden>
              <div class="field">
                <label class="field__label" for="up-names">Name of the person in the photo</label>
                <input class="input" id="up-names" maxlength="150" data-names>
                <span class="field__hint">For several people, separate the names with commas. Kept privately with the consent, so it can be withdrawn later.</span>
              </div>
              ${yesNo("minor", "Is anyone in the photo under 18?")}
              <div class="field" hidden data-guardian-field>
                <label class="field__label" for="up-guardian">Parent or guardian who gave consent</label>
                <input class="input" id="up-guardian" maxlength="150" data-guardian>
              </div>
              <div class="field" hidden data-form-field>
                <label class="field__label" for="up-form">Photo of the signed consent form (optional)</label>
                <input class="input" id="up-form" type="file" accept="image/jpeg,image/png,image/webp" data-form>
                <span class="field__hint">Kept privately with the consent record. Only Admins and Editors can open it.</span>
              </div>
            </div>
          </div>
          <p class="notice notice--danger" role="alert" hidden data-upload-error>${icon("warning")}<span data-upload-error-text></span></p>
          <div class="btn-row">
            <button type="submit" class="btn btn--primary" data-submit>${icon("upload", { size: 18 })}Upload and Use This Photo</button>
            <span class="small muted" role="status" data-progress></span>
          </div>
        </form>`);

      var form = body().querySelector("[data-upload-form]");
      // Set once the details are saved: if a file then fails to upload (a dropped connection),
      // pressing Upload again just resends the files instead of creating a second photo record.
      var created = null;
      var $ = function (sel) { return form.querySelector(sel); };
      var radio = function (name) { var r = form.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : null; };

      // Show each follow-up question only once the one before it is answered.
      function update() {
        var people = radio("people"), consent = radio("consent"), minor = radio("minor");
        $("[data-consent]").hidden = people !== "yes";
        $("[data-no-consent]").hidden = !(people === "yes" && consent === "none");
        $("[data-consent-details]").hidden = !(people === "yes" && (consent === "verbal" || consent === "written"));
        $("[data-guardian-field]").hidden = minor !== "yes";
        $("[data-form-field]").hidden = consent !== "written";
        $("[data-submit]").disabled = people === "yes" && consent === "none";
      }
      form.addEventListener("change", function (e) {
        update();
        if (e.target.matches("[data-file]")) {
          var f = e.target.files[0], prev = $("[data-preview]");
          if (prev.src) URL.revokeObjectURL(prev.src);
          prev.hidden = !f;
          if (f) prev.src = URL.createObjectURL(f);
          if (f && !$("[data-title]").value) $("[data-title]").value = f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").slice(0, 120);
        }
      });
      update();

      function fail(msg) {
        $("[data-upload-error-text]").textContent = msg;
        $("[data-upload-error]").hidden = false;
        $("[data-progress]").textContent = "";
        $("[data-submit]").removeAttribute("aria-busy");
      }

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if ($("[data-submit]").getAttribute("aria-busy") === "true") return;
        $("[data-upload-error]").hidden = true;
        var file = $("[data-file]").files[0];
        var people = radio("people"), consent = radio("consent"), minor = radio("minor");
        var meta = { title: $("[data-title]").value.trim(), alt: $("[data-alt]").value.trim(), showsPeople: people === "yes" };
        // The same checks the server makes, so mistakes show before anything is uploaded.
        if (!file) return fail("Choose a photo to upload.");
        if (!meta.title) return fail("Give the photo a short name.");
        if (!meta.alt) return fail("Describe what the photo shows.");
        if (!people) return fail("Say whether there are people in the photo.");
        var formFile = null;
        if (people === "yes") {
          if (!consent) return fail("Say whether you have their consent.");
          if (consent === "none") return fail("Without consent, this photo can't be used on the website.");
          var names = $("[data-names]").value.trim();
          if (!names) return fail("Enter the name of the person in the photo.");
          if (!minor) return fail("Say whether anyone in the photo is under 18.");
          var guardian = $("[data-guardian]").value.trim();
          if (minor === "yes" && !guardian) return fail("Enter the name of the parent or guardian who gave consent.");
          formFile = consent === "written" ? ($("[data-form]").files[0] || null) : null;
          meta.consent = { method: consent, names: names, anyMinor: minor === "yes", guardianName: guardian, hasForm: !!formFile };
        }

        var progress = $("[data-progress]");
        $("[data-submit]").setAttribute("aria-busy", "true");
        progress.textContent = "Making the photo smaller…";
        var prepared, formBlob, id;
        SRCA.photoPrep.prepare(file).then(function (p) {
          prepared = p;
          return formFile ? SRCA.photoPrep.prepareForm(formFile) : null;
        }).then(function (fb) {
          formBlob = fb;
          meta.width = prepared.width; meta.height = prepared.height;
          if (created) return created;
          progress.textContent = "Saving the details…";
          return SRCA.api.post(API, meta);
        }).then(function (r) {
          created = r;
          id = r.id;
          progress.textContent = "Uploading the photo…";
          return putFile(id, "full", prepared.full);
        }).then(function () {
          return putFile(id, "small", prepared.small);
        }).then(function () {
          if (!formBlob) return;
          progress.textContent = "Uploading the consent form…";
          return putFile(id, "consent", formBlob);
        }).then(function () {
          return load(true);
        }).then(function () {
          var p = find("media:" + id);
          if (!p || p.blocked) throw new Error(p?.blocked || "The upload finished, but the photo isn’t available in the library yet. Try again.");
          if (!dlg.open) return;
          dlg.close();
          if (opts.onPick) opts.onPick(p);
        }).catch(function (err) { fail(err.message); });
      });
    }
  }

  return { load: load, find: find, open: open };
})();
