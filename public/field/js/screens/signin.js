/*
  Field app: sign in (and the MFA code step, if the account uses it).

  Sent with { device: "field" } so the server keeps the phone signed in for 30 days:
  workers may be out of signal for days, and their reports should send by themselves
  the moment the phone reconnects, without anyone typing a password.

  The first sign-in needs signal (the phone has to download the project list). After
  that the app opens and records reports with no signal at all.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var F = SRCA.field, S = SRCA.store;

  var step = "password"; // or "code"

  function afterSignIn(user) {
    S.me.set(user);
    // Remember when: the session lasts 30 days from now, shown on the Account screen.
    S.signedInAt.set(new Date().toISOString());
    // Download projects and questions now, while we know there's signal.
    return SRCA.sync.refreshSetup().then(function () {
      step = "password";
      location.hash = "#/home";
      SRCA.sync.run();
    });
  }

  F.register("signin", {
    title: "Sign in",
    render: function () {
      var offline = navigator.onLine === false;
      return html`
        <div class="signin">
          <div class="signin__brand">${ui.raw(SRCA.MARK_COLOUR)}<span>SR&amp;C Field</span></div>
          <h1 class="f-title">${step === "code" ? "Enter Your Code" : "Sign In"}</h1>
          <p class="f-sub">${step === "code" ? "Open your authenticator app and type the 6 numbers for SR&C." : "Use the email and password the office gave you."}</p>
          ${offline ? html`<div class="notice notice--warning f-section">${icon("wifiOff")}<span>You need signal the first time you sign in. After that the app works without signal.</span></div>` : ""}
          <div class="notice notice--danger f-section" role="alert" data-error hidden>${icon("warning")}<span data-error-text></span></div>
          ${step === "code" ? html`
            <form class="f-form" data-code novalidate>
              <div class="field">
                <label class="field__label" for="code">6-number code</label>
                <input class="input otp" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required>
              </div>
              <button class="btn btn--primary f-btn f-btn--big" type="submit">Sign In</button>
              <button class="btn btn--ghost f-btn" type="button" data-back>Start Again</button>
            </form>` : html`
            <form class="f-form" data-login novalidate>
              <div class="field">
                <label class="field__label" for="email">Email</label>
                <input class="input" id="email" name="email" type="email" autocomplete="username" spellcheck="false" required>
              </div>
              <div class="field">
                <label class="field__label" for="password">Password</label>
                <input class="input" id="password" name="password" type="password" autocomplete="current-password" required>
              </div>
              <button class="btn btn--primary f-btn f-btn--big" type="submit">Sign In</button>
              <p class="small muted">Forgot your password? Ask the SR&amp;C office.</p>
            </form>`}
        </div>`;
    },
    mount: function (page) {
      function showError(msg) {
        var box = page.querySelector("[data-error]");
        box.querySelector("[data-error-text]").textContent = msg;
        box.hidden = false;
      }
      function busy(btn, on) { if (on) btn.setAttribute("aria-busy", "true"); else btn.removeAttribute("aria-busy"); }

      var login = page.querySelector("[data-login]");
      if (login) login.addEventListener("submit", function (e) {
        e.preventDefault();
        var btn = login.querySelector("[type=submit]");
        if (btn.getAttribute("aria-busy")) return;
        var email = login.email.value.trim(), password = login.password.value;
        if (!email || !password) return showError("Enter your email and password.");
        busy(btn, true);
        SRCA.api.post("/api/auth/login", { email: email, password: password, device: "field" })
          .then(function (res) {
            if (res.mfaRequired) { step = "code"; F.refresh(); return; }
            return afterSignIn(res.user);
          })
          .catch(function (err) { busy(btn, false); showError(err.message); login.password.value = ""; login.password.focus(); });
      });

      var codeForm = page.querySelector("[data-code]");
      if (codeForm) {
        codeForm.code.focus();
        codeForm.code.addEventListener("input", function () { codeForm.code.value = codeForm.code.value.replace(/\D/g, "").slice(0, 6); });
        codeForm.addEventListener("submit", function (e) {
          e.preventDefault();
          var btn = codeForm.querySelector("[type=submit]");
          if (btn.getAttribute("aria-busy")) return;
          busy(btn, true);
          SRCA.api.post("/api/auth/mfa", { code: codeForm.code.value })
            .then(function (res) { return afterSignIn(res.user); })
            .catch(function (err) {
              busy(btn, false);
              if (err.data && err.data.restart) { step = "password"; F.refresh(); return; }
              showError(err.message);
            });
        });
        page.querySelector("[data-back]").addEventListener("click", function () { step = "password"; F.refresh(); });
      }
    },
  });
})();
