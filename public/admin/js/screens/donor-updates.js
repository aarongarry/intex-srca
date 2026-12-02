/*
  Donor updates: an AI-drafted newsletter for a chosen period.

  Trust rules built into the screen:
  - The draft is built only from APPROVED field entries and stories with consent.
  - Every figure carries a source chip (e.g. FE-1042). Clicking it shows the entry behind
    the number, so staff can check each one before approving.
  - Status runs Draft → Approved by staff → Exported. Export stays blocked until a staff
    member approves, and only Admins can export.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, D = A.data, M = window.SRCA_MOCK;

  var STEPS = [{ key: "draft", label: "Draft" }, { key: "approved", label: "Approved by staff" }, { key: "exported", label: "Exported" }];
  var local = {}; // demo-only status changes per update
  function status(u) { return local[u.id] || u.status; }

  function stepper(st) {
    var idx = STEPS.map(function (s) { return s.key; }).indexOf(st);
    return html`<ol class="stepper" aria-label="Update status">
      ${STEPS.map(function (s, i) {
        var state = i < idx ? "done" : i === idx ? "current" : "todo";
        return html`<li class="stepper__step is-${state}" ${state === "current" ? ui.raw('aria-current="step"') : ""}>
          <span class="stepper__btn"><span class="stepper__dot" aria-hidden="true">${state === "done" ? icon("check", { size: 14 }) : i + 1}</span><span>${s.label}</span>${state === "current" ? html`<span class="visually-hidden"> (current)</span>` : ""}</span></li>`;
      })}
    </ol>`;
  }

  function sourceChip(src) {
    return html`<button type="button" class="src-chip" data-src="${src}" aria-label="Source ${src}: show where this figure comes from">${icon("file", { size: 13 })}${src}</button>`;
  }

  function paragraph(parts) {
    return html`<p>${parts.map(function (part) {
      return typeof part === "string" ? part : html`<mark class="fig">${part.fig}</mark>${sourceChip(part.src)}`;
    })}</p>`;
  }

  // Export: Admin-only (role), and only after approval (workflow). Both reasons are explained.
  function exportButton(st, ctx) {
    if (!ctx.can("export")) return A.gatedButton("export", { label: "Export", icon: "download", cls: "btn--compact btn--outline", tipEnd: true });
    if (st === "draft") {
      return html`<span class="tip-wrap"><button type="button" class="btn btn--compact btn--outline" aria-disabled="true" aria-describedby="tip-approve-first">${icon("download", { size: 18 })}<span>Export</span></button>
        <span class="tip tip--end" role="tooltip" id="tip-approve-first">A staff member must approve the draft before it can be exported.</span></span>`;
    }
    if (st === "exported") return html`<span class="badge badge--success">${icon("checkCircle", { size: 15 })}Exported</span>`;
    return html`<button type="button" class="btn btn--compact btn--primary" data-export>${icon("download", { size: 18 })}Export</button>`;
  }

  A.register("donor-updates", {
    title: "Donor Updates",
    render: function (ctx) {
      var id = ctx.query.get("period") || M.donorUpdates[0].id;
      var u = M.donorUpdates.filter(function (x) { return x.id === id; })[0] || M.donorUpdates[0];
      var st = status(u);
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">Donor Updates</h1>
          <p class="page-sub">Demo preview with sample newsletter drafts. Draft generation and file export are simulated.</p>
        </div></div>

        <section class="card du-controls" aria-label="Period and status">
          <div class="field">
            <label class="field__label" for="du-period">Period</label>
            <select class="select" id="du-period" data-period>
              ${M.donorUpdates.map(function (x) { return html`<option value="${x.id}" ${x.id === u.id ? ui.raw("selected") : ""}>${x.period}</option>`; })}
            </select>
          </div>
          ${stepper(st)}
        </section>

        ${u.paragraphs.length ? html`
        <article class="card newsletter" aria-labelledby="nl-title">
          <div class="newsletter__meta">
            <span class="ai-label">${icon("sparkle", { size: 16 })}Drafted by AI ${ui.when(u.generatedAt, M.meta.today)}. Check every figure before approving.</span>
            <span class="small muted">Click a source chip to see the entry behind a number.</span>
          </div>
          <h2 class="newsletter__title" id="nl-title">${u.title}</h2>
          <div class="newsletter__body">${u.paragraphs.map(paragraph)}</div>
          <p class="small muted newsletter__foot">${icon("info", { size: 15 })} Sources: approved entries only. People shown have recorded consent; no children are named.</p>
        </article>
        <div class="btn-row du-actions">
          ${st === "draft" ? A.gatedButton("edit", { label: "Regenerate", icon: "refresh", cls: "btn--compact btn--ghost", attrs: "data-regen" }) : ""}
          ${st === "draft" ? A.gatedButton("approve", { label: "Approve Draft", icon: "check", cls: "btn--compact btn--forest", attrs: "data-approve-du" }) : ""}
          ${exportButton(st, ctx)}
        </div>` : html`
        <div class="card"><p class="notice notice--info">${icon("checkCircle")}<span>The ${u.period} update was approved and exported on ${ui.date(u.generatedAt)}.</span></p></div>`}`;
    },
    mount: function (page, ctx) {
      var id = ctx.query.get("period") || M.donorUpdates[0].id;
      page.querySelector("[data-period]").addEventListener("change", function (e) { A.setQuery({ period: e.target.value }); });
      page.addEventListener("click", function (e) {
        var t = e.target.closest("button");
        if (!t || t.getAttribute("aria-disabled") === "true") return;
        if (t.dataset.src) return showSource(t.dataset.src);
        if (t.hasAttribute("data-regen")) return A.fakeBusy(t, "New draft ready. Prototype: the text didn't change.");
        if (t.hasAttribute("data-approve-du")) {
          t.setAttribute("aria-busy", "true");
          setTimeout(function () { local[id] = "approved"; A.refresh(); A.toast("Draft approved. Admins can now export it."); }, 800);
        }
        if (t.hasAttribute("data-export")) {
          t.setAttribute("aria-busy", "true");
          setTimeout(function () { local[id] = "exported"; A.refresh(); A.toast("Prototype: the newsletter file would download now. Nothing was exported."); }, 900);
        }
      });
    },
  });

  // The source behind a figure: the field entry or story it was taken from.
  function showSource(src) {
    var e = D.entry(src);
    var s = M.stories.filter(function (x) { return x.id === src; })[0];
    var body;
    if (e) {
      var m = e.metrics;
      body = html`
        <p>${A.badges.entryStatus(e)} ${A.badges.pillar(e.pillar)}</p>
        <dl class="dl">
          <dt>Entry</dt><dd>${e.id} · ${D.entryType(e.type)}</dd>
          <dt>Project</dt><dd>${D.subject(e)}</dd>
          <dt>Place</dt><dd>${D.place(e.place)}</dd>
          <dt>Recorded</dt><dd>${D.staff(e.recordedBy).name}, ${ui.date(e.date)}</dd>
          ${m.peopleServed ? html`<dt>People served</dt><dd>${m.peopleServed}</dd>` : ""}
          ${m.revenue ? html`<dt>Revenue</dt><dd>${ui.sbd(m.revenue)} · ${m.employees} staff</dd>` : ""}
          ${e.review ? html`<dt>Approved by</dt><dd>${D.user(e.review.by).name}, ${ui.shortDate(e.review.at)}</dd>` : ""}
        </dl>
        <p class="message">${e.note}</p>`;
    } else if (s) {
      body = html`<p>${A.badges.storyConsent(s)}</p><dl class="dl"><dt>Story</dt><dd>${s.id} · ${s.title}</dd><dt>Place</dt><dd>${D.place(s.place)}</dd></dl>`;
    } else {
      body = html`<p class="muted">Source not found.</p>`;
    }
    A.openDialog({
      title: "Source: " + src,
      body: body,
      foot: html`${e ? html`<a class="btn btn--compact btn--outline" href="#/field-review/${e.id}?tab=${e.status}">Open in Field Review</a>` : s ? html`<a class="btn btn--compact btn--outline" href="#/stories/${s.id}">Open in Stories &amp; Photos</a>` : ""}
        <button type="button" class="btn btn--compact btn--forest" data-dlg-close>Done</button>`,
    });
  }
})();
