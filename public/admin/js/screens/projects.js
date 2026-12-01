/*
  Projects & businesses.

  - #/projects                 projects grouped by pillar (with place), and business profiles
  - #/projects/business/B-01   one business: revenue by month (SBD), staff, path to self-sustaining

  Businesses are SR&C's job-creation model: SR&C starts and runs a small business, hires
  community members, and hands over once it pays its own way. "Self-sustaining" progress
  is shown as a bar AND a milestone in words, so it never relies on the bar alone.
  People-served totals come only from approved field entries.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, D = A.data, M = window.SRCA_MOCK;
  var MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

  function approvedFor(field, id) {
    return M.fieldEntries.filter(function (e) { return e[field] === id && e.status === "approved"; });
  }

  function progress(b, label) {
    var s = b.selfSustaining;
    return html`<div class="sustain">
      <div class="sustain__top"><span class="small"><b>${s.pct}% self-sustaining</b></span><span class="small muted">${s.milestone}</span></div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.pct}" aria-label="${label || b.name} progress to self-sustaining">
        <div class="progress__bar" style="--value:${s.pct / 100}"></div>
      </div>
      <p class="small muted">Next milestone: ${s.next}</p>
    </div>`;
  }

  // Tiny trend line (decorative). The words beside it carry the meaning.
  function sparkline(values) {
    var max = Math.max.apply(null, values), min = Math.min.apply(null, values);
    var pts = values.map(function (v, i) {
      var x = (i / (values.length - 1)) * 116 + 2;
      var y = 34 - ((v - min) / (max - min || 1)) * 30;
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    return ui.raw('<svg class="spark" viewBox="0 0 120 38" width="120" height="38" aria-hidden="true" focusable="false"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  }

  function trendWords(rev) {
    // Compare the last full month (October) with June.
    var change = Math.round(((rev[4] - rev[0]) / rev[0]) * 100);
    return (change >= 0 ? "Up " : "Down ") + Math.abs(change) + "% from June to October";
  }

  A.register("projects", {
    title: "Projects & Businesses",
    render: function () {
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">Projects &amp; Businesses</h1>
          <p class="page-sub">Where the work happens. Figures come from approved field entries.</p>
        </div></div>

        <h2 class="section-h">Projects by Pillar</h2>
        <div class="pillar-groups">
          ${M.pillars.map(function (p) {
            var list = M.projects.filter(function (x) { return x.pillar === p.key; });
            return html`<section class="card" aria-labelledby="pg-${p.key}">
              <div class="card__head"><h3 class="card__title" id="pg-${p.key}">${p.label}</h3><span class="small muted">${ui.plural(list.length, "project")}</span></div>
              <ul role="list" class="project-list">
                ${list.map(function (x) {
                  var approved = approvedFor("projectId", x.id);
                  var people = approved.reduce(function (n, e) { return n + (e.metrics.peopleServed || 0); }, 0);
                  return html`<li>
                    <div><b>${x.name}</b>
                      <p class="small muted project-list__place">${icon("mapPin", { size: 14 })}${D.place(x.place)} · since ${ui.shortDate(x.started)} ${x.started.slice(0, 4)}</p></div>
                    <div class="project-list__nums">
                      <span class="badge ${x.status === "Active" ? "badge--success" : "badge--outline"}">${icon(x.status === "Active" ? "checkCircle" : "clock", { size: 14 })}${x.status}</span>
                      <span class="small">${people ? ui.plural(people, "person", "people") + " served (Nov)" : ui.plural(approved.length, "approved entry", "approved entries") + " (Nov)"}</span>
                    </div>
                  </li>`;
                })}
              </ul>
            </section>`;
          })}
        </div>

        <h2 class="section-h">Our Businesses</h2>
        <ul role="list" class="biz-grid">
          ${M.businesses.map(function (b) {
            var last = b.revenue[4];
            return html`<li class="card biz">
              <div class="biz__head">
                <span class="biz__icon" aria-hidden="true">${icon("store", { size: 22 })}</span>
                <div><h3 class="card__title"><a href="#/projects/business/${b.id}">${b.name}</a></h3>
                  <p class="small muted">${icon("mapPin", { size: 14 })} ${D.place(b.place)}</p></div>
              </div>
              <p>${b.what}</p>
              <dl class="biz__facts">
                <div><dt>People employed</dt><dd>${b.employees}</dd></div>
                <div><dt>Started</dt><dd>${ui.shortDate(b.started)} ${b.started.slice(0, 4)}</dd></div>
                <div><dt>October revenue</dt><dd>${ui.sbd(last)}</dd></div>
              </dl>
              <div class="biz__trend">${sparkline(b.revenue.slice(0, 5))}<span class="small">${trendWords(b.revenue)}</span></div>
              ${progress(b)}
            </li>`;
          })}
        </ul>`;
    },
  });

  A.register("business", {
    title: function (ctx) { var b = D.business(ctx.params.id); return b ? b.name : "Business"; },
    render: function (ctx) {
      var b = D.business(ctx.params.id);
      if (!b) return html`${A.backLink("#/projects", "Projects & Businesses")}<h1 class="page-title">Business Not Found</h1>`;
      var max = Math.max.apply(null, b.revenue);
      var entries = M.fieldEntries.filter(function (e) { return e.businessId === b.id && e.status; });
      return html`
        <div class="page-head"><div>
          ${A.backLink("#/projects", "Projects & Businesses")}
          <h1 class="page-title">${b.name}</h1>
          <p class="page-sub">${b.what} ${D.place(b.place)}.</p>
        </div></div>
        <div class="kpis">
          <article class="card kpi"><h2 class="kpi__label">${icon("users", { size: 18 })}People Employed</h2><p class="kpi__value">${b.employees}</p><p class="kpi__sub">Community members on the payroll</p></article>
          <article class="card kpi"><h2 class="kpi__label">${icon("chart", { size: 18 })}October Revenue</h2><p class="kpi__value">${ui.number(b.revenue[4])}</p><p class="kpi__sub">Solomon Islands dollars (SBD)</p></article>
          <article class="card kpi"><h2 class="kpi__label">${icon("calendar", { size: 18 })}Running Since</h2><p class="kpi__value kpi__value--sm">${ui.date(b.started)}</p></article>
          <article class="card kpi"><h2 class="kpi__label">${icon("checkCircle", { size: 18 })}Self-Sustaining</h2>${progress(b)}</article>
        </div>
        <div class="dash-grid">
          <section class="card" aria-labelledby="rev-title">
            <div class="card__head"><h2 class="card__title" id="rev-title">Monthly Revenue (SBD)</h2><span class="small muted">From business-metrics entries</span></div>
            <ol class="bars" role="list">
              ${b.revenue.map(function (v, i) {
                var partial = i === 5;
                return html`<li><span class="visually-hidden">${ui.monthLong(MONTHS[i])}: ${ui.sbd(v)}${partial ? " so far" : ""}</span>
                  <span class="bars__value" aria-hidden="true">${ui.number(Math.round(v / 100) / 10)}k</span>
                  <span class="bars__bar ${partial ? "bars__bar--partial" : ""}" style="--h:${Math.round((v / max) * 100)}%" aria-hidden="true"></span></li>`;
              })}
            </ol>
            <div class="bars-labels" aria-hidden="true">${MONTHS.map(function (m, i) { return html`<span>${ui.month(m)}${i === 5 ? "*" : ""}</span>`; })}</div>
            <p class="chart-note"><span class="key"><i class="partial"></i>* November so far</span><span>${trendWords(b.revenue)}</span></p>
          </section>
          <section class="card" aria-labelledby="be-title">
            <div class="card__head"><h2 class="card__title" id="be-title">Field Entries</h2></div>
            ${entries.length ? html`<ul role="list" class="feed">${entries.map(function (e) {
              return html`<li><span class="feed__icon" aria-hidden="true">${icon("clipboard", { size: 17 })}</span>
                <span><a href="#/field-review/${e.id}${e.status === "pending" ? "" : e.status === "conflict" ? "/conflict" : "?tab=" + e.status}">${e.id}</a> · ${D.entryType(e.type)}<br>${A.badges.entryStatus(e)} <span class="small muted">${ui.date(e.date)}</span></span></li>`;
            })}</ul>` : html`<p class="muted">No field entries yet.</p>`}
          </section>
        </div>`;
    },
  });
})();
