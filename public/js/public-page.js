"use strict";

const inquiryForm = document.querySelector("[data-inquiry-form]");

if (inquiryForm) {
  // Email is the working inquiry path until the staff CRM accepts submissions.
  // Keep the form hidden until the listener is ready so details never go in a URL query.
  const { name, message, topic } = inquiryForm.elements;
  for (const field of [name, message]) {
    field.addEventListener("input", () => field.setCustomValidity(""));
  }

  inquiryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const sender = name.value.trim();
    const text = message.value.trim();
    name.setCustomValidity(sender ? "" : "Enter your name.");
    message.setCustomValidity(text ? "" : "Enter a message.");
    if (!inquiryForm.reportValidity()) return;

    const draft = new URLSearchParams({
      subject: "SR&C inquiry: " + topic.value,
      body: "Name: " + sender + "\r\n\r\n" + text + "\r\n\r\nI agree that SR&C can contact me about this inquiry.",
    });
    window.location.href = "mailto:" + inquiryForm.dataset.email + "?" + draft.toString().replace(/\+/g, "%20");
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
    loadMap.textContent = "Map Overview";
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
      loadMap.textContent = "Map Overview";
      frame.scrollIntoView({ block: "nearest" });
      for (const item of links) item.removeAttribute("aria-current");
      link.setAttribute("aria-current", "location");
    });
  }
}
