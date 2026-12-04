"use strict";

const inquiryForm = document.querySelector("[data-inquiry-form]");

if (inquiryForm) {
  const { name, email, message, topic, consent } = inquiryForm.elements;
  const f = inquiryForm.elements;
  const checked = (group) => [...inquiryForm.querySelectorAll(`input[name="${group}"]:checked`)].map((box) => box.value);

  // Show the fields that apply to the chosen inquiry type (giving range for donors and funders,
  // university program for universities), and make Organization required for organizations.
  const ORG_TOPICS = ["Funder", "University", "Business"];
  function updateTopicFields() {
    for (const field of inquiryForm.querySelectorAll("[data-only-for]")) {
      const on = field.dataset.onlyFor.split(" ").includes(topic.value);
      field.hidden = !on;
      for (const input of field.querySelectorAll("input, select")) {
        input.disabled = !on;                                  // hidden fields aren't sent
        input.required = on && input.name === "universityProgram";
      }
    }
    f.organization.required = ORG_TOPICS.includes(topic.value);
    inquiryForm.querySelector("[data-org-optional]").hidden = f.organization.required;
  }
  topic.addEventListener("change", updateTopicFields);

  // "Choose at least one" for the two checkbox groups (browsers can't require a group natively).
  function checkGroup(group, message) {
    const first = inquiryForm.querySelector(`input[name="${group}"]`);
    first.setCustomValidity(checked(group).length ? "" : message);
  }
  for (const box of inquiryForm.querySelectorAll('input[name="pillars"], input[name="support"]')) {
    box.addEventListener("change", () => { checkGroup("pillars", ""); checkGroup("support", ""); });
  }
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
    checkGroup("pillars", "Choose at least one area.");
    checkGroup("support", "Choose at least one way to help.");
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
          phone: f.phone.value.trim(), country: f.country.value,
          organization: f.organization.value.trim(), role: f.role.value.trim(),
          givingRange: f.givingRange.disabled ? "" : f.givingRange.value,
          universityProgram: f.universityProgram.disabled ? "" : f.universityProgram.value.trim(),
          pillars: checked("pillars"), support: checked("support"), newsletter: f.newsletter.checked,
          website: f.website.value, // the spam trap: empty for people (see inquiry.ejs)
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
      updateTopicFields();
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

  window.addEventListener("hashchange", () => { selectTopicFromLink(); updateTopicFields(); });
  selectTopicFromLink();
  updateTopicFields();
  inquiryForm.hidden = false;
}

const impactMap = document.querySelector("[data-impact-map]");

/*
  Impact map (views/partials/impact-map.ejs). The list beside it is already on the page;
  this draws the interactive map with a pin per project site.

  Why Leaflet is loaded here and not in the page's <head>: only this page needs it, and
  only once the map is actually on screen (IntersectionObserver). On a phone the map sits
  below the list, so a visitor who just reads the list downloads none of it. Leaflet is
  served from our own server (/vendor/leaflet, from the npm package: no third-party CDN);
  the map images come from OpenStreetMap, credited in the map's corner as their licence asks.

  Pins are drawn as small circles (no marker images to download) in each pillar's colour.
  Projects at exactly the same spot share one pin whose popup lists them all.
  Popup text is set with textContent, never as HTML, so a project name can't inject markup.
*/
if (impactMap && impactMap.querySelector("[data-map]")) {
  const box = impactMap.querySelector("[data-map]");
  const loading = impactMap.querySelector("[data-map-loading]");
  const overview = impactMap.querySelector("[data-map-overview]");
  const links = impactMap.querySelectorAll("[data-map-location]");
  const places = JSON.parse(impactMap.querySelector("[data-map-data]").textContent);

  // Pillar colours from the site palette (styles.css), so pins match the pillar badges.
  const PILLAR_COLOURS = { "Education": "#1E4A34", "Basic Human Needs": "#5E7F4C", "Job Creation": "#D6A24A" };

  let map = null, allBounds = null;

  // Load one file (Leaflet's CSS or JS) and resolve when it's ready.
  function load(tag, attrs) {
    return new Promise((resolve, reject) => {
      const el = document.createElement(tag);
      Object.assign(el, attrs);
      el.onload = resolve;
      el.onerror = reject;
      document.head.appendChild(el);
    });
  }

  function popupFor(projects) {
    const div = document.createElement("div");
    div.className = "map-popup";
    for (const p of projects) {
      const name = document.createElement("strong");
      name.textContent = p.name;
      const meta = document.createElement("span");
      meta.textContent = p.pillar + " · " + p.status;
      const last = document.createElement("span");
      last.className = "map-popup__muted";
      // Same editable words as the list (data.js / admin Content page), passed on the map box.
      last.textContent = p.lastReport ? box.dataset.lastLabel + " " + p.lastReport : box.dataset.noneLabel;
      div.append(name, meta, last);
    }
    return div;
  }

  function draw() {
    const L = window.L;
    map = L.map(box, { scrollWheelZoom: false }); // scroll the page, not the map, until clicked
    map.on("click", () => map.scrollWheelZoom.enable());
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    // Group projects that share an exact spot into one pin.
    const spots = new Map();
    for (const place of places) {
      for (const p of place.projects) {
        const key = p.lat.toFixed(5) + "," + p.lng.toFixed(5);
        if (!spots.has(key)) spots.set(key, []);
        spots.get(key).push(p);
      }
    }
    const points = [];
    for (const projects of spots.values()) {
      const p = projects[0];
      const colour = PILLAR_COLOURS[p.pillar] || "#1E4A34";
      L.circleMarker([p.lat, p.lng], {
        radius: 9, color: "#FFFFFF", weight: 2, fillColor: colour, fillOpacity: 0.95,
      }).addTo(map).bindPopup(popupFor(projects)).bindTooltip(projects.map((x) => x.name).join(", "));
      points.push([p.lat, p.lng]);
    }

    // Start zoomed to fit every pin (with a floor so one town alone isn't street level).
    allBounds = L.latLngBounds(points);
    map.fitBounds(allBounds, { padding: [40, 40], maxZoom: 9 });
    loading.remove();
  }

  // Clicking a community in the list zooms the map to it.
  for (const link of links) {
    link.addEventListener("click", (event) => {
      if (!map || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // map not ready: let the link open OpenStreetMap
      event.preventDefault();
      const place = places[Number(link.dataset.mapLocation)];
      const bounds = window.L.latLngBounds(place.projects.map((p) => [p.lat, p.lng]));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
      for (const item of links) item.removeAttribute("aria-current");
      link.setAttribute("aria-current", "location");
      overview.hidden = false;
      box.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  overview.addEventListener("click", () => {
    map.fitBounds(allBounds, { padding: [40, 40], maxZoom: 9 });
    for (const item of links) item.removeAttribute("aria-current");
    overview.hidden = true;
  });

  function start() {
    Promise.all([
      load("link", { rel: "stylesheet", href: "/vendor/leaflet/leaflet.css" }),
      load("script", { src: "/vendor/leaflet/leaflet.js" }),
    ]).then(draw, () => {
      // No connection, or the file is blocked: the list and the OpenStreetMap link still work.
      loading.textContent = box.dataset.failedLabel;
    });
  }

  // Load when the map box comes on screen (straight away on a desktop, where it's at the top).
  if ("IntersectionObserver" in window) {
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { watch.disconnect(); start(); }
    }, { rootMargin: "200px" });
    watch.observe(box);
  } else {
    start();
  }
}
