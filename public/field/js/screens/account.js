/*
  Field app: Account (#/account), opened by tapping your initials in the top-right corner.

  Kept short on purpose. A field worker only needs to know:
  - who is signed in on this phone (name, email, role),
  - how long the phone stays signed in (so nobody worries about being logged out mid-trip),
  - what's stored on the phone (useful when a phone is nearly full),
  - the app version (so the office can ask "what version does it say?" when helping),
  - and a way to sign out.

  No password change or profile editing here: the office does that from the admin site.

  Signing out is blocked while reports are still waiting to send. Signing out wipes the
  phone's storage (S.clearAll), so unsent reports would be lost for good.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var F = SRCA.field, S = SRCA.store;

  // Field sessions last 30 days from sign-in (routes/auth.js FIELD_SESSION_MS).
  // Keep these two numbers the same if that ever changes.
  var SESSION_DAYS = 30;

  // Filled in by load() after the screen first draws, then the screen redraws.
  // null = still counting (shown as "…"), so the page never waits on IndexedDB to appear.
  var stored = null;   // { reports, photos, voice, bytes }
  var version = null;  // e.g. "6"
  var confirmSignOut = false;

  function mb(bytes) {
    if (bytes == null) return "…";
    return (bytes / (1024 * 1024)).toFixed(bytes < 1024 * 1024 ? 2 : 1) + " MB";
  }

  // Count what's still kept on the phone: reports not yet sent (or fixes waiting), and
  // the photos and voice notes attached to them. Sent reports are removed from the phone
  // automatically, so this is normally 0 after a good sync.
  function load() {
    return S.reports.all().then(function (list) {
      var c = { reports: list.length, photos: 0, voice: 0, bytes: null };
      list.forEach(function (r) {
        c.photos += (r.photos || []).length;
        c.voice += (r.voiceNotes || []).length;
      });
      stored = c;
      return S.usage();
    }).then(function (bytes) {
      stored.bytes = bytes;
      // The app version is the service worker's cache name ("srca-field-v6"), so there is
      // only one place to bump it (sw.js VERSION) and this screen can never disagree with
      // what the phone actually has.
      return window.caches ? caches.keys() : [];
    }).then(function (keys) {
      var mine = keys.filter(function (k) { return /^srca-field-v\d+$/.test(k); }).sort();
      version = mine.length ? mine[mine.length - 1].replace("srca-field-v", "") : "";
    }).catch(function () { /* show what we have; never block the screen */ });
  }

  // "Dec 31" style date the phone stops being signed in. Uses the sign-in time saved on
  // this phone (signin.js); if that's missing (signed in before this screen existed),
  // fall back to the last sign-in time the server sent with the user.
  function signedInUntil(me) {
    var from = S.signedInAt.get(null) || me.lastLoginAt;
    if (!from) return null;
    var until = new Date(new Date(from).getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    return until.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  // Plain-words storage line: "3 reports and 5 photos saved" / "Nothing waiting".
  function storedText() {
    if (!stored) return "…";
    if (!stored.reports) return "Nothing waiting · all sent";
    var parts = [ui.plural(stored.reports, "report", "reports")];
    if (stored.photos) parts.push(ui.plural(stored.photos, "photo", "photos"));
    if (stored.voice) parts.push(ui.plural(stored.voice, "voice note", "voice notes"));
    return parts.join(", ") + " saved";
  }

  F.register("account", {
    title: "Account",
    render: function () {
      var me = F.me(), until = signedInUntil(me), waiting = F.waitingCount();
      return html`
        <a class="back-link f-link" href="#/home">${icon("chevronLeft", { size: 20 })}Home</a>

        <div class="account-head">
          <span class="avatar account-head__avatar" aria-hidden="true">${ui.initials(me.name)}</span>
          <div>
            <h1 class="f-title account-head__name">${me.name}</h1>
            <p class="muted">${me.email}</p>
          </div>
        </div>

        <section class="f-card f-section" aria-label="Account details">
          <dl class="summary">
            <div><dt>Role</dt><dd>${me.roleName || "Field staff"}</dd></div>
            <div><dt>Signed in until</dt><dd>${until ? until : "30 days after you sign in"}</dd></div>
            <div><dt>On this phone</dt><dd>${storedText()}</dd></div>
            <div><dt>Space used</dt><dd>${mb(stored && stored.bytes)}</dd></div>
          </dl>
        </section>

        <section class="f-section">
          ${waiting ? html`
            <!-- Shown up front (not only after tapping) so nobody signs out by mistake
                 and so they know why the button won't work yet. -->
            <div class="notice notice--warning">${icon("warning")}<span>${ui.plural(waiting, "report is", "reports are")} still waiting to send. Signing out would delete ${waiting === 1 ? "it" : "them"}, so send ${waiting === 1 ? "it" : "them"} first.</span></div>
            <a class="btn btn--primary f-btn f-section" href="#/sync">${icon("cloudUp", { size: 22 })}Go to Sync</a>` : ""}
          <button type="button" class="btn ${confirmSignOut ? "btn--danger" : "btn--outline"} f-btn f-btn--big f-section" data-signout ${waiting ? ui.raw("disabled") : ""}>
            ${icon("logout", { size: 22 })}${confirmSignOut ? "Tap Again to Sign Out" : "Sign Out"}</button>
          ${confirmSignOut ? html`<p class="small muted center-note">You'll need signal and your password to sign back in.</p>` : ""}
        </section>

        <p class="small muted center-note f-section">SR&amp;C Field${version ? " · version " + version : ""}</p>`;
    },
    mount: function (page) {
      if (!stored) load().then(F.refresh);

      var btn = page.querySelector("[data-signout]");
      btn.addEventListener("click", function () {
        // Double-check at tap time: a report could have been saved since the screen drew.
        if (F.waitingCount()) { F.refresh(); return; }
        // Two taps, so a stray thumb in a bumpy truck doesn't sign anyone out.
        if (!confirmSignOut) { confirmSignOut = true; F.refresh(); return; }
        confirmSignOut = false;
        btn.setAttribute("aria-busy", "true");
        // Tell the server first (ends the 30-day session); if there's no signal the phone
        // still forgets everything, which is what matters on a shared phone.
        SRCA.api.post("/api/auth/logout").catch(function () {}).then(S.clearAll).then(function () {
          stored = null; version = null;
          location.hash = "#/signin";
          F.refresh();
        });
      });
    },
  });

  // Leaving the screen cancels a half-done "tap again", so it isn't still armed next visit.
  window.addEventListener("hashchange", function () { confirmSignOut = false; });

  // Keep the counts right after each sync (sent reports leave the phone). Only redraw when
  // Account is the screen showing, so we never redraw a report form someone is typing in.
  SRCA.sync.onChange(function (st) {
    if (st.running) return;
    if (location.hash === "#/account") load().then(F.refresh);
    else stored = null; // recount next time Account opens
  });
})();
