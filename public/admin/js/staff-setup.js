"use strict";

const form = document.querySelector("#staff-setup");
const notice = document.querySelector("#setup-status");
const token = location.hash.slice(1);

if (!token) {
  notice.textContent = "Open the setup link provided by your admin.";
} else {
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const { password, confirmation } = form.elements;
    const submit = form.querySelector("button");
    if (submit.disabled) return;
    if (password.value !== confirmation.value) {
      notice.textContent = "The two passwords do not match.";
      confirmation.focus();
      return;
    }
    submit.disabled = true;
    notice.textContent = "";
    try {
      const response = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password: password.value }),
      });
      const result = await response.json();
      if (!response.ok) {
        notice.textContent = result.error || "Setup failed. Please try again.";
        return;
      }
      form.reset();
      form.hidden = true;
      history.replaceState(null, "", location.pathname);
      if (result.fieldStaff) {
        location.replace("/field/");
        return;
      }
      notice.textContent = "Your account is ready. Sign in with your staff email and new password.";
    } catch {
      notice.textContent = "Could not complete setup. Please try again.";
    } finally {
      submit.disabled = false;
    }
  });
  form.hidden = false;
}
