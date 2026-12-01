/*
  Field app: Home.

  What a field officer needs first thing, in order:
  1. Is my work safe? (sync status card, which says plainly that entries are saved on the phone)
  2. The one big action: Record New Entry (works with no signal)
  3. How much I've done today and this week
  4. My last three entries and where each one stands
  Plus a one-time "Add to home screen" banner at the bottom, so the app opens like an installed app
  without pushing the main action below the first screen.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var F = SRCA.field, M = window.SRCA_MOCK;

  function weekStart(iso) {
    var d = new Date(iso + "T00:00:00Z");
    return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
  }

  function syncCard() {
    var n = F.waiting().length, mb = F.photosWaitingMB();
    var c = F.conn();
    var content = {
      offline: { icon: "wifiOff", title: ui.plural(n, "entry", "entries") + " saved on this phone",
        text: "They're safe here and will upload by themselves when you have signal. " + (mb ? mb.toFixed(1) + " MB of photos waiting." : "") },
      syncing: { icon: "refresh", title: "Uploading 1 of " + n + "…",
        text: "If the signal drops, it picks up where it stopped. Nothing is lost." },
      online: { icon: "checkCircle", title: "Everything is uploaded",
        text: "Last sync today at 10:42." },
    }[c];
    return html`<section class="f-card sync-card sync-card--${c}" aria-labelledby="sync-title">
      <span class="sync-card__icon" aria-hidden="true">${icon(content.icon, { size: 22 })}</span>
      <div>
        <h2 class="sync-card__title" id="sync-title">${content.title}</h2>
        <p class="sync-card__text">${content.text}</p>
        <a class="f-link" href="#/sync">Sync &amp; Settings ${icon("chevronRight", { size: 18 })}</a>
      </div>
    </section>`;
  }

  F.register("home", {
    title: "Home",
    render: function () {
      var today = M.meta.today, monday = weekStart(today);
      var mine = F.myEntries();
      var todayCount = mine.filter(function (e) { return e.date === today; }).length;
      var weekCount = mine.filter(function (e) { return e.date >= monday; }).length;
      var showInstall = !sessionStorage.getItem("srca-field-install-hidden");

      return html`
        <h1 class="f-title">Good morning, ${F.me.name.split(" ")[0]}</h1>
        <p class="f-sub">${ui.longDay(today).replace(/, \d{4}$/, "")} · ${F.me.area}</p>



        <div class="f-section">${syncCard()}</div>

        <div class="f-section">
          <a class="btn btn--primary f-btn f-btn--big" href="#/new">${icon("plus", { size: 26 })}Record New Entry</a>
          <p class="small muted" style="margin-top:8px;text-align:center">Works with no signal. Entries save on the phone first.</p>
        </div>

        <section class="f-section" aria-labelledby="today-title">
          <h2 class="f-h2" id="today-title">Your Work</h2>
          <div class="today">
            <div class="f-card"><p class="today__num">${todayCount}</p><p class="today__label">${todayCount === 1 ? "entry" : "entries"} today</p></div>
            <div class="f-card"><p class="today__num">${weekCount}</p><p class="today__label">this week</p></div>
          </div>
        </section>

        <section class="f-section" aria-labelledby="recent-title">
          <h2 class="f-h2" id="recent-title">Recent Entries</h2>
          <ul role="list" class="rows">
            ${mine.slice(0, 3).map(function (e) {
              return html`<li><a class="row" href="#/entries/${e.id}">
                <span class="row__icon" aria-hidden="true">${icon(F.typeIcon(e.type), { size: 22 })}</span>
                <span><span class="row__title">${F.subject(e)}</span>
                  <span class="row__meta" style="display:block">${F.typeLabel(e.type)} · ${ui.shortDate(e.date)}</span>
                  ${F.status(e)}</span>
                <span class="row__chev" aria-hidden="true">${icon("chevronRight", { size: 22 })}</span>
              </a></li>`;
            })}
          </ul>
          <a class="f-link" href="#/entries">See All My Entries ${icon("chevronRight", { size: 18 })}</a>
        </section>

        <!-- Install prompt sits last: the first screen is kept for status and the main action. -->
        ${showInstall ? html`<section class="f-card install f-section" aria-labelledby="install-title" data-install>
          <span class="install__icon" aria-hidden="true">${ui.raw(SRCA.MARK_COLOUR)}</span>
          <div><h2 class="install__title" id="install-title">Add SR&amp;C Field to your home screen</h2>
            <p class="install__text">Opens like an app, straight to your entries.</p></div>
          <div class="install__actions">
            <button type="button" class="btn btn--ghost f-btn" data-install-later>Not Now</button>
            <button type="button" class="btn btn--primary f-btn" data-install-add>Add</button>
          </div>
        </section>` : ""}`;
    },
    mount: function (page) {
      var later = page.querySelector("[data-install-later]");
      if (later) later.addEventListener("click", function () {
        sessionStorage.setItem("srca-field-install-hidden", "1");
        page.querySelector("[data-install]").remove();
        page.querySelector('a[href="#/entries"].f-link').focus();
      });
      var add = page.querySelector("[data-install-add]");
      if (add) add.addEventListener("click", function () {
        F.toast("Prototype: your phone would ask to add SR&C Field to the home screen.", "phone");
      });
    },
  });
})();
