/*
  Two-step sign-in (MFA) for your own account: #/security
  Opened by clicking your name in the top bar.

  Turning it on is three steps on one screen:
  1. Get an authenticator app on your phone (Google Authenticator, Microsoft
     Authenticator or Authy: all free).
  2. Scan the QR code (or type the key). The server made the secret and keeps it in your
     session only; nothing about your account has changed yet.
  3. Type the 6-digit code the app shows. Only a matching code turns MFA on, so a bad
     scan can never lock you out.

  Turning it off / moving to a new phone: an Admin resets it from Users & Roles. There's
  deliberately no "turn off" button here: someone who got into an open session shouldn't
  be able to remove the second step themselves.

  When REQUIRE_ADMIN_MFA is on (routes: middleware/auth.js), an Admin without MFA is
  brought here after signing in and can't open other screens until it's done.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin;

  // Setup in progress: { secret, qrSvg } from the server, kept across redraws.
  var setup = null;

  function statusOn() {
    return html`<section class="card mfa-card" aria-labelledby="mfa-status">
      <h2 id="mfa-status" class="mfa-card__title">${icon("checkCircle", { size: 22 })}Two-step sign-in is on</h2>
      <p>When you sign in, you'll enter your password and then the 6-digit code from your authenticator app.</p>
      <p class="small muted">New phone or lost your phone? Ask an Admin to reset two-step sign-in for your account from Users &amp; Roles. Then you can set it up again here.</p>
    </section>`;
  }

  function intro(required) {
    return html`<section class="card mfa-card" aria-labelledby="mfa-status">
      ${required ? html`<div class="notice notice--warning">${icon("lock")}<span><b>Admins need two-step sign-in.</b> Set it up to keep using the admin site. It takes about 2 minutes.</span></div>` : ""}
      <h2 id="mfa-status" class="mfa-card__title">${icon("shield", { size: 22 })}Two-step sign-in is off</h2>
      <p>With it on, signing in needs your password <b>and</b> a code from your phone. A stolen or guessed password alone isn't enough to get into donor records or children's consent forms.</p>
      <button type="button" class="btn btn--primary" data-start>${icon("shield", { size: 18 })}Set Up Two-Step Sign-In</button>
      <p class="small" role="alert" data-error hidden></p>
    </section>`;
  }

  function steps() {
    return html`<section class="card mfa-card" aria-labelledby="mfa-setup">
      <h2 id="mfa-setup" class="mfa-card__title">${icon("shield", { size: 22 })}Set up two-step sign-in</h2>
      <ol class="mfa-steps">
        <li><p><b>Get an authenticator app</b> on your phone if you don't have one: Google Authenticator, Microsoft Authenticator or Authy (all free).</p></li>
        <li><p><b>Scan this code</b> with the app (tap <i>+</i> or <i>Add account</i>).</p>
          <div class="mfa-qr" role="img" aria-label="QR code for your authenticator app">${ui.raw(setup.qrSvg)}</div>
          <p class="small">Can't scan? Choose "enter a setup key" in the app and type:</p>
          <p class="mfa-key"><code>${setup.secret}</code></p></li>
        <li><p><b>Type the 6-digit code</b> the app now shows for SR&amp;C Admin.</p>
          <form class="mfa-confirm" data-confirm novalidate>
            <label class="field__label" for="mfa-setup-code">Code from your app</label>
            <input class="input otp" id="mfa-setup-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code"
              pattern="[0-9]{6}" maxlength="6" spellcheck="false" placeholder="123456" aria-describedby="mfa-setup-hint">
            <span class="field__hint" id="mfa-setup-hint">The code changes every 30 seconds. Use the newest one.</span>
            <p class="small" role="alert" data-error hidden></p>
            <div class="mfa-actions">
              <button type="button" class="btn btn--ghost" data-cancel>Cancel</button>
              <button type="submit" class="btn btn--primary">${icon("check", { size: 18 })}Turn On</button>
            </div>
          </form></li>
      </ol>
    </section>`;
  }

  A.register("security", {
    title: "Two-Step Sign-In",
    render: function () {
      var me = A.me();
      return html`<div class="page-head"><div>
          <h1 class="page-title">Two-Step Sign-In</h1>
          <p class="page-sub">${me.name} · ${me.email}</p>
        </div></div>
        ${me.mfaEnrolled ? statusOn() : setup ? steps() : intro(me.mfaSetupRequired)}`;
    },
    mount: function (page) {
      function showError(message) {
        var box = page.querySelector("[data-error]");
        box.textContent = message;
        box.hidden = false;
      }

      var start = page.querySelector("[data-start]");
      if (start) start.addEventListener("click", function () {
        if (start.getAttribute("aria-busy") === "true") return;
        start.setAttribute("aria-busy", "true");
        SRCA.api.post("/api/auth/mfa/setup").then(function (data) {
          setup = data;
          A.refresh();
          var code = document.getElementById("mfa-setup-code");
          if (code) code.focus();
        }, function (err) {
          start.removeAttribute("aria-busy");
          showError(err.message);
        });
      });

      var cancel = page.querySelector("[data-cancel]");
      if (cancel) cancel.addEventListener("click", function () { setup = null; A.refresh(); });

      var form = page.querySelector("[data-confirm]");
      if (form) {
        var code = form.querySelector("#mfa-setup-code");
        code.addEventListener("input", function () { code.value = code.value.replace(/\D/g, "").slice(0, 6); });
        form.addEventListener("submit", function (e) {
          e.preventDefault();
          var btn = form.querySelector("[type=submit]");
          if (btn.getAttribute("aria-busy") === "true") return;
          if (!/^\d{6}$/.test(code.value)) { showError("Enter the 6-digit code from your authenticator app."); return; }
          btn.setAttribute("aria-busy", "true");
          SRCA.api.post("/api/auth/mfa/confirm", { code: code.value }).then(function (data) {
            setup = null;
            A.toast("Two-step sign-in is on. You'll need your phone next time you sign in.", "shield");
            A.updateMe(data.user);
          }, function (err) {
            btn.removeAttribute("aria-busy");
            // Took longer than 10 minutes: start over with a fresh QR code.
            if (err.data && err.data.restart) { setup = null; A.refresh(); A.toast(err.message, "clock"); return; }
            showError(err.message);
            code.value = "";
            code.focus();
          });
        });
      }
    },
  });
})();
