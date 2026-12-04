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
  var A = SRCA.admin;

  // A short strand of shell-money discs under the tagline, the same mark as the public site's
  // results (gold and beige discs on a string, dark green clasps at the ends).
  var STRAND = '<svg class="auth__strand" viewBox="0 0 232 16" width="232" height="16">' +
    '<line x1="0" y1="8" x2="232" y2="8"/>' +
    [8, 32, 56, 80, 104, 128, 152, 176, 200, 224].map(function (x, i) {
      var kind = i === 0 || i === 9 ? "clasp" : i % 3 === 0 ? "white" : "gold";
      return '<circle class="auth__disc auth__disc--' + kind + '" cx="' + x + '" cy="8" r="7"/>';
    }).join("") + "</svg>";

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
            <img class="auth__photo" src="../assets/img/island-aerial.webp" alt="" width="1600" height="1200" fetchpriority="high">
            <div class="auth__words">
              <p class="auth__line">Rising together, one island at a time.</p>
              ${ui.raw(STRAND)}
            </div>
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
