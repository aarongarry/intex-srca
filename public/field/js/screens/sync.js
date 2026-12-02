/*
  Field app: Sync.

  The "is my work safe?" screen. Plain answers to:
  - How many reports are still on this phone, and how much data they'll use to send?
  - Is it sending now? When did it last send?
  - What to do if it can't send (no signal, signed out).
  Plus "Send Now", "Update Project List", and signing out (blocked while reports are
  waiting, so nobody loses unsent work by signing out).
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var F = SRCA.field, S = SRCA.store, Sync = SRCA.sync;

  var bytesWaiting = null, storageUsed = null, confirmSignOut = false;

  function mb(bytes) { return bytes == null ? "…" : (bytes / (1024 * 1024)).toFixed(bytes < 1024 * 1024 ? 2 : 1) + " MB"; }

  // Size of photos and voice notes still to send (what this will cost in data).
  function measure() {
    return S.reports.all().then(function (list) {
      var ids = [];
      list.filter(function (r) { return r.state === "waiting" && r.kind === "new"; }).forEach(function (r) {
        r.photos.forEach(function (p) { ids.push(p.id); });
        (r.voiceNotes || []).forEach(function (v) { ids.push(v.id); });
      });
      return Promise.all(ids.map(function (id) { return S.photos.get(id); }));
    }).then(function (files) {
      bytesWaiting = files.reduce(function (n, f) {
        if (!f) return n;
        return n + (f.full ? f.full.size + f.thumb.size : 0) + (f.blob ? f.blob.size : 0);
      }, 0);
      return S.usage();
    }).then(function (u) { storageUsed = u; });
  }

  F.register("sync", {
    title: "Sync",
    render: function () {
      var st = Sync.state, n = F.waitingCount(), c = F.connection(), me = F.me();
      var setup = S.setup.get(null);
      return html`
        <h1 class="f-title">Sync</h1>
        <p class="pill-inline pill--${c.cls} f-section">${icon(c.icon, { size: 18 })}${c.text}</p>

        ${st.needsSignIn ? html`<div class="notice notice--warning f-section">${icon("lock")}<span>You've been signed out. Your reports are safe on this phone. Sign in again to send them.</span></div>
          <button type="button" class="btn btn--primary f-btn" data-resign>Sign In Again</button>` : ""}
        ${st.lastError && !st.needsSignIn && n ? html`<p class="small muted f-section">${st.lastError} It will try again by itself.</p>` : ""}

        <section class="f-card f-section">
          <dl class="summary">
            <div><dt>Waiting to send</dt><dd>${ui.plural(n, "report", "reports")}</dd></div>
            ${n ? html`<div><dt>Data needed to send</dt><dd>About ${mb(bytesWaiting)}</dd></div>` : ""}
            <div><dt>Last sent</dt><dd>${F.lastSyncText()}</dd></div>
            <div><dt>Project list updated</dt><dd>${setup ? new Date(setup.fetchedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Not downloaded yet"}</dd></div>
            <div><dt>Space used on phone</dt><dd>${mb(storageUsed)}</dd></div>
          </dl>
        </section>

        <button type="button" class="btn btn--primary f-btn f-btn--big f-section" data-send ${st.running ? ui.raw('aria-busy="true"') : ""}>
          ${icon("cloudUp", { size: 24 })}${st.running ? (st.progress ? st.progress.label : "Sending…") : "Send Now"}</button>
        <p class="small muted center-note">Reports send by themselves when there's signal. Use this if you've just found signal and want them to go now.</p>
        <button type="button" class="btn btn--outline f-btn f-section" data-setup>${icon("refresh", { size: 22 })}Update Project List</button>

        <section class="f-section">
          <h2 class="f-h2">Signed In</h2>
          <p>${me.name}<br><span class="muted small">${me.email}</span></p>
          <button type="button" class="btn btn--ghost f-btn" data-signout>${icon("logout", { size: 22 })}${confirmSignOut ? "Tap again to sign out" : "Sign Out"}</button>
          <p class="small muted" data-signout-msg role="status"></p>
        </section>`;
    },
    mount: function (page) {
      if (bytesWaiting === null) measure().then(F.refresh);
      page.querySelector("[data-send]").addEventListener("click", function () {
        if (navigator.onLine === false) { F.toast("No signal right now. Your reports are safe on this phone.", "wifiOff"); return; }
        Sync.run().then(function () { return measure(); }).then(F.refresh);
      });
      page.querySelector("[data-setup]").addEventListener("click", function () {
        var b = this;
        b.setAttribute("aria-busy", "true");
        Sync.refreshSetup().then(function () { F.toast("Project list updated.", "checkCircle"); }, function (err) { F.toast(err.message, "warning"); })
          .then(function () { b.removeAttribute("aria-busy"); F.refresh(); });
      });
      var re = page.querySelector("[data-resign]");
      if (re) re.addEventListener("click", function () {
        // Keep reports and photos; only forget the signed-in user so the sign-in screen shows.
        S.me.set(null);
        location.hash = "#/signin";
      });
      page.querySelector("[data-signout]").addEventListener("click", function () {
        var msg = page.querySelector("[data-signout-msg]");
        if (F.waitingCount()) {
          msg.textContent = "You have reports that haven't been sent yet. Send them before signing out, or they'll be lost.";
          return;
        }
        if (!confirmSignOut) { confirmSignOut = true; F.refresh(); return; }
        confirmSignOut = false;
        SRCA.api.post("/api/auth/logout").catch(function () {}).then(S.clearAll).then(function () {
          location.hash = "#/signin";
          F.refresh();
        });
      });
    },
  });

  // Keep the numbers fresh after each sync run.
  Sync.onChange(function (st) { if (!st.running) measure(); });
})();
