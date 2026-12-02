/*
  Field app: Home.

  What a field worker needs first, in order:
  1. The one big action: Record New Report (works with no signal)
  2. Anything that needs me (a report that couldn't send, or one the office sent back)
  3. How much I've done today and this week, and my last three reports
  4. "Add to home screen", only when the phone says the app can be installed

  "Is my work safe / did it send?" is answered by the status bar at the top of every screen
  (field-app.js connection()), which opens Sync. Home used to repeat it in a big card; that
  was removed so Home is about reporting, and so there's one place to look, not two.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var F = SRCA.field, S = SRCA.store;

  function todayIso() { var d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function mondayIso() {
    var d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function greeting() {
    var h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }

  F.register("home", {
    title: "Home",
    render: function () {
      var me = F.me(), all = F.myReports(), today = todayIso(), monday = mondayIso();
      var todayCount = all.filter(function (r) { return r.date === today; }).length;
      var weekCount = all.filter(function (r) { return r.date >= monday; }).length;
      var attention = F.needsAction();
      var draft = S.draft.get(null);
      var canInstall = !!F.installEvent();

      return html`
        <!-- Just the greeting: the date and helper notes were removed to keep Home clean.
             The phone already shows the date, and "works with no signal" is shown by the
             status bar when it matters (it says "No signal · you can still record reports"). -->
        <h1 class="f-title">${greeting()}, ${me.firstName}</h1>

        <div class="f-section">
          ${draft ? html`
            <a class="btn btn--primary f-btn f-btn--big" href="#/new/${draft.step || ""}">${icon("edit", { size: 24 })}Finish Your Report</a>
            <p class="small muted center-note">You started a report${draft.projectName ? " for " + draft.projectName : ""}. It's kept on the phone.</p>` : html`
            <a class="btn btn--primary f-btn f-btn--big" href="#/new">${icon("plus", { size: 26 })}Record New Report</a>`}
        </div>

        ${attention.length ? html`
          <section class="f-section" aria-labelledby="attn-title">
            <h2 class="f-h2" id="attn-title">Needs You</h2>
            <ul role="list" class="rows">${attention.slice(0, 3).map(row)}</ul>
          </section>` : ""}

        <section class="f-section" aria-labelledby="today-title">
          <h2 class="f-h2" id="today-title">Your Work</h2>
          <div class="today">
            <div class="f-card"><p class="today__num">${todayCount}</p><p class="today__label">${todayCount === 1 ? "report" : "reports"} today</p></div>
            <div class="f-card"><p class="today__num">${weekCount}</p><p class="today__label">this week</p></div>
          </div>
        </section>

        <section class="f-section" aria-labelledby="recent-title">
          <h2 class="f-h2" id="recent-title">Recent Reports</h2>
          ${all.length ? html`<ul role="list" class="rows">${all.slice(0, 3).map(row)}</ul>
            <a class="f-link" href="#/entries">See All My Reports ${icon("chevronRight", { size: 18 })}</a>`
            : html`<p class="muted">No reports yet. Tap <b>Record New Report</b> to start.</p>`}
        </section>

        ${canInstall ? html`<section class="f-card install f-section" aria-labelledby="install-title" data-install>
          <span class="install__icon" aria-hidden="true">${ui.raw(SRCA.MARK_COLOUR)}</span>
          <div><h2 class="install__title" id="install-title">Add SR&amp;C Field to your home screen</h2>
            <p class="install__text">Opens like an app, even with no signal.</p></div>
          <div class="install__actions">
            <button type="button" class="btn btn--ghost f-btn" data-install-later>Not Now</button>
            <button type="button" class="btn btn--primary f-btn" data-install-add>Add</button>
          </div>
        </section>` : ""}`;
    },
    mount: function (page) {
      var later = page.querySelector("[data-install-later]");
      if (later) later.addEventListener("click", function () { F.clearInstallEvent(); page.querySelector("[data-install]").remove(); });
      var add = page.querySelector("[data-install-add]");
      if (add) add.addEventListener("click", function () {
        var ev = F.installEvent();
        if (!ev) return;
        ev.prompt(); // the phone's own "Install app?" question
        ev.userChoice.then(function () { F.clearInstallEvent(); F.refresh(); });
      });
    },
  });

  // One report row (shared by Home and My reports through SRCA.field.row).
  function row(r) {
    return html`<li><a class="row" href="#/entries/${r.id}">
      <span class="row__icon" aria-hidden="true">${icon(F.typeIcon(r.type), { size: 22 })}</span>
      <span><span class="row__title">${r.project}</span>
        <span class="row__meta">${F.typeLabel(r.type)} · ${ui.shortDate(r.date)}${r.photos ? " · " + ui.plural(r.photos, "photo") : ""}</span>
        ${F.status(r)}</span>
      <span class="row__chev" aria-hidden="true">${icon("chevronRight", { size: 22 })}</span>
    </a></li>`;
  }
  F.row = row;
})();
