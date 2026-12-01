/*
  University project board.

  How it works: SR&C posts real problems from the field; university teams apply; staff
  score each application against the same rubric; approved teams get funding released
  one milestone at a time, after each progress report.

  - #/university                       open problems
  - #/university/UP-1                  one problem and its applications
  - #/university/UP-1/score/AP-2       rubric scoring (1–5 per criterion, with comments)
  - #/university/teams                 approved teams: milestones, funding, report status

  Why a fixed rubric: it makes decisions comparable and explainable to universities that
  weren't chosen. Funding is in SBD because it's spent in the Solomon Islands.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, D = A.data, M = window.SRCA_MOCK;
  var U = M.university;

  function problem(id) { return U.problems.filter(function (p) { return p.id === id; })[0]; }
  function app(id) { return U.applications.filter(function (a) { return a.id === id; })[0]; }
  function appsFor(pid) { return U.applications.filter(function (a) { return a.problem === pid; }); }
  function total(score) { return score ? Object.keys(score).reduce(function (n, k) { return n + score[k]; }, 0) : null; }
  var MAX = U.rubric.length * 5;

  function statusBadge(p) {
    var m = { open: ["Open", "dot", "badge--success"], "in-progress": ["In progress", "clock", "badge--warning"], closed: ["Closed", "lock", "badge--outline"] }[p.status];
    return html`<span class="badge ${m[2]}">${icon(m[1], { size: 15 })}${m[0]}</span>`;
  }
  function decisionBadge(a) {
    var m = { pending: ["Awaiting decision", "clock", "badge--outline"], approved: ["Approved", "checkCircle", "badge--success"], declined: ["Declined", "xCircle", "badge--danger"] }[a.decision];
    return html`<span class="badge ${m[2]}">${icon(m[1], { size: 15 })}${m[0]}</span>`;
  }
  function scoreCell(a) {
    var t = total(a.score);
    return t == null ? html`<span class="badge badge--warning">${icon("edit", { size: 15 })}Not scored</span>` : html`<b>${t}</b><span class="muted"> / ${MAX}</span>`;
  }

  function subnav(active) {
    return html`<nav class="tabs" aria-label="University board">
      <a href="#/university" ${active === "problems" ? ui.raw('aria-current="page"') : ""}>Problems <span class="count">${U.problems.length}</span></a>
      <a href="#/university/teams" ${active === "teams" ? ui.raw('aria-current="page"') : ""}>Approved Teams <span class="count">${U.teams.length}</span></a>
    </nav>`;
  }

  /* ================= Problems ================= */
  A.register("university", {
    title: "University Board",
    render: function () {
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">University Board</h1>
          <p class="page-sub">Real problems from the field that university teams can apply to solve.</p>
        </div>
        <div class="page-actions">${A.gatedButton("edit", { label: "Post a Problem", icon: "plus", cls: "btn--compact btn--primary", tipEnd: true })}</div></div>
        ${subnav("problems")}
        <ul role="list" class="problem-list">
          ${U.problems.map(function (p) {
            var apps = appsFor(p.id);
            var toScore = apps.filter(function (a) { return !a.score; }).length;
            return html`<li class="card problem">
              <div class="problem__main">
                <div class="entry__badges">${statusBadge(p)}${A.badges.pillar(p.pillar)}</div>
                <h2 class="entry__title"><a href="#/university/${p.id}">${p.title}</a></h2>
                <p>${p.summary}</p>
                <p class="small muted">${p.id} · ${icon("mapPin", { size: 14 })} ${D.place(p.place)} · posted ${ui.date(p.posted)}</p>
              </div>
              <div class="problem__side">
                <p class="problem__count"><b>${apps.length}</b> ${apps.length === 1 ? "application" : "applications"}</p>
                ${toScore ? html`<span class="badge badge--warning">${icon("edit", { size: 15 })}${toScore} to score</span>` : ""}
                <a class="btn btn--compact btn--outline" href="#/university/${p.id}">View Applications</a>
              </div>
            </li>`;
          })}
        </ul>`;
    },
  });

  /* ================= One problem + applications ================= */
  A.register("university-problem", {
    title: function (ctx) { var p = problem(ctx.params.problem); return p ? p.title : "Problem"; },
    render: function (ctx) {
      var p = problem(ctx.params.problem);
      if (!p) return html`${A.backLink("#/university", "University Board")}<h1 class="page-title">Problem Not Found</h1>`;
      var apps = appsFor(p.id);
      return html`
        <div class="page-head"><div>
          ${A.backLink("#/university", "University Board")}
          <h1 class="page-title">${p.title}</h1>
          <p class="page-sub">${p.id} · ${D.pillar(p.pillar)} · ${D.place(p.place)}</p>
        </div><div class="page-actions">${statusBadge(p)}</div></div>
        <p class="message" style="margin-bottom:20px">${p.summary}</p>
        <section class="card" aria-labelledby="apps-title">
          <div class="card__head"><h2 class="card__title" id="apps-title">Applications</h2><span class="small muted">Scored out of ${MAX} (${U.rubric.length} criteria × 5)</span></div>
          <div class="table-wrap"><table class="table">
            <caption class="visually-hidden">Applications for ${p.title}</caption>
            <thead><tr><th scope="col">Team</th><th scope="col">University</th><th scope="col">Submitted</th><th scope="col">Rubric score</th><th scope="col">Decision</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
            <tbody>${apps.map(function (a) {
              return html`<tr>
                <td><b>${a.team}</b><div class="small muted">Lead: ${a.lead} · ${ui.plural(a.members, "student")}</div></td>
                <td>${a.university}</td>
                <td class="nowrap">${ui.shortDate(a.submitted)}</td>
                <td class="nowrap">${scoreCell(a)}</td>
                <td>${decisionBadge(a)}</td>
                <td class="num"><a class="btn btn--compact ${a.score ? "btn--ghost" : "btn--outline"}" href="#/university/${p.id}/score/${a.id}" aria-label="${a.score ? "View score for" : "Score"} ${a.team}">${a.score ? "View Score" : "Score"}</a></td>
              </tr>`;
            })}</tbody></table></div>
        </section>`;
    },
  });

  /* ================= Rubric scoring ================= */
  A.register("university-score", {
    title: "Score application",
    render: function (ctx) {
      var p = problem(ctx.params.problem), a = app(ctx.params.app);
      if (!p || !a) return html`${A.backLink("#/university", "University Board")}<h1 class="page-title">Application Not Found</h1>`;
      var score = a.score || {}, comments = a.comments || {};
      var editable = ctx.can("edit");
      return html`
        <div class="page-head"><div>
          ${A.backLink("#/university/" + p.id, p.title)}
          <h1 class="page-title">Score: ${a.team}</h1>
          <p class="page-sub">${a.university} · lead ${a.lead} · submitted ${ui.date(a.submitted)}</p>
        </div><div class="page-actions">${decisionBadge(a)}</div></div>
        <form class="rubric" data-rubric novalidate>
          ${U.rubric.map(function (c, i) {
            return html`<fieldset class="card rubric__row" ${editable ? "" : ui.raw("disabled")}>
              <legend class="rubric__label"><span class="rubric__n">${i + 1}</span>${c.label}</legend>
              <div class="scale" role="presentation">
                ${[1, 2, 3, 4, 5].map(function (n) {
                  return html`<label class="scale__opt"><input type="radio" name="${c.key}" value="${n}" ${score[c.key] === n ? ui.raw("checked") : ""}><span>${n}</span></label>`;
                })}
                <span class="scale__ends small muted" aria-hidden="true"><span>1 = weak</span><span>5 = strong</span></span>
              </div>
              <div class="field">
                <label class="field__label small" for="c-${c.key}">Comment (optional)</label>
                <textarea class="textarea" id="c-${c.key}" rows="2">${comments[c.key] || ""}</textarea>
              </div>
            </fieldset>`;
          })}
          <div class="card rubric__total" aria-live="polite">
            <span>Total</span><b data-total>${total(a.score) == null ? 0 : total(a.score)}</b><span class="muted">/ ${MAX}</span>
            <span class="small muted" data-missing></span>
          </div>
          <div class="btn-row">
            ${A.gatedButton("edit", { label: "Save Scores", icon: "check", cls: "btn--compact btn--outline", attrs: "data-save" })}
            ${a.decision === "pending" ? A.gatedButton("approve", { label: "Decline", icon: "xCircle", cls: "btn--compact btn--danger-outline", attrs: "data-decline" }) : ""}
            ${a.decision === "pending" ? A.gatedButton("approve", { label: "Approve Team", icon: "checkCircle", cls: "btn--compact btn--primary", attrs: "data-approve-team" }) : ""}
          </div>
        </form>`;
    },
    mount: function (page) {
      var form = page.querySelector("[data-rubric]");
      if (!form) return;
      var totalEl = page.querySelector("[data-total]"), missing = page.querySelector("[data-missing]");
      function update() {
        var sum = 0, left = 0;
        U.rubric.forEach(function (c) {
          var v = form.querySelector('input[name="' + c.key + '"]:checked');
          if (v) sum += Number(v.value); else left++;
        });
        totalEl.textContent = sum;
        missing.textContent = left ? left + " still to score" : "All criteria scored";
      }
      form.addEventListener("change", update);
      form.addEventListener("submit", function (e) { e.preventDefault(); });
      update();
      [["[data-save]", "Scores saved. Prototype: nothing was stored."], ["[data-approve-team]", "Team approved. Prototype: no email was sent."], ["[data-decline]", "Application declined. Prototype: no email was sent."]].forEach(function (pair) {
        var b = page.querySelector(pair[0]);
        if (b) b.addEventListener("click", function () { A.fakeBusy(b, pair[1]); });
      });
    },
  });

  /* ================= Approved teams ================= */
  A.register("university-teams", {
    title: "Approved teams",
    render: function () {
      var REPORT = {
        submitted: function (m) { return html`<span class="badge badge--success">${icon("checkCircle", { size: 15 })}Report submitted ${ui.shortDate(m.reportDate)}</span>`; },
        due: function (m) { return html`<span class="badge badge--outline">${icon("clock", { size: 15 })}Report due ${ui.shortDate(m.due)}</span>`; },
        late: function (m) { return html`<span class="badge badge--danger">${icon("warning", { size: 15 })}Report late · was due ${ui.shortDate(m.due)}</span>`; },
      };
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">University Board</h1>
          <p class="page-sub">Funding is released one milestone at a time, after each progress report.</p>
        </div></div>
        ${subnav("teams")}
        <div class="stack" style="margin-top:20px">
          ${U.teams.map(function (t) {
            var a = app(t.appId), p = problem(a.problem);
            var released = t.milestones.filter(function (m) { return m.released; }).reduce(function (n, m) { return n + m.funding; }, 0);
            var all = t.milestones.reduce(function (n, m) { return n + m.funding; }, 0);
            return html`<section class="card" aria-labelledby="team-${a.id}">
              <div class="card__head">
                <div><h2 class="card__title" id="team-${a.id}">${a.team} · ${a.university}</h2>
                  <p class="small muted">Problem: <a href="#/university/${p.id}">${p.title}</a> · lead ${a.lead}</p></div>
                <div class="team-money"><b>${ui.sbd(released)}</b><span class="small muted"> of ${ui.sbd(all)} released</span></div>
              </div>
              <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${released}" aria-label="Funding released"><div class="progress__bar" style="--value:${released / all}"></div></div>
              <ol class="milestones" role="list">
                ${t.milestones.map(function (m, i) {
                  return html`<li class="milestone ${m.released ? "is-done" : ""}">
                    <span class="milestone__dot" aria-hidden="true">${m.released ? icon("check", { size: 14 }) : i + 1}</span>
                    <div class="milestone__body">
                      <p><b>${m.label}</b> <span class="small muted">· due ${ui.date(m.due)}</span></p>
                      <p class="milestone__meta">
                        <span class="badge ${m.released ? "badge--solid" : "badge--outline"}">${icon(m.released ? "checkCircle" : "lock", { size: 15 })}${ui.sbd(m.funding)} ${m.released ? "released" : "not released yet"}</span>
                        ${REPORT[m.report](m)}
                      </p>
                    </div>
                  </li>`;
                })}
              </ol>
            </section>`;
          })}
        </div>`;
    },
  });
})();
