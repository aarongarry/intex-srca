"use strict";

const inquiryForm = document.querySelector("[data-inquiry-form]");

if (inquiryForm) {
  // Email is the working inquiry path until the staff CRM accepts submissions.
  // Keep the form hidden until the listener is ready so details never go in a URL query.
  inquiryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const fields = new FormData(inquiryForm);
    const subject = encodeURIComponent("SR&C inquiry: " + fields.get("topic"));
    const body = encodeURIComponent(
      "Name: " + fields.get("name").trim() + "\r\n\r\n" + fields.get("message").trim() + "\r\n\r\nI agree that SR&C can contact me about this inquiry."
    );
    window.location.href = "mailto:" + inquiryForm.dataset.email + "?subject=" + subject + "&body=" + body;
  });

  const topics = { "#donors": "Donor", "#universities": "University", "#businesses": "Business" };

  function selectTopicFromLink() {
    const topic = topics[location.hash];
    if (topic) inquiryForm.elements.topic.value = topic;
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
    loadMap.hidden = true;
  }

  loadMap.addEventListener("click", () => showMap(frame.dataset.src));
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
      frame.scrollIntoView({ block: "nearest" });
      for (const item of links) item.removeAttribute("aria-current");
      link.setAttribute("aria-current", "location");
    });
  }
}
