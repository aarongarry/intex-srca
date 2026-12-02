"use strict";

document.querySelectorAll("[data-university-application]").forEach(form => {
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector("button");
    const status = form.parentElement.querySelector("[role=status]");
    const values = Object.fromEntries(new FormData(form));
    button.disabled = true;
    status.textContent = "Submitting application…";
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, consent: form.elements.consent.checked }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to submit your application.");
      form.reset();
      form.hidden = true;
      status.textContent = "Application received. SR&C will contact you by email after reviewing it.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
});
