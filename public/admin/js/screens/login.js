/*
  Login + MFA (two steps), checked by the server (routes/auth.js).

  Step 1 sends email + password to POST /api/auth/login. If the account has MFA turned on,
  the server answers { mfaRequired: true } and we move to step 2, which sends the 6-digit
  authenticator code to POST /api/auth/mfa. Otherwise the user is signed in straight away.

  Why two steps: admin accounts can read donor contact details and children's consent
  records, so a password alone isn't enough once a staff member has enrolled in MFA.

  Error messages come from the server and are announced to screen readers (role="alert").

  Design: the left half reuses Draft 1's "island window" (photo clipped to a soft island
  shape inside a dotted reef ring) so the sign-in feels like the same brand as the site.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, M = window.SRCA_MOCK;

  var ISLAND = "M0.18,0.06 C0.34,-0.02 0.58,0.03 0.74,0.02 C0.9,0.01 1,0.14 0.99,0.32 C0.98,0.48 0.93,0.56 0.96,0.7 C0.99,0.86 0.88,0.99 0.68,0.98 C0.5,0.97 0.4,0.93 0.25,0.96 C0.09,0.99 -0.01,0.86 0.01,0.68 C0.03,0.54 0.08,0.47 0.05,0.33 C0.02,0.18 0.06,0.11 0.18,0.06 Z";
  var RING = "M18,6 C34,-2 58,3 74,2 C90,1 100,14 99,32 C98,48 93,56 96,70 C99,86 88,99 68,98 C50,97 40,93 25,96 C9,99 -1,86 1,68 C3,54 8,47 5,33 C2,18 6,11 18,6 Z";

  // Message shown above the form (e.g. "Your sign-in timed out") after a redirect back to step 1.
  var carryMessage = "";

  function errorBox() {
    return html`<div class="notice notice--danger" role="alert" data-error ${carryMessage ? "" : ui.raw("hidden")}>${icon("warning", { size: 18 })}<span data-error-text>${carryMessage}</span></div>`;
  }

  function stepOne() {
    return html`
      <p class="auth__step">Step 1 of 2</p>
      <h1 class="auth__title">Sign In to SR&amp;C Admin</h1>
      <p class="muted">For SR&amp;C staff and board members.</p>
      ${errorBox()}
      <form class="auth__form" data-login novalidate>
        <div class="field">
          <label class="field__label" for="login-email">Email</label>
          <input class="input" id="login-email" name="email" type="email" autocomplete="username" spellcheck="false" required>
        </div>
        <div class="field">
          <label class="field__label" for="login-password">Password</label>
          <div class="pw">
            <input class="input" id="login-password" name="password" type="password" autocomplete="current-password" required>
            <button type="button" class="btn btn--ghost btn--compact pw__toggle" data-pw-toggle aria-controls="login-password" aria-pressed="false">Show</button>
          </div>
        </div>
        <button type="submit" class="btn btn--primary auth__submit">Continue</button>
        <p class="small muted">Forgot your password? Ask an SR&amp;C Admin to reset it.</p>
      </form>`;
  }

  function stepTwo() {
    return html`
      <a class="back-link" href="#/login">${icon("chevronLeft", { size: 18 })}Back</a>
      <p class="auth__step">Step 2 of 2</p>
      <h1 class="auth__title">Enter Your 6‑Digit Code</h1>
      <p class="muted">Open your authenticator app and type the code shown for SR&amp;C.</p>
      ${errorBox()}
      <form class="auth__form" data-mfa novalidate>
        <div class="field">
          <label class="field__label" for="mfa-code">Authenticator code</label>
          <!-- One input (not six boxes): works with paste, autofill of one-time codes, and screen readers. -->
          <input class="input otp" id="mfa-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code"
            pattern="[0-9]{6}" maxlength="6" spellcheck="false" placeholder="123456" aria-describedby="mfa-hint">
          <span class="field__hint" id="mfa-hint">The code changes every 30 seconds.</span>
        </div>
        <button type="submit" class="btn btn--primary auth__submit">Verify and Sign In</button>
      </form>`;
  }

  A.register("login", {
    title: function (ctx) { return ctx.params && location.hash.indexOf("mfa") > -1 ? "Verify" : "Sign in"; },
    render: function () {
      var isMfa = location.hash.indexOf("login/mfa") > -1;
      return html`
        <div class="auth">
          <div class="auth__art" aria-hidden="true">
            <svg width="0" height="0" class="defs"><defs><clipPath id="login-island" clipPathUnits="objectBoundingBox"><path d="${ISLAND}"/></clipPath></defs></svg>
            <div class="auth__visual">
              <svg class="hero__ring" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${RING}" vector-effect="non-scaling-stroke"/></svg>
              <div class="hero__island" style="clip-path:url(#login-island)"><img src="../assets/img/island-aerial.webp" alt="" width="1600" height="1200"></div>
            </div>
            <p class="auth__line">Rising together, one island at a time.</p>
          </div>
          <div class="auth__panel">
            <div class="auth__brand">${ui.raw(SRCA.MARK_COLOUR)}<span>Solomon Rise &amp; Care Association</span></div>
            <div class="auth__card">${isMfa ? stepTwo() : stepOne()}</div>
            <p class="small muted auth__foot">${icon("lock", { size: 16 })} Secure sign-in. You'll be signed out after 8 hours without activity.</p>
          </div>
        </div>`;
    },
    mount: function (view) {
      carryMessage = ""; // shown once, then cleared

      // Show a server message in the alert box (screen readers announce it).
      function showError(message) {
        var box = view.querySelector("[data-error]");
        box.querySelector("[data-error-text]").textContent = message;
        box.hidden = false;
      }

      var login = view.querySelector("[data-login]");
      if (login) {
        login.addEventListener("submit", function (e) {
          e.preventDefault();
          var btn = login.querySelector("[type=submit]");
          if (btn.getAttribute("aria-busy") === "true") return; // ignore double clicks
          var email = login.email.value.trim(), password = login.password.value;
          if (!email || !password) { showError("Enter your email and password."); return; }

          btn.setAttribute("aria-busy", "true");
          SRCA.api.post("/api/auth/login", { email: email, password: password })
            .then(function (data) {
              if (data.mfaRequired) location.hash = "#/login/mfa";
              else A.signedIn(data.user);
            })
            .catch(function (err) {
              btn.removeAttribute("aria-busy");
              showError(err.message);
              // Clear the password so a mistyped one isn't resubmitted, and put the cursor back.
              login.password.value = "";
              login.password.focus();
            });
        });
        view.querySelector("[data-pw-toggle]").addEventListener("click", function (e) {
          var input = view.querySelector("#login-password");
          var show = input.type === "password";
          input.type = show ? "text" : "password";
          e.currentTarget.textContent = show ? "Hide" : "Show";
          e.currentTarget.setAttribute("aria-pressed", String(show));
        });
      }
      var mfa = view.querySelector("[data-mfa]");
      if (mfa) {
        var code = mfa.querySelector("#mfa-code");
        code.focus();
        code.addEventListener("input", function () { code.value = code.value.replace(/\D/g, "").slice(0, 6); });
        mfa.addEventListener("submit", function (e) {
          e.preventDefault();
          var btn = mfa.querySelector("[type=submit]");
          if (btn.getAttribute("aria-busy") === "true") return;
          if (!/^\d{6}$/.test(code.value)) { showError("Enter the 6-digit code from your authenticator app."); return; }

          btn.setAttribute("aria-busy", "true");
          SRCA.api.post("/api/auth/mfa", { code: code.value })
            .then(function (data) { A.signedIn(data.user); })
            .catch(function (err) {
              btn.removeAttribute("aria-busy");
              if (err.data && err.data.restart) {
                // The 5-minute window ran out: back to step 1, with the reason shown there.
                carryMessage = err.message;
                location.hash = "#/login";
                return;
              }
              showError(err.message);
              code.value = "";
              code.focus();
            });
        });
      }
    },
  });
})();
