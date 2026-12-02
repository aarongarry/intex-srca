"use strict";

const inquiryForm = document.querySelector("[data-inquiry-form]");

if (inquiryForm) {
  const { name, email, message, topic, consent } = inquiryForm.elements;
  const button = inquiryForm.querySelector("button[type=submit]");
  const status = document.querySelector("[data-inquiry-status]");
  for (const field of [name, message]) {
    field.addEventListener("input", () => field.setCustomValidity(""));
  }

  inquiryForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const sender = name.value.trim();
    const text = message.value.trim();
    name.setCustomValidity(sender ? "" : "Enter your name.");
    message.setCustomValidity(text ? "" : "Enter a message.");
    if (!inquiryForm.reportValidity()) return;

    button.disabled = true;
    status.textContent = "Sending your inquiry…";
    try {
      const response = await fetch(inquiryForm.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: sender, email: email.value.trim(), message: text, topic: topic.value,
          consent: consent.checked, sourcePage: location.pathname,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        status.textContent = result.error || "Your inquiry could not be sent. Please try again.";
        return;
      }
      const selectedTopic = topic.value;
      inquiryForm.reset();
      topic.value = selectedTopic;
      status.textContent = "Thank you. SR&C received your inquiry.";
    } catch {
      status.textContent = "We couldn’t confirm delivery. Please check your connection and try again.";
    } finally {
      button.disabled = false;
    }
  });

  const topics = { "#donors": "Donor", "#universities": "University", "#businesses": "Business" };

  function selectTopicFromLink() {
    const requested = topics[location.hash] || new URLSearchParams(location.search).get("topic");
    if (requested && Array.from(topic.options).some(option => option.value === requested)) {
      topic.value = requested;
    }
  }

  window.addEventListener("hashchange", selectTopicFromLink);
  selectTopicFromLink();
  inquiryForm.hidden = false;
}

const impactMap = document.querySelector("[data-impact-map]");

if (impactMap) {
  const frame = impactMap.querySelector("iframe");
  const links = impactMap.querySelectorAll("[data-map-location]");
  const loadMap = impactMap.querySelector("[data-load-map]");

  function showMap(url) {
    frame.src = url;
    frame.hidden = false;
  }

  loadMap.addEventListener("click", () => {
    frame.title = "Map of SR&C project communities in the Solomon Islands";
    for (const item of links) item.removeAttribute("aria-current");
    showMap(frame.dataset.src);
    loadMap.textContent = loadMap.dataset.overviewLabel; // text from data.js (editable)
  });
  loadMap.hidden = false;

  for (const link of links) {
    link.addEventListener("click", (event) => {
      // Keep link actions such as opening the full map in another tab available.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      event.preventDefault();
      const lat = Number(link.dataset.lat);
      const lng = Number(link.dataset.lng);
      const bounds = [lng - 0.12, lat - 0.09, lng + 0.12, lat + 0.09];
      const url = new URL("https://www.openstreetmap.org/export/embed.html");
      url.search = new URLSearchParams({
        bbox: bounds.join(","),
        layer: "mapnik",
        marker: lat + "," + lng,
      });
      frame.title = "Map centered on " + link.textContent;
      showMap(url.href);
      loadMap.textContent = loadMap.dataset.overviewLabel; // text from data.js (editable)
      frame.scrollIntoView({ block: "nearest" });
      for (const item of links) item.removeAttribute("aria-current");
      link.setAttribute("aria-current", "location");
    });
  }
}
