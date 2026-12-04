/* Daily work comes first. Approved public results use the same data as the public site. */
(function () {
  "use strict";
  const { html, number, plural, date, sbd } = SRCA.ui;
  const A = SRCA.admin;
  let state;

  A.invalidateDashboard = () => { state = null; };

  // The header greets the person by first name, like the field app's home screen.
  function greeting() {
    const h = new Date().getHours();
    const first = (A.me()?.name || "").split(" ")[0];
    return (h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening") + (first ? ", " + first : "");
  }
  const today = () => new Date().toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" });

  // One number in the header strand: a big figure and what it counts, linking to that list.
  // "Needs attention" counts are gold and say so in words, so colour is never the only cue.
  function work(count, label, href, alert = false) {
    return html`<li><a class="dash-strand__item${alert ? " is-alert" : ""}" href="${href}">
      <span class="dash-strand__num">${number(count)}</span>
      <span class="dash-strand__label">${label}</span></a></li>`;
  }

  A.register("dashboard", {
    title: "Dashboard",
    render() {
      const current = state?.userId === A.me()?.id ? state : null;
      const d = current?.data;
      return html`
        <section class="dash-hero" aria-labelledby="dash-title">
          <h1 class="page-title dash-hero__title" id="dash-title" tabindex="-1">${greeting()}</h1>
          <p class="dash-hero__date">${today()}</p>
          ${d ? html`<ul class="dash-strand">
            ${work(d.kpis.openInquiries, "inquiries need a reply", "#/crm?view=needs-reply")}
            ${work(d.kpis.overdue, "overdue for a reply", "#/crm?view=overdue", d.kpis.overdue > 0)}
            ${work(d.kpis.entriesPending, "field reports to review", "#/field-review")}
            ${d.kpis.conflicts ? work(d.kpis.conflicts, "sync conflicts to resolve", "#/field-review?tab=conflict", true) : ""}
          </ul>` : ""}
        </section>
        ${current?.error ? html`<p role="alert">Could not load the dashboard.
          <button type="button" class="btn btn--compact btn--outline" data-retry>Try again</button></p>` : ""}
        ${!d && !current?.error ? html`<p role="status">Loading dashboard…</p>` : ""}
        ${d ? html`
        <div class="dash-grid">
          <section class="card" aria-labelledby="waiting-title">
            <div class="card__head">
              <h2 class="card__title" id="waiting-title">Inquiries needing a reply</h2>
              <a class="card__link" href="#/crm?view=needs-reply">View inquiries</a>
            </div>
            ${d.kpis.overdue ? html`<p class="small"><a href="#/crm?view=overdue">${number(d.kpis.overdue)} overdue</a> · 5 business days without a reply</p>` : ""}
            ${d.waiting.length ? html`<ul class="dashboard-list">
              ${d.waiting.map(row => html`<li><a href="#/crm?item=${row.inquiryId}">
                <span><strong>${row.name}</strong><small>${[row.org, row.ownerName || "Unassigned"].filter(Boolean).join(" · ")}</small></span>
                <small>${row.waitingDays ? plural(row.waitingDays, "business day") : "Under 1 business day"}</small>
              </a></li>`)}
            </ul>` : html`<p class="muted">No inquiries need a reply.</p>`}
          </section>
          <section class="card" aria-labelledby="review-title">
            <div class="card__head">
              <h2 class="card__title" id="review-title">Field reports to review</h2>
              <a class="card__link" href="#/field-review">View field review</a>
            </div>
            ${d.kpis.conflicts ? html`<p class="small"><a href="#/field-review?tab=conflict">${plural(d.kpis.conflicts, "sync conflict")}</a> to resolve</p>` : ""}
            ${d.reviewQueue.length ? html`<ul class="dashboard-list">
              ${d.reviewQueue.map(row => html`<li><a href="#/field-review/${row.entryId}${row.conflict ? "/conflict" : ""}">
                <span><strong>${row.project}</strong><small>${row.community}${row.conflict ? " · Sync conflict" : ""}</small></span>
                <small>${date(row.submitted)}</small>
              </a></li>`)}
            </ul>` : html`<p class="muted">No reports waiting for review.</p>`}
          </section>
        </div>
        <section class="card dashboard-results" aria-labelledby="impact-title">
          <div class="card__head"><h2 class="card__title" id="impact-title">Public impact</h2></div>
          ${d.impact.length ? html`<div class="table-wrap"><table class="table">
            <thead><tr><th scope="col">Result</th><th scope="col" class="num">Total</th><th scope="col">As of</th></tr></thead>
            <tbody>${d.impact.map(row => html`<tr><td>${row.name}</td>
              <td class="num">${row.unit === "SBD" ? sbd(row.total) : number(row.total) + " " + row.unit}</td>
              <td>${date(row.asOf)}</td></tr>`)}</tbody>
          </table></div>` : html`<p class="muted">No approved results yet.</p>`}
        </section>` : ""}
      `;
    },
    mount(view) {
      const userId = A.me()?.id;
      if (!userId) return;
      async function load() {
        const request = { userId, data: state?.userId === userId ? state.data : null, loading: true };
        state = request;
        try {
          request.data = await SRCA.api.get("/api/admin/dashboard");
          request.fetchedAt = Date.now();
        } catch {
          request.error = true;
        } finally {
          request.loading = false;
          if (state === request && SRCA.ui.parseHash().path === "dashboard") A.refresh();
        }
      }
      view.querySelector("[data-retry]")?.addEventListener("click", load);
      if (state?.userId !== userId || (!state.loading && !state.error && Date.now() - state.fetchedAt > 30_000)) load();
    },
  });
})();
