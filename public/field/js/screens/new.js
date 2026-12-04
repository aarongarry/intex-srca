/*
  Field app: Record a New Report (one question per screen).

    #/new          1. What are you reporting?   (4 big choices)
    #/new/project  2. Which project?
    #/new/numbers  3. The numbers               (only the ones this project collects)
    #/new/story    3. The story + who it's about (Story reports instead of numbers)
    #/new/photos   4. Photos (optional), and who is in each one
    #/new/finish   5. Anything to add? → Save

  Built for people who don't use phones much for work:
  - One question per screen, big buttons, very little typing (− / + for numbers,
    a voice note instead of writing, the keyboard's microphone for dictation).
  - The report is saved on the phone at every step (localStorage "draft" + photos and
    voice notes in IndexedDB). If the phone rings or the app closes, nothing is lost:
    Home shows "Finish Your Report".
  - Location is found quietly in the background while they fill it in. If there's no
    GPS fix by the end, the report is saved with the project's location and marked so.
  - Consent is part of the flow, not an afterthought: a photo with people can't be
    saved until each person is named with how they agreed, and children need a guardian.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var F = SRCA.field, S = SRCA.store;

  var MAX_PHOTOS = 6, MAX_VOICE = 3, MAX_VOICE_SECONDS = 120;

  var TYPES = [
    { type: "Project visit", label: "Project visit", hint: "I visited a project and saw the work", icon: "mapPin" },
    { type: "People served", label: "People helped", hint: "Count the people who got help", icon: "users" },
    { type: "Business update", label: "Business numbers", hint: "Workers, hours and money for a month", icon: "chart" },
    { type: "Success story", label: "Story", hint: "Share one person's story", icon: "book" },
  ];

  /* ---------- The draft (saved on every change) ---------- */
  function draft() { return S.draft.get(null); }
  function save(d) { S.draft.set(d); return d; }
  function update(fn) { var d = draft(); fn(d); return save(d); }
  function localToday(offsetDays) {
    var d = new Date(); d.setDate(d.getDate() + (offsetDays || 0));
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function newDraft(type) {
    return save({ id: S.uuid(), step: "project", entryType: type, entryDate: localToday(0), startedAt: new Date().toISOString(),
      projectId: null, projectName: null, community: null, metrics: {}, month: localToday(0).slice(0, 7),
      consents: [], photos: [], voice: [], notes: "", gps: null });
  }
  function projects() { var s = S.setup.get(null); return s ? s.projects : []; }
  function metricTypes() { var s = S.setup.get(null); return s ? s.metricTypes : []; }
  function project(d) { return projects().filter(function (p) { return p.id === d.projectId; })[0]; }
  function stepsFor(type) {
    return type === "Success story" ? ["new", "project", "story", "photos", "finish"] : ["new", "project", "numbers", "photos", "finish"];
  }
  function go(step) {
    update(function (d) { d.step = step; });
    location.hash = "#/new" + (step && step !== "new" ? "/" + step : "");
  }

  // Throw away a draft and everything it saved on the phone.
  function discard() {
    var d = draft();
    S.draft.set(null);
    return d ? S.photos.removeForReport(d.id) : Promise.resolve();
  }

  /* ---------- GPS in the background ----------
     watchPosition keeps improving the fix while the worker fills in the form. We keep the
     most accurate reading and stop once it's good (within 25 m) or after 2 minutes, to save
     battery. Nothing here ever blocks saving. */
  var watchId = null, watchTimer = null, gpsStatus = "idle"; // idle | looking | found | unavailable
  function startGps() {
    var d = draft();
    if (!d || watchId !== null || !navigator.geolocation) { if (!navigator.geolocation) gpsStatus = "unavailable"; return; }
    if (d.gps && d.gps.acc <= 25) { gpsStatus = "found"; return; }
    gpsStatus = d.gps ? "found" : "looking";
    watchId = navigator.geolocation.watchPosition(function (pos) {
      var c = pos.coords;
      update(function (dd) {
        if (!dd.gps || c.accuracy < dd.gps.acc) dd.gps = { lat: c.latitude, lng: c.longitude, acc: Math.round(c.accuracy * 10) / 10 };
      });
      gpsStatus = "found";
      updateGpsLine();
      if (c.accuracy <= 25) stopGps();
    }, function (err) {
      if (!draft().gps) gpsStatus = err.code === 1 ? "denied" : "unavailable";
      updateGpsLine();
    }, { enableHighAccuracy: true, maximumAge: 60000, timeout: 60000 });
    watchTimer = setTimeout(stopGps, 2 * 60 * 1000);
  }
  function stopGps() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    clearTimeout(watchTimer);
    watchId = null;
  }
  function gpsText() {
    var d = draft();
    if (d && d.gps) return { ok: true, text: "Location found" };
    if (gpsStatus === "looking") return { ok: false, text: "Finding your location… you can keep going." };
    if (gpsStatus === "denied") return { ok: false, text: "Location is switched off for this app. The project's location will be used." };
    return { ok: false, text: "No GPS signal. The project's location will be used." };
  }
  function updateGpsLine() {
    var el = document.querySelector("[data-gps]");
    if (!el) return;
    var g = gpsText();
    el.className = "gps " + (g.ok ? "gps--ok" : "");
    el.querySelector("span").textContent = g.text;
  }

  /* ---------- Small pieces of UI ---------- */
  function progress(d, step) {
    var steps = stepsFor(d ? d.entryType : "Project visit"), i = steps.indexOf(step);
    return html`<p class="wiz__step">Step ${i + 1} of ${steps.length}</p>
      <div class="wiz__bar" aria-hidden="true"><span style="width:${Math.round(((i + 1) / steps.length) * 100)}%"></span></div>`;
  }
  function backLink(step) {
    return html`<a class="back-link f-link" href="#/new${step === "new" ? "" : "/" + step}">${icon("chevronLeft", { size: 20 })}Back</a>`;
  }
  function errorBox() {
    return html`<div class="notice notice--danger" role="alert" data-error hidden>${icon("warning")}<span data-error-text></span></div>`;
  }
  function showError(page, msg) {
    var box = page.querySelector("[data-error]");
    box.querySelector("[data-error-text]").textContent = msg;
    box.hidden = false;
    box.scrollIntoView({ block: "center" });
  }
  function dateChoice(d) {
    var today = localToday(0), yesterday = localToday(-1);
    var which = d.entryDate === today ? "today" : d.entryDate === yesterday ? "yesterday" : "other";
    return html`<fieldset class="choice-group">
      <legend class="field__label">When was this?</legend>
      <div class="choices choices--3">
        <label class="choice"><input type="radio" name="when" value="today" ${which === "today" ? ui.raw("checked") : ""}><span>Today</span></label>
        <label class="choice"><input type="radio" name="when" value="yesterday" ${which === "yesterday" ? ui.raw("checked") : ""}><span>Yesterday</span></label>
        <label class="choice"><input type="radio" name="when" value="other" ${which === "other" ? ui.raw("checked") : ""}><span>Other day</span></label>
      </div>
      <input class="input" type="date" name="otherDate" aria-label="Choose the day" max="${today}" value="${d.entryDate}" ${which === "other" ? "" : ui.raw("hidden")}>
    </fieldset>`;
  }
  function bindDate(page) {
    var other = page.querySelector("[name=otherDate]");
    page.querySelectorAll("[name=when]").forEach(function (r) {
      r.addEventListener("change", function () {
        other.hidden = r.value !== "other";
        var v = r.value === "today" ? localToday(0) : r.value === "yesterday" ? localToday(-1) : other.value;
        update(function (d) { d.entryDate = v; });
        if (r.value === "other") other.focus();
      });
    });
    other.addEventListener("change", function () { if (other.value) update(function (d) { d.entryDate = other.value; }); });
  }
  /* Short, plain hints under each number on the report form. The database descriptions
     (metric_types.description) are written for the office and the public data pages
     ("…employed by an SRCA business", "in the period"), so the field app uses its own
     words. Keyed by metric name; a metric not listed here simply shows no hint (the label
     is enough), so a new metric added by the office never shows something wrong. */
  var FIELD_HINTS = {
    // These two ADD UP on approval (db/07_students_food_add_up.sql), so ask for new people only.
    "Students supported": "Only students who started getting support since the last report. Don't count students already supported.",
    "WASH stations completed": "Finished water tanks, toilets, showers or sinks",
    "People with clean water": "People who now have clean water",
    "Food support recipients": "Only people added to food support since the last report. Don't count people already getting food.",
    "People served": "People you helped on this visit",
    "Employees": "Workers at this business",
    "Monthly revenue": "Money that came in this month",
    "Monthly expenses": "Money spent this month",
  };
  /*
    A running total ("Latest" metric, not money): the public site shows the newest approved
    number as THE total, so typing what you saw today ("1 student") would replace "977". So
    these are labelled as totals, show the last approved total for this project (from the
    project list the phone downloaded), and empty means "no change". Money figures are
    monthly amounts, not running totals, so they keep their normal wording.
  */
  function isTotal(m) { return m.aggregation === "Latest" && m.unit !== "SBD"; }
  // Headcounts that ADD UP on approval: labelled so nobody re-counts people already counted.
  var NEW_ONLY = ["Students supported", "Food support recipients"];
  function isNewOnly(m) { return m.aggregation === "Sum" && NEW_ONLY.indexOf(m.name) >= 0; }
  function totalHint(m, p) {
    var last = p.totals && p.totals[m.id];
    return (last ? "Last approved total: " + ui.number(last.value) + ". " : "") +
      "Enter the total for the whole project now, not just today. Leave empty if it hasn't changed.";
  }

  function fieldHint(m, business) {
    // Hours depend on the report: a month for Business numbers, the day for a visit.
    if (m.name === "Hours worked") return business ? "Total hours everyone worked this month" : "Total hours everyone worked";
    return FIELD_HINTS[m.name] || "";
  }

  // "Honiara" is both a town and its own province: say it once (same as admin Field Review).
  function place(p) { return !p.province || p.community === p.province ? p.community : p.community + ", " + p.province; }

  function micTip() {
    return html`<p class="small muted tip">${icon("info", { size: 16 })} Tip: tap the microphone on your keyboard to speak instead of typing (English).</p>`;
  }

  /* ---------- People and consent ----------
     One record per person; photos and stories link to them. personFor says where the
     "Add a person" form is open: "story" or a photo ID. */
  var personFor = null;

  function personForm() {
    return html`<section class="f-card person-form" aria-labelledby="pf-title" data-person-form>
      <h2 class="f-h2" id="pf-title">Add a Person</h2>
      <p class="small">Only add someone who agreed to SR&amp;C using their photo or story. For a child, their parent or guardian must agree.</p>
      <div class="field"><label class="field__label" for="pf-name">Their name</label>
        <input class="input" id="pf-name" name="pfName" autocomplete="off" maxlength="150"></div>
      <fieldset class="choice-group"><legend class="field__label">Is this person under 18?</legend>
        <div class="choices choices--2">
          <label class="choice"><input type="radio" name="pfMinor" value="no"><span>No</span></label>
          <label class="choice"><input type="radio" name="pfMinor" value="yes"><span>Yes</span></label>
        </div></fieldset>
      <div class="field" data-guardian hidden><label class="field__label" for="pf-guardian">Parent or guardian's name</label>
        <input class="input" id="pf-guardian" name="pfGuardian" autocomplete="off" maxlength="150"></div>
      <fieldset class="choice-group"><legend class="field__label">How did they agree?</legend>
        <div class="choices">
          <label class="choice"><input type="radio" name="pfMethod" value="Written form"><span>Signed the SR&amp;C paper form</span></label>
          <label class="choice"><input type="radio" name="pfMethod" value="Verbal (recorded by staff)"><span>Said yes, and I'm writing it down now</span></label>
        </div></fieldset>
      <div class="notice notice--danger" role="alert" data-pf-error hidden>${icon("warning")}<span></span></div>
      <div class="btn-pair">
        <button type="button" class="btn btn--ghost f-btn" data-pf-cancel>Cancel</button>
        <button type="button" class="btn btn--primary f-btn" data-pf-save>Save Person</button>
      </div>
    </section>`;
  }

  function bindPersonForm(page, onSaved) {
    var form = page.querySelector("[data-person-form]");
    if (!form) return;
    var name = form.querySelector("[name=pfName]");
    name.focus();
    form.querySelectorAll("[name=pfMinor]").forEach(function (r) {
      r.addEventListener("change", function () { form.querySelector("[data-guardian]").hidden = r.value !== "yes"; });
    });
    form.querySelector("[data-pf-cancel]").addEventListener("click", function () { personFor = null; F.refresh(); });
    form.querySelector("[data-pf-save]").addEventListener("click", function () {
      var minor = (form.querySelector("[name=pfMinor]:checked") || {}).value;
      var method = (form.querySelector("[name=pfMethod]:checked") || {}).value;
      var guardian = form.querySelector("[name=pfGuardian]").value.trim();
      var err = !name.value.trim() ? "Write the person's name." :
        !minor ? "Choose whether the person is under 18." :
        minor === "yes" && !guardian ? "A child needs their parent or guardian's name." :
        !method ? "Choose how they agreed." : null;
      if (err) {
        var box = form.querySelector("[data-pf-error]");
        box.querySelector("span").textContent = err;
        box.hidden = false;
        return;
      }
      var person = { consentId: S.uuid(), name: name.value.trim(), isMinor: minor === "yes",
        guardianName: minor === "yes" ? guardian : null, method: method, grantedAt: new Date().toISOString() };
      update(function (d) { d.consents.push(person); onSaved(d, person); });
      personFor = null;
      F.refresh();
    });
  }

  function personLabel(p) { return p.name + (p.isMinor ? " (child · guardian: " + p.guardianName + ")" : ""); }

  /* ---------- Voice notes ----------
     Recorded on the phone (any language: Pijin, English, a local language) as small
     compressed audio (~16 kbit/s Opus: about 120 KB a minute) and sent like photos.
     Office staff listen to them in Field Review. They're never shown on the public site. */
  var recorder = null, recChunks = [], recStart = 0, recTimer = null;
  function voiceSupported() { return !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
  function pickMime() {
    var options = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
    for (var i = 0; i < options.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(options[i])) return options[i];
    return "";
  }
  function voiceBlock(d) {
    if (!voiceSupported()) return "";
    var recording = !!recorder;
    return html`<section class="voice" aria-labelledby="voice-title">
      <h2 class="field__label" id="voice-title">Voice note (optional)</h2>
      <p class="small muted">Speak in Pijin, English or your own language.</p>
      <ul role="list" class="voice__list">
        ${d.voice.map(function (v, i) {
          return html`<li class="voice__item"><audio controls preload="none" data-voice-audio="${v.id}"></audio>
            <span class="small">Voice note ${i + 1} · ${Math.round(v.seconds)} sec</span>
            <button type="button" class="btn btn--ghost btn--compact" data-voice-delete="${v.id}">${icon("xCircle", { size: 18 })}Delete</button></li>`;
        })}
      </ul>
      ${recording ? html`<button type="button" class="btn btn--danger f-btn f-btn--big" data-voice-stop>
          ${icon("dot", { size: 22 })}Stop Recording <span data-voice-time>0:00</span> / 2:00</button>`
        : d.voice.length < MAX_VOICE ? html`<button type="button" class="btn btn--outline f-btn" data-voice-start>${icon("mic", { size: 22 })}Record a Voice Note</button>` : ""}
      <p class="small" role="status" data-voice-msg></p>
    </section>`;
  }
  function bindVoice(page) {
    var start = page.querySelector("[data-voice-start]"), stop = page.querySelector("[data-voice-stop]");
    var msg = page.querySelector("[data-voice-msg]");
    // Load saved recordings into their players.
    page.querySelectorAll("[data-voice-audio]").forEach(function (el) {
      S.photos.get(el.getAttribute("data-voice-audio")).then(function (rec) { if (rec) el.src = URL.createObjectURL(rec.blob); });
    });
    page.querySelectorAll("[data-voice-delete]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-voice-delete");
        S.photos.remove(id).then(function () { update(function (d) { d.voice = d.voice.filter(function (v) { return v.id !== id; }); }); F.refresh(); });
      });
    });
    if (start) start.addEventListener("click", function () {
      navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } })
        .then(function (stream) {
          var mime = pickMime();
          recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 16000 } : { audioBitsPerSecond: 16000 });
          recChunks = [];
          recorder.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
          recorder.onstop = function () {
            stream.getTracks().forEach(function (t) { t.stop(); }); // release the microphone
            var seconds = (Date.now() - recStart) / 1000;
            var type = (recorder.mimeType || mime || "audio/webm").split(";")[0];
            var blob = new Blob(recChunks, { type: type });
            var id = S.uuid(), reportId = draft().id;
            recorder = null;
            clearInterval(recTimer);
            if (seconds < 1 || !blob.size) { F.refresh(); return; }
            S.photos.put({ id: id, reportId: reportId, kind: "voice", blob: blob, mime: type }).then(function () {
              update(function (d) { d.voice.push({ id: id, mime: type, seconds: Math.round(seconds), bytes: blob.size }); });
              F.refresh();
            });
          };
          recStart = Date.now();
          recorder.start();
          F.refresh();
        })
        .catch(function () { msg.textContent = "The microphone isn't allowed for this app. Allow it in your phone's settings to record."; });
    });
    if (stop) {
      stop.focus();
      var timeEl = page.querySelector("[data-voice-time]");
      clearInterval(recTimer);
      recTimer = setInterval(function () {
        var s = Math.floor((Date.now() - recStart) / 1000);
        timeEl.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
        if (s >= MAX_VOICE_SECONDS && recorder) recorder.stop(); // 2-minute limit keeps uploads small
      }, 500);
      stop.addEventListener("click", function () { if (recorder) recorder.stop(); });
    }
  }

  /* =================================================================
     Step 1: What are you reporting?
     ================================================================= */
  var confirmDiscard = false;
  F.register("new", {
    title: function (ctx) { return ctx.params.step ? "New report" : "What are you reporting?"; },
    render: function (ctx) {
      var step = ctx.params.step || "new";
      var d = draft();
      if (step !== "new" && !d) { setTimeout(function () { location.replace("#/new"); }); return ""; }
      startGps();
      return (STEPS[step] || STEPS["new"]).render(d);
    },
    mount: function (page, ctx) {
      var step = ctx.params.step || "new";
      if (STEPS[step] && STEPS[step].mount) STEPS[step].mount(page, draft());
    },
  });

  var STEPS = {};

  STEPS["new"] = {
    render: function (d) {
      if (!projects().length) {
        return html`<h1 class="f-title">Project List Not Downloaded</h1>
          <p class="f-sub">The phone needs signal once to download your projects. Connect to signal, then open Sync.</p>
          <a class="btn btn--primary f-btn f-section" href="#/sync">Open Sync</a>`;
      }
      return html`
        ${progress(d, "new")}
        <h1 class="f-title">What Are You Reporting?</h1>
        ${d ? html`<div class="notice notice--warning f-section">${icon("edit")}<span>You have an unfinished report${d.projectName ? " for " + d.projectName : ""}.
            <a href="#/new/${d.step}">Finish it</a>, or choose below to change the type.</span></div>` : ""}
        <ul role="list" class="tiles f-section">
          ${TYPES.map(function (t) {
            var cur = d && d.entryType === t.type;
            return html`<li><button type="button" class="tile ${cur ? "tile--current" : ""}" data-type="${t.type}" ${cur ? ui.raw('aria-pressed="true"') : ""}>
              <span class="tile__icon" aria-hidden="true">${icon(t.icon, { size: 30 })}</span>
              <span class="tile__label">${t.label}</span><span class="tile__hint">${t.hint}</span></button></li>`;
          })}
        </ul>
        ${d ? html`<button type="button" class="btn btn--ghost f-btn f-section" data-discard>${confirmDiscard ? "Tap again to throw it away" : "Throw Away Unfinished Report"}</button>` : ""}`;
    },
    mount: function (page) {
      page.querySelectorAll("[data-type]").forEach(function (b) {
        b.addEventListener("click", function () {
          var type = b.getAttribute("data-type"), d = draft();
          if (!d) d = newDraft(type);
          update(function (x) {
            x.entryType = type;
            // A business report must be for a business: clear an incompatible project.
            var p = project(x);
            if (type === "Business update" && p && !p.isBusiness) { x.projectId = null; x.projectName = null; }
          });
          confirmDiscard = false;
          go("project");
        });
      });
      var del = page.querySelector("[data-discard]");
      if (del) del.addEventListener("click", function () {
        if (!confirmDiscard) { confirmDiscard = true; F.refresh(); return; }
        confirmDiscard = false;
        discard().then(function () { F.toast("Unfinished report thrown away.", "xCircle"); F.refresh(); });
      });
    },
  };

  /* =================================================================
     Step 2: Which project?  (recently used first)
     ================================================================= */
  STEPS.project = {
    render: function (d) {
      var recent = S.recent.get([]);
      var list = projects().filter(function (p) { return d.entryType !== "Business update" || p.isBusiness; })
        .sort(function (a, b) {
          var ra = recent.indexOf(a.id), rb = recent.indexOf(b.id);
          if (ra !== rb) return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb);
          return a.name < b.name ? -1 : 1;
        });
      return html`
        ${backLink("new")}${progress(d, "project")}
        <h1 class="f-title">Which Project?</h1>
        <ul role="list" class="rows f-section">
          ${list.map(function (p) {
            return html`<li><button type="button" class="row row--button ${p.id === d.projectId ? "row--current" : ""}" data-project="${p.id}">
              <span class="row__icon" aria-hidden="true">${icon(p.isBusiness ? "store" : "mapPin", { size: 22 })}</span>
              <span><span class="row__title">${p.name}</span><span class="row__meta">${place(p)}</span></span>
              <span class="row__chev" aria-hidden="true">${icon("chevronRight", { size: 22 })}</span></button></li>`;
          })}
        </ul>
        ${!list.length ? html`<p class="muted">No businesses are set up yet. Ask the office.</p>` : ""}`;
    },
    mount: function (page) {
      page.querySelectorAll("[data-project]").forEach(function (b) {
        b.addEventListener("click", function () {
          var p = projects().filter(function (x) { return String(x.id) === b.getAttribute("data-project"); })[0];
          update(function (d) {
            if (d.projectId !== p.id) d.metrics = {}; // different project, different questions
            d.projectId = p.id; d.projectName = p.name; d.community = p.community;
          });
          go(draft().entryType === "Success story" ? "story" : "numbers");
        });
      });
    },
  };

  /* =================================================================
     Step 3a: The numbers
     ================================================================= */
  function monthOptions() {
    var out = [], d = new Date();
    for (var i = 0; i < 3; i++) {
      var m = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push({ value: m.getFullYear() + "-" + String(m.getMonth() + 1).padStart(2, "0"),
        label: m.toLocaleDateString([], { month: "long" }) + (i === 0 ? " (this month)" : "") });
    }
    return out;
  }
  STEPS.numbers = {
    render: function (d) {
      var p = project(d);
      if (!p) { setTimeout(function () { go("project"); }); return ""; }
      var business = d.entryType === "Business update";
      var types = metricTypes();
      var metrics = p.metricIds.map(function (id) { return types.filter(function (t) { return t.id === id; })[0]; }).filter(Boolean);
      // Business numbers only for businesses; for other reports, leave the money questions out.
      metrics = metrics.filter(function (m) { return business || m.unit !== "SBD"; });
      var optional = d.entryType === "Project visit";
      return html`
        ${backLink("project")}${progress(d, "numbers")}
        <h1 class="f-title">${business ? "Business Numbers" : d.entryType === "People served" ? "How Many People?" : "What Did You See?"}</h1>
        <p class="f-sub">${p.name} · ${p.community}</p>
        ${errorBox()}
        <form class="f-form f-section" data-numbers novalidate>
          ${business ? html`<fieldset class="choice-group"><legend class="field__label">Which month are these numbers for?</legend>
              <div class="choices">${monthOptions().map(function (o) {
                return html`<label class="choice"><input type="radio" name="month" value="${o.value}" ${d.month === o.value ? ui.raw("checked") : ""}><span>${o.label}</span></label>`;
              })}</div></fieldset>` : dateChoice(d)}
          ${optional ? html`<p class="small muted">Fill in what you counted. Leave the others empty.</p>` : ""}
          ${metrics.map(function (m) {
            var v = d.metrics[m.id] !== undefined ? d.metrics[m.id] : "";
            var money = m.unit === "SBD";
            return html`<div class="field metric">
              <label class="field__label" for="m-${m.id}">${m.name}${money ? " (SBD)" : ""}${isTotal(m) ? " (total now)" : ""}${isNewOnly(m) ? " (new since last report)" : ""}</label>
              ${fieldHint(m, business) ? html`<span class="field__hint">${fieldHint(m, business)}</span>` : ""}
              ${isTotal(m) ? html`<span class="field__hint field__hint--total">${totalHint(m, p)}</span>` : ""}
              <div class="stepper ${money ? "stepper--money" : ""}">
                ${money ? "" : html`<button type="button" class="stepper__btn" data-step="-1" data-for="${m.id}" aria-label="One less ${m.name}">−</button>`}
                <input class="input stepper__input" id="m-${m.id}" data-metric="${m.id}" type="number" inputmode="${money ? "decimal" : "numeric"}"
                  min="0" step="${money ? "0.01" : "1"}" value="${v}" placeholder="0">
                ${money ? "" : html`<button type="button" class="stepper__btn" data-step="1" data-for="${m.id}" aria-label="One more ${m.name}">+</button>`}
              </div></div>`;
          })}
          <button type="submit" class="btn btn--primary f-btn f-btn--big">Next ${icon("arrowRight", { size: 22 })}</button>
        </form>`;
    },
    mount: function (page, d) {
      var form = page.querySelector("[data-numbers]");
      if (!form) return;
      if (page.querySelector("[name=otherDate]")) bindDate(page);
      page.querySelectorAll("[name=month]").forEach(function (r) {
        r.addEventListener("change", function () { update(function (x) { x.month = r.value; }); });
      });
      function store(input) { update(function (x) { if (input.value === "") delete x.metrics[input.getAttribute("data-metric")]; else x.metrics[input.getAttribute("data-metric")] = input.value; }); }
      page.querySelectorAll("[data-metric]").forEach(function (inp) { inp.addEventListener("input", function () { store(inp); }); });
      page.querySelectorAll("[data-step]").forEach(function (b) {
        b.addEventListener("click", function () {
          var inp = page.querySelector('[data-metric="' + b.getAttribute("data-for") + '"]');
          inp.value = Math.max(0, (parseInt(inp.value, 10) || 0) + Number(b.getAttribute("data-step")));
          store(inp);
        });
      });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var x = draft(), values = Object.keys(x.metrics).map(function (k) { return Number(x.metrics[k]); });
        if (values.some(function (v) { return !(v >= 0); })) return showError(page, "Numbers can't be below 0.");
        if (x.entryType !== "Project visit" && !values.length) return showError(page, "Enter at least one number.");
        if (x.entryType === "Business update" && !x.month) return showError(page, "Choose the month.");
        go("photos");
      });
    },
  };

  /* =================================================================
     Step 3b: The story (who it's about + what happened)
     ================================================================= */
  STEPS.story = {
    render: function (d) {
      if (!project(d)) { setTimeout(function () { go("project"); }); return ""; }
      return html`
        ${backLink("project")}${progress(d, "story")}
        <h1 class="f-title">Tell the Story</h1>
        <p class="f-sub">${d.projectName}</p>
        ${errorBox()}
        <div class="f-form f-section">
          ${dateChoice(d)}
          <section aria-labelledby="who-title">
            <h2 class="field__label" id="who-title">Who is the story about?</h2>
            <ul role="list" class="people">${d.consents.map(function (p) {
              return html`<li class="person">${icon("user", { size: 18 })}<span>${personLabel(p)}</span>
                <button type="button" class="btn btn--ghost btn--compact" data-remove-person="${p.consentId}">Remove</button></li>`;
            })}</ul>
            ${personFor === "story" ? personForm() : html`<button type="button" class="btn btn--outline f-btn" data-add-person>${icon("plus", { size: 20 })}Add a Person</button>`}
          </section>
          <div class="field">
            <label class="field__label" for="story-text">What happened? Write it in your own words.</label>
            <textarea class="textarea" id="story-text" rows="6" maxlength="4000" data-notes>${d.notes}</textarea>
            ${micTip()}
          </div>
          ${voiceBlock(d)}
          <button type="button" class="btn btn--primary f-btn f-btn--big" data-next>Next ${icon("arrowRight", { size: 22 })}</button>
        </div>`;
    },
    mount: function (page) {
      if (!page.querySelector("[data-next]")) return;
      if (page.querySelector("[name=otherDate]")) bindDate(page);
      var add = page.querySelector("[data-add-person]");
      if (add) add.addEventListener("click", function () { personFor = "story"; F.refresh(); });
      bindPersonForm(page, function () {});
      page.querySelectorAll("[data-remove-person]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-remove-person");
          update(function (d) {
            d.consents = d.consents.filter(function (p) { return p.consentId !== id; });
            d.photos.forEach(function (ph) { ph.consentIds = ph.consentIds.filter(function (c) { return c !== id; }); });
          });
          F.refresh();
        });
      });
      var notes = page.querySelector("[data-notes]");
      notes.addEventListener("input", function () { update(function (d) { d.notes = notes.value; }); });
      bindVoice(page);
      page.querySelector("[data-next]").addEventListener("click", function () {
        var d = draft();
        if (!d.consents.length) return showError(page, "Add the person the story is about, with how they agreed.");
        if (d.notes.trim().length < 10 && !d.voice.length) return showError(page, "Write the story, or record it as a voice note.");
        go("photos");
      });
    },
  };

  /* =================================================================
     Step 4: Photos (optional) and who is in each one
     ================================================================= */
  var processing = 0; // photos being shrunk right now
  STEPS.photos = {
    render: function (d) {
      var back = d.entryType === "Success story" ? "story" : "numbers";
      return html`
        ${backLink(back)}${progress(d, "photos")}
        <h1 class="f-title">Photos</h1>
        <p class="f-sub">Optional</p>
        ${errorBox()}
        <ul role="list" class="photo-list f-section">
          ${d.photos.map(function (ph, i) {
            return html`<li class="f-card photo-card">
              <img class="photo-card__img" data-thumb="${ph.id}" alt="Photo ${i + 1}" width="1920" height="1440">
              <fieldset class="choice-group"><legend class="field__label">Are there people in this photo?</legend>
                <div class="choices choices--2">
                  <label class="choice"><input type="radio" name="people-${ph.id}" value="no" data-people="${ph.id}" ${ph.showsPeople === false ? ui.raw("checked") : ""}><span>No</span></label>
                  <label class="choice"><input type="radio" name="people-${ph.id}" value="yes" data-people="${ph.id}" ${ph.showsPeople === true ? ui.raw("checked") : ""}><span>Yes</span></label>
                </div></fieldset>
              ${ph.showsPeople ? html`<fieldset class="choice-group"><legend class="field__label">Who is in it? Tick everyone who agreed.</legend>
                  ${d.consents.length ? html`<div class="choices">${d.consents.map(function (p) {
                    return html`<label class="choice choice--check"><input type="checkbox" data-in-photo="${ph.id}" value="${p.consentId}" ${ph.consentIds.indexOf(p.consentId) >= 0 ? ui.raw("checked") : ""}><span>${personLabel(p)}</span></label>`;
                  })}</div>` : ""}
                  ${personFor === ph.id ? personForm() : html`<button type="button" class="btn btn--outline f-btn" data-add-person="${ph.id}">${icon("plus", { size: 20 })}Add a Person</button>`}
                  <p class="small muted">If someone in the photo did not agree, remove the photo.</p>
                </fieldset>` : ""}
              <div class="field"><label class="field__label" for="cap-${ph.id}">What does it show? (optional)</label>
                <input class="input" id="cap-${ph.id}" data-caption="${ph.id}" maxlength="300" value="${ph.caption || ""}" placeholder="e.g. New water tank at the Tome family home"></div>
              <button type="button" class="btn btn--ghost f-btn" data-remove-photo="${ph.id}">${icon("xCircle", { size: 20 })}Remove Photo</button>
            </li>`;
          })}
        </ul>
        ${processing ? html`<p class="notice notice--info" role="status">${icon("refresh")}<span>Making the photo smaller…</span></p>` : ""}
        ${d.photos.length < MAX_PHOTOS ? html`
          <!-- Two buttons, because with one the phone decides: newer Android phones skip the
               camera and open the gallery. capture="environment" opens the back camera
               straight away; the second button has no capture, so it opens the gallery
               (or a file picker on a laptop, where capture is ignored). Both feed the same
               [data-file] handler in mount(). -->
          <div class="photo-btns">
            <label class="btn btn--primary f-btn f-btn--big file-btn">${icon("camera", { size: 24 })}${d.photos.length ? "Take Another Photo" : "Take a Photo"}
              <input type="file" accept="image/*" capture="environment" data-file class="visually-hidden"></label>
            <label class="btn btn--outline f-btn f-btn--big file-btn">${icon("image", { size: 24 })}Choose from Gallery
              <input type="file" accept="image/*" data-file class="visually-hidden"></label>
          </div>` : ""}
        <!-- With no photos yet, Take a Photo is the main action, so Skip is a plain outlined
             button. After a photo is added, Next becomes the main (gold) button. -->
        <button type="button" class="btn ${d.photos.length ? "btn--primary" : "btn--outline"} f-btn f-btn--big f-section" data-next>${d.photos.length ? "Next" : "Skip Photos"} ${icon("arrowRight", { size: 22 })}</button>`;
    },
    mount: function (page, d) {
      // Show each photo's small copy from the phone's storage.
      page.querySelectorAll("[data-thumb]").forEach(function (img) {
        // The preview fills the phone's width (~1,200 real pixels on a modern screen), so show the
        // full copy: the 480 px thumbnail stretched that wide looked pixelated even though the
        // photo being uploaded was sharp. It's already on the phone, so this costs no data.
        S.photos.get(img.getAttribute("data-thumb")).then(function (rec) { if (rec) img.src = URL.createObjectURL(rec.full || rec.thumb); });
      });
      // Camera and gallery buttons both land here (see the two inputs in render).
      page.querySelectorAll("[data-file]").forEach(function (file) { file.addEventListener("change", function () {
        var f = file.files[0];
        if (!f) return;
        processing++;
        F.refresh();
        SRCA.photos.prepare(f).then(function (out) {
          var id = S.uuid(), reportId = draft().id;
          return S.photos.put({ id: id, reportId: reportId, kind: "photo", full: out.full, thumb: out.thumb }).then(function () {
            update(function (x) {
              x.photos.push({ id: id, caption: "", showsPeople: null, consentIds: [], width: out.width, height: out.height, bytes: out.full.size });
            });
          });
        }).catch(function (err) {
          F.toast(err.message || "That photo couldn't be added.", "warning");
        }).then(function () { processing--; F.refresh(); });
      }); });
      page.querySelectorAll("[data-people]").forEach(function (r) {
        r.addEventListener("change", function () {
          var id = r.getAttribute("data-people");
          update(function (x) { x.photos.forEach(function (ph) { if (ph.id === id) { ph.showsPeople = r.value === "yes"; if (!ph.showsPeople) ph.consentIds = []; } }); });
          F.refresh();
        });
      });
      page.querySelectorAll("[data-in-photo]").forEach(function (c) {
        c.addEventListener("change", function () {
          var id = c.getAttribute("data-in-photo");
          update(function (x) {
            x.photos.forEach(function (ph) {
              if (ph.id !== id) return;
              ph.consentIds = ph.consentIds.filter(function (v) { return v !== c.value; });
              if (c.checked) ph.consentIds.push(c.value);
            });
          });
        });
      });
      page.querySelectorAll("[data-add-person]").forEach(function (b) {
        b.addEventListener("click", function () { personFor = b.getAttribute("data-add-person"); F.refresh(); });
      });
      // A person added from a photo is ticked for that photo straight away.
      bindPersonForm(page, function (x, person) {
        x.photos.forEach(function (ph) { if (ph.id === personFor) ph.consentIds.push(person.consentId); });
      });
      page.querySelectorAll("[data-caption]").forEach(function (inp) {
        inp.addEventListener("input", function () {
          var id = inp.getAttribute("data-caption");
          update(function (x) { x.photos.forEach(function (ph) { if (ph.id === id) ph.caption = inp.value; }); });
        });
      });
      page.querySelectorAll("[data-remove-photo]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-remove-photo");
          S.photos.remove(id).then(function () {
            update(function (x) { x.photos = x.photos.filter(function (ph) { return ph.id !== id; }); });
            F.refresh();
          });
        });
      });
      page.querySelector("[data-next]").addEventListener("click", function () {
        var x = draft();
        if (processing) return showError(page, "Wait a moment: a photo is still being made smaller.");
        var unanswered = x.photos.filter(function (ph) { return ph.showsPeople === null; });
        if (unanswered.length) return showError(page, "For each photo, answer: are there people in it?");
        var noConsent = x.photos.filter(function (ph) { return ph.showsPeople && !ph.consentIds.length; });
        if (noConsent.length) return showError(page, "Tick or add each person in the photo. If they didn't agree, remove the photo.");
        go("finish");
      });
    },
  };

  /* =================================================================
     Step 5: Anything to add? → Save
     ================================================================= */
  function summary(d) {
    var types = metricTypes();
    var nums = Object.keys(d.metrics).map(function (id) {
      var t = types.filter(function (m) { return String(m.id) === id; })[0];
      return t ? t.name + ": " + (t.unit === "SBD" ? "SBD " : "") + d.metrics[id] : null;
    }).filter(Boolean);
    var when = d.entryType === "Business update"
      ? new Date(d.month + "-01T00:00:00").toLocaleDateString([], { month: "long", year: "numeric" })
      : new Date(d.entryDate + "T00:00:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
    return html`<dl class="summary">
      <div><dt>Report</dt><dd>${F.typeLabel(d.entryType)}</dd></div>
      <div><dt>Project</dt><dd>${d.projectName}, ${d.community}</dd></div>
      <div><dt>${d.entryType === "Business update" ? "Month" : "Date"}</dt><dd>${when}</dd></div>
      ${nums.length ? html`<div><dt>Numbers</dt><dd>${nums.map(function (n) { return html`${n}<br>`; })}</dd></div>` : ""}
      <div><dt>Photos</dt><dd>${d.photos.length || "None"}</dd></div>
      ${d.consents.length ? html`<div><dt>People who agreed</dt><dd>${d.consents.map(function (p) { return p.name; }).join(", ")}</dd></div>` : ""}
      ${d.voice.length ? html`<div><dt>Voice notes</dt><dd>${d.voice.length}</dd></div>` : ""}
    </dl>`;
  }

  STEPS.finish = {
    render: function (d) {
      var g = gpsText(), story = d.entryType === "Success story";
      return html`
        ${backLink("photos")}${progress(d, "finish")}
        <h1 class="f-title">Check and Save</h1>
        ${errorBox()}
        <div class="f-card f-section">${summary(d)}</div>
        <p class="gps ${g.ok ? "gps--ok" : ""}" data-gps role="status">${icon("mapPin", { size: 18 })}<span>${g.text}</span></p>
        ${story ? "" : html`<div class="field f-section">
            <label class="field__label" for="notes">Anything else to add? (optional)</label>
            <textarea class="textarea" id="notes" rows="4" maxlength="4000" data-notes placeholder="e.g. The tank needs a new tap next visit.">${d.notes}</textarea>
          </div>
          ${voiceBlock(d)}`}
        <button type="button" class="btn btn--primary f-btn f-btn--big f-section" data-save>${icon("checkCircle", { size: 24 })}Save Report</button>`;
    },
    mount: function (page) {
      var notes = page.querySelector("[data-notes]");
      if (notes) notes.addEventListener("input", function () { update(function (d) { d.notes = notes.value; }); });
      if (page.querySelector("[data-voice-start], [data-voice-stop], [data-voice-audio]")) bindVoice(page);
      page.querySelector("[data-save]").addEventListener("click", function () {
        if (recorder) return showError(page, "Stop the voice recording first.");
        var d = draft(), btn = this;
        if (btn.getAttribute("aria-busy")) return;
        btn.setAttribute("aria-busy", "true");
        stopGps();
        var monthStart = d.month + "-01";
        var monthEnd = new Date(Number(d.month.slice(0, 4)), Number(d.month.slice(5, 7)), 0);
        var monthEndIso = d.month + "-" + String(monthEnd.getDate()).padStart(2, "0");
        var business = d.entryType === "Business update";
        var report = {
          id: d.id, kind: "new", state: "waiting", createdAt: new Date().toISOString(),
          projectId: d.projectId, projectName: d.projectName, community: d.community,
          entryType: d.entryType,
          // Business numbers are for a month: the report is dated the last day of it (or today, if sooner).
          entryDate: business ? (monthEndIso < localToday(0) ? monthEndIso : localToday(0)) : d.entryDate,
          latitude: d.gps ? d.gps.lat : null, longitude: d.gps ? d.gps.lng : null,
          gpsAccuracy: d.gps ? d.gps.acc : null, locationSource: d.gps ? "GPS" : "Project",
          notes: d.notes.trim(),
          metrics: Object.keys(d.metrics).map(function (id) {
            return { metricTypeId: Number(id), value: Number(d.metrics[id]),
              periodStart: business ? monthStart : d.entryDate, periodEnd: business ? monthEndIso : d.entryDate };
          }),
          consents: d.consents,
          photos: d.photos.map(function (ph) {
            return { id: ph.id, caption: ph.caption.trim(), altText: ph.caption.trim(), showsPeople: ph.showsPeople,
              consentIds: ph.consentIds, width: ph.width, height: ph.height };
          }),
          voiceNotes: d.voice.map(function (v) { return { id: v.id, mimeType: v.mime, seconds: v.seconds }; }),
          received: false, photosNeeded: null,
        };
        S.reports.put(report).then(function () {
          S.draft.set(null);
          var recent = S.recent.get([]).filter(function (id) { return id !== d.projectId; });
          recent.unshift(d.projectId);
          S.recent.set(recent.slice(0, 5));
          return F.reload();
        }).then(function () {
          location.hash = "#/saved";
          SRCA.sync.run();
        }, function () {
          btn.removeAttribute("aria-busy");
          showError(page, "The phone's storage is full. Delete some photos or apps, then try again.");
        });
      });
    },
  };

  /* =================================================================
     Saved!
     ================================================================= */
  F.register("saved", {
    title: "Saved",
    render: function () {
      var c = F.connection(), n = F.waitingCount();
      return html`<div class="saved">
        <span class="saved__icon" aria-hidden="true">${icon("checkCircle", { size: 56 })}</span>
        <h1 class="f-title">Saved on This Phone</h1>
        <p class="f-sub">${n ? "It will send by itself when you have signal. You don't need to do anything." : "It has been sent to the office."}</p>
        <p class="pill-inline pill--${c.cls}">${icon(c.icon, { size: 18 })}${c.text}</p>
        <a class="btn btn--primary f-btn f-btn--big f-section" href="#/new">${icon("plus", { size: 24 })}Record Another Report</a>
        <a class="btn btn--outline f-btn" href="#/home">Go Home</a>
      </div>`;
    },
  });
})();
