/*
  Content: manage the public website's pages.

  - #/content         every page with its state (Published / Draft / Unpublished changes)
  - #/content/home    editor: section fields on the left, a live preview on the right,
                      version history in a side panel

  Why the editor reads js/data.js: the public site already renders from one content
  object (window.SRCA_DATA). The editor loads that same file, so what staff edit here is
  exactly what the home page shows: no second copy of the words to fall out of step.

  Headline results are NOT editable text: they're calculated from approved field entries
  (see Field review), so the editor shows them read-only with their "as of" date.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, D = A.data, M = window.SRCA_MOCK;

  // Site images staff can choose from (the public site's own photos).
  var IMAGES = [
    { src: "assets/img/gizo-beach.webp", label: "Gizo beach" },
    { src: "assets/img/hillside-coast.webp", label: "Hillside homes" },
    { src: "assets/img/coast-guadalcanal.webp", label: "Guadalcanal coast" },
    { src: "assets/img/sunset-sea.webp", label: "Sunset over the sea" },
    { src: "assets/img/hillside-coast-800.webp", label: "Hillside homes (small)" },
    { src: "assets/img/river-guadalcanal-800.webp", label: "Guadalcanal river" },
    { src: "assets/img/plain-guadalcanal-800.webp", label: "Guadalcanal plains" },
    { src: "assets/img/sunrise-gizo.webp", label: "Sunrise at Gizo" },
  ];

  function pageBadge(p) {
    if (p.status === "published") return html`<span class="badge badge--success">${icon("checkCircle", { size: 15 })}Published</span>`;
    if (p.status === "draft") return html`<span class="badge badge--outline">${icon("edit", { size: 15 })}Draft · never published</span>`;
    return html`<span class="badge badge--warning">${icon("clock", { size: 15 })}Unpublished changes</span>`;
  }

  function page(key) { return M.pages.filter(function (p) { return p.key === key; })[0]; }

  /* ================= Pages list ================= */
  A.register("content", {
    title: "Content",
    render: function (ctx) {
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">Content</h1>
          <p class="page-sub">The public website's pages. Editors and Admins can change and publish them.</p>
        </div></div>
        <section class="card">
          <div class="table-wrap">
            <table class="table">
              <caption class="visually-hidden">Public website pages</caption>
              <thead><tr><th scope="col">Page</th><th scope="col">State</th><th scope="col">Last edited by</th><th scope="col">Edited</th><th scope="col">Live since</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                ${M.pages.map(function (p) {
                  return html`<tr>
                    <td><a href="#/content/${p.key}">${p.title}</a></td>
                    <td>${pageBadge(p)}</td>
                    <td>${D.user(p.editedBy).name}</td>
                    <td class="nowrap">${ui.when(p.editedAt, M.meta.today)}</td>
                    <td class="nowrap">${p.publishedAt ? ui.shortDate(p.publishedAt) : html`<span class="muted">Not live</span>`}</td>
                    <td class="num"><a class="btn btn--compact btn--ghost" href="#/content/${p.key}" aria-label="${ctx.can("edit") ? "Edit" : "View"} ${p.title}">${icon(ctx.can("edit") ? "edit" : "eye", { size: 16 })}${ctx.can("edit") ? "Edit" : "View"}</a></td>
                  </tr>`;
                })}
              </tbody>
            </table>
          </div>
        </section>`;
    },
  });

  /* ================= Editor ================= */
  function input(id, label, value, opts) {
    opts = opts || {};
    var ro = opts.readonly ? ui.raw("readonly") : "";
    return html`<div class="field">
      <label class="field__label" for="${id}">${label}</label>
      ${opts.area ? html`<textarea class="textarea" id="${id}" rows="${opts.rows || 3}" data-bind="${opts.bind || ""}" ${ro}>${value}</textarea>`
        : html`<input class="input" id="${id}" type="text" value="${value}" data-bind="${opts.bind || ""}" ${ro}>`}
      ${opts.hint ? html`<span class="field__hint">${opts.hint}</span>` : ""}
    </div>`;
  }

  function imagePicker(id, label, src, editable) {
    return html`<div class="field">
      <label class="field__label" for="${id}">${label}</label>
      <div class="img-pick">
        <img src="../${src}" alt="" width="96" height="64" data-img-for="${id}">
        <select class="select" id="${id}" data-image ${editable ? "" : ui.raw("disabled")}>
          ${IMAGES.map(function (im) { return html`<option value="${im.src}" ${im.src === src ? ui.raw("selected") : ""}>${im.label}</option>`; })}
        </select>
      </div>
    </div>`;
  }

  function homeForm(S, editable) {
    var ro = !editable;
    return html`
      <fieldset class="card section-form">
        <legend class="card__title">Hero</legend>
        ${input("f-headline", "Headline", S.hero.headline, { bind: "headline", readonly: ro, hint: "One line. Shown large over the photos." })}
        ${imagePicker("f-hero-img", "First slideshow photo", S.hero.slides[0].src, editable)}
        ${input("f-hero-alt", "Photo description (alt text)", S.hero.slides[0].alt, { readonly: ro, area: true, rows: 2, hint: "Describe what's in the photo for people who can't see it." })}
      </fieldset>

      <fieldset class="card section-form">
        <legend class="card__title">Three Pillars</legend>
        ${S.pillars.items.map(function (p, i) {
          return html`<div class="pillar-fields">
            ${input("f-p" + i + "-title", "Pillar " + (i + 1) + " title", p.title, { bind: "p" + i, readonly: ro })}
            ${input("f-p" + i + "-line", "Short line", p.line, { readonly: ro })}
          </div>`;
        })}
      </fieldset>

      <fieldset class="card section-form">
        <legend class="card__title">Headline Results</legend>
        <p class="notice notice--info">${icon("lock")}<span><b>Calculated from approved field entries · as of ${ui.date(M.results.peopleServed.asOf)}.</b> These update automatically each month and can't be typed in.</span></p>
        <div class="results-ro">
          ${S.results.items.map(function (r, i) {
            return html`<div class="field">
              <label class="field__label" for="f-r${i}">${r.label.charAt(0).toUpperCase() + r.label.slice(1)}</label>
              <input class="input" id="f-r${i}" type="text" value="${ui.number(r.value)}" readonly aria-describedby="r-src">
            </div>`;
          })}
        </div>
        <p class="field__hint" id="r-src">Source: approved entries in Field Review. To change a number, review the entries behind it.</p>
      </fieldset>

      <fieldset class="card section-form">
        <legend class="card__title">Featured Story</legend>
        ${input("f-quote", "Quote", S.story.quote, { area: true, rows: 3, bind: "quote", readonly: ro })}
        <div class="two-col">
          ${input("f-name", "First name", S.story.name, { bind: "name", readonly: ro })}
          ${input("f-role", "Role and place", S.story.role, { bind: "role", readonly: ro })}
        </div>
        <p class="field__hint">${icon("shield", { size: 15 })} Consent for this story is recorded in Stories &amp; Photos (ST-01).</p>
      </fieldset>`;
  }

  function genericForm(p, editable) {
    var ro = !editable;
    return html`
      <fieldset class="card section-form">
        <legend class="card__title">Page Intro</legend>
        ${input("f-heading", "Heading", p.title.replace("Our Work: ", ""), { bind: "headline", readonly: ro })}
        ${input("f-text", "Intro text", "A short, plain-English introduction to this page.", { area: true, rows: 4, readonly: ro })}
        ${imagePicker("f-img", "Main image", "assets/img/sunrise-gizo.webp", editable)}
      </fieldset>
      <fieldset class="card section-form">
        <legend class="card__title">Section 2</legend>
        ${input("f-s2-heading", "Heading", "What we're doing", { readonly: ro })}
        ${input("f-s2-text", "Text", "", { area: true, rows: 4, readonly: ro })}
      </fieldset>`;
  }

  function preview(S, p, isHome) {
    var img = isHome ? S.hero.slides[0].src : "assets/img/sunrise-gizo.webp";
    return html`<div class="preview" aria-label="Live preview">
      <div class="preview__bar"><span></span><span></span><span></span><span class="preview__url">srca.org.sb/${isHome ? "" : p.key}</span></div>
      <div class="preview__hero" style="background-image:url('../${img}')" data-preview-img>
        <div class="preview__scrim"></div>
        <p class="preview__headline" data-preview="headline">${isHome ? S.hero.headline : p.title.replace("Our Work: ", "")}</p>
        ${isHome ? html`<span class="preview__btns"><span class="preview__btn">Donate</span><span class="preview__btn preview__btn--light">Get Involved</span></span>` : ""}
      </div>
      ${isHome ? html`<div class="preview__pillars">
        ${S.pillars.items.map(function (pl, i) { return html`<span class="preview__pillar"><img src="../${pl.image.src}" alt=""><b data-preview="p${i}">${pl.title}</b></span>`; })}
      </div>
      <div class="preview__story"><p data-preview="quote">“${S.story.quote}”</p><p class="small"><b data-preview="name">${S.story.name}</b>, <span data-preview="role">${S.story.role}</span></p></div>` : ""}
    </div>`;
  }

  A.register("content-editor", {
    title: function (ctx) { var p = page(ctx.params.page); return p ? "Edit " + p.title : "Content"; },
    render: function (ctx) {
      var p = page(ctx.params.page);
      if (!p) return html`${A.backLink("#/content", "Content")}<h1 class="page-title">Page Not Found</h1>`;
      var S = window.SRCA_DATA;          // the public site's live content object
      var isHome = p.key === "home";
      var editable = ctx.can("edit");
      return html`
        <div class="page-head">
          <div>${A.backLink("#/content", "Content")}
            <h1 class="page-title">${editable ? "Edit" : "View"}: ${p.title}</h1>
            <p class="page-sub">${pageBadge(p)} Last edited by ${D.user(p.editedBy).name}, ${ui.when(p.editedAt, M.meta.today)}</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn--compact btn--ghost" data-history>${icon("clock", { size: 18 })}Version History</button>
            ${A.gatedButton("edit", { label: "Save Draft", icon: "file", cls: "btn--compact btn--outline", attrs: "data-save" })}
            ${A.gatedButton("publish", { label: "Publish", icon: "upload", cls: "btn--compact btn--primary", attrs: "data-publish", tipEnd: true })}
          </div>
        </div>
        <div class="editor">
          <form class="editor__form" data-editor-form novalidate>
            ${isHome ? homeForm(S, editable) : genericForm(p, editable)}
          </form>
          <div class="editor__preview">
            <p class="sub-title">Preview ${icon("eye", { size: 16 })}</p>
            ${preview(S, p, isHome)}
            <p class="small muted">Updates as you type. Nothing goes live until you publish.</p>
          </div>
        </div>`;
    },
    mount: function (pg, ctx) {
      var p = page(ctx.params.page);
      if (!p) return;
      // Live preview: copy typed text into the matching preview element.
      pg.querySelectorAll("[data-bind]").forEach(function (field) {
        var key = field.dataset.bind;
        if (!key) return;
        field.addEventListener("input", function () {
          var target = pg.querySelector('[data-preview="' + key + '"]');
          if (target) target.textContent = key === "quote" ? "“" + field.value + "”" : field.value;
        });
      });
      pg.querySelectorAll("[data-image]").forEach(function (sel) {
        sel.addEventListener("change", function () {
          var thumb = pg.querySelector('[data-img-for="' + sel.id + '"]');
          if (thumb) thumb.src = "../" + sel.value;
          var hero = pg.querySelector("[data-preview-img]");
          if (hero && (sel.id === "f-hero-img" || sel.id === "f-img")) hero.style.backgroundImage = "url('../" + sel.value + "')";
        });
      });
      pg.querySelector("[data-editor-form]").addEventListener("submit", function (e) { e.preventDefault(); });

      var save = pg.querySelector("[data-save]");
      if (save) save.addEventListener("click", function () { A.fakeBusy(save, "Draft saved. Prototype: nothing was stored."); });
      var pub = pg.querySelector("[data-publish]");
      if (pub) pub.addEventListener("click", function () { A.fakeBusy(pub, "Prototype: " + p.title + " would go live now. Nothing was published."); });

      pg.querySelector("[data-history]").addEventListener("click", function () { openHistory(p, ctx); });
    },
  });

  // Version history: a side panel listing each saved version, with View and Restore.
  function openHistory(p, ctx) {
    var versions = M.pageVersions[p.key] || [
      { v: 2, by: p.editedBy, at: p.editedAt, note: "Latest edit", state: p.status === "published" ? "live" : "draft" },
      { v: 1, by: p.editedBy, at: p.editedAt, note: "First version", state: "old" },
    ];
    var STATE = { draft: ["Current draft", "badge--warning", "edit"], live: ["Live now", "badge--success", "checkCircle"], old: ["Earlier version", "badge--outline", "clock"] };
    A.openDialog({
      drawer: true,
      title: "Version History · " + p.title,
      body: html`
        <p class="muted small">Every save and publish is kept. Restoring makes a new draft; nothing is overwritten.</p>
        <ol class="versions-list" role="list">
          ${versions.map(function (v) {
            var s = STATE[v.state];
            return html`<li class="versions-list__item">
              <div class="versions-list__top"><b>Version ${v.v}</b><span class="badge ${s[1]}">${icon(s[2], { size: 15 })}${s[0]}</span></div>
              <p>${v.note}</p>
              <p class="small muted">${D.user(v.by).name} · ${ui.when(v.at, M.meta.today)}</p>
              <div class="btn-row">
                <button type="button" class="btn btn--compact btn--ghost" data-view-version="${v.v}">${icon("eye", { size: 16 })}View</button>
                ${v.state !== "draft" ? A.gatedButton("edit", { label: "Restore", icon: "refresh", cls: "btn--compact btn--outline", attrs: 'data-restore="' + v.v + '"' }) : ""}
              </div>
            </li>`;
          })}
        </ol>`,
      mount: function (dlg) {
        dlg.addEventListener("click", function (e) {
          var t = e.target.closest("button");
          if (!t || t.getAttribute("aria-disabled") === "true") return;
          if (t.dataset.viewVersion) A.toast("Prototype: version " + t.dataset.viewVersion + " would open in the preview.", "eye");
          if (t.dataset.restore) A.fakeBusy(t, "Version " + t.dataset.restore + " restored as a new draft. Prototype: nothing was saved.");
        });
      },
    });
  }
})();
