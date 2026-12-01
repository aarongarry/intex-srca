/*
  Field app: Home.

  What a field worker needs first, in order:
  1. Is my work safe? (status card: saved on phone / sending / all sent, in plain words)
  2. The one big action: Record New Report (works with no signal)
  3. Anything that needs me (a report that couldn't send, or one the office sent back)
  4. How much I've done today and this week, and my last three reports
  5. "Add to home screen", only when the phone says the app can be installed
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

  function statusCard() {
    var c = F.connection(), n = F.waitingCount(), st = SRCA.sync.state;
    var title, text, cls;
    if (n && navigator.onLine === false) {
      cls = "offline"; title = ui.plural(n, "report", "reports") + " saved on this phone";
      text = "They're safe here and will send by themselves when you have signal.";
    } else if (st.running) {
      cls = "syncing"; title = c.text; text = "If the signal drops, it carries on later from where it stopped. Nothing is lost.";
    } else if (st.needsSignIn) {
      cls = "offline"; title = "Sign in to send your reports"; text = "Your reports are safe on this phone.";
    } else if (n) {
      cls = "offline"; title = ui.plural(n, "report", "reports") + " waiting to send";
      text = st.lastError || "They'll send by themselves when the signal is good enough.";
    } else {
      cls = "online"; title = "Everything is sent"; text = "Last sent " + F.lastSyncText() + ".";
    }
    return html`<section class="f-card sync-card sync-card--${cls}" aria-labelledby="sync-title">
      <span class="sync-card__icon" aria-hidden="true">${icon(cls === "online" ? "checkCircle" : cls === "syncing" ? "refresh" : n ? "phone" : "wifiOff", { size: 22 })}</span>
      <div>
        <h2 class="sync-card__title" id="sync-title">${title}</h2>
        <p class="sync-card__text">${text}</p>
        <a class="f-link" href="#/sync">${st.needsSignIn ? "Sign In" : "Sync"} ${icon("chevronRight", { size: 18 })}</a>
      </div>
    </section>`;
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
        <h1 class="f-title">${greeting()}, ${me.firstName}</h1>
        <p class="f-sub">${new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>

        <div class="f-section">${statusCard()}</div>

        <div class="f-section">
          ${draft ? html`
            <a class="btn btn--primary f-btn f-btn--big" href="#/new/${draft.step || ""}">${icon("edit", { size: 24 })}Finish Your Report</a>
            <p class="small muted center-note">You started a report${draft.projectName ? " for " + draft.projectName : ""}. It's kept on the phone.</p>` : html`
            <a class="btn btn--primary f-btn f-btn--big" href="#/new">${icon("plus", { size: 26 })}Record New Report</a>
            <p class="small muted center-note">Works with no signal. Reports save on the phone first.</p>`}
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
