/*
  SR&C Field: sending saved reports to the office.

  When it runs: when the app opens, when the phone gets signal back ("online" event),
  when the app comes back to the screen, right after a report is saved, every minute
  while anything is waiting, and when the worker taps "Send now".

  What one run does, in order:
  1. Each report waiting on the phone, oldest first:
     a. send the report itself (small: a few KB of text and numbers);
     b. then each photo, one at a time: thumbnail first, then the full copy.
        A photo is deleted from the phone only after the server confirms it.
     If the signal drops, the run stops. Next time it continues from the first thing the
     server doesn't have yet: the server says which photos it still needs, so finished
     photos are never sent again.
  2. Fixes to earlier reports, the same way.
  3. Fetch "my reports" so the phone can show what was approved or sent back.

  Errors are sorted into three kinds, because each needs a different response:
  - no signal / server busy  → stop quietly, try again later (waiting gets longer each time)
  - signed out (401)         → keep everything, ask the worker to sign in
  - the report itself is wrong (400) → mark it "Needs fixing" with the server's message,
    and carry on with the other reports
*/
window.SRCA = window.SRCA || {};

SRCA.sync = (function () {
  "use strict";
  var S = SRCA.store;

  var state = {
    running: false,
    needsSignIn: false,
    lastError: null,           // plain-language reason the last run stopped
    progress: null,            // { done, total, label } while sending
  };
  var listeners = [];
  var retryTimer = null, retryDelay = 30 * 1000;

  function notify() { listeners.forEach(function (fn) { try { fn(state); } catch (e) {} }); }
  function onChange(fn) { listeners.push(fn); }

  /* ---------- Talking to the server ----------
     Our own small fetch wrapper (not shared/js/api.js) because sync needs timeouts and
     needs to tell "no signal" apart from "the server said no". */
  function request(method, url, body, contentType, timeoutMs) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || 30000) : null;
    var opts = { method: method, credentials: "same-origin", headers: { Accept: "application/json" }, signal: ctrl && ctrl.signal };
    if (body !== undefined) {
      opts.headers["Content-Type"] = contentType || "application/json";
      opts.body = contentType ? body : JSON.stringify(body);
    }
    return fetch(url, opts).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.ok) return data;
        var err = new Error(data.error || "The server couldn't take this right now.");
        err.status = res.status;
        throw err;
      });
    }, function () {
      clearTimeout(timer);
      var err = new Error("No signal. Your reports are safe on this phone.");
      err.status = 0;
      throw err;
    });
  }
  // 0 = no connection, 5xx = server trouble, 408/429 = try later: all "temporary".
  function temporary(err) { return !err.status || err.status >= 500 || err.status === 408 || err.status === 429; }

  /* ---------- Project list and "my reports" ---------- */
  function refreshSetup() {
    return request("GET", "/api/field/setup").then(function (data) {
      S.setup.set({ projects: data.projects, metricTypes: data.metricTypes, fetchedAt: new Date().toISOString() });
      S.me.set(data.me);
      return data;
    });
  }

  function refreshMyReports() {
    return request("GET", "/api/field/entries").then(function (data) {
      S.server.set({ entries: data.entries, fetchedAt: new Date().toISOString() });
      // Reports the server now lists are fully handled: remove the phone's copy.
      var onServer = {};
      data.entries.forEach(function (e) { onServer[e.id] = e; });
      return S.reports.all().then(function (list) {
        return Promise.all(list.filter(function (r) {
          return r.state === "sent" && (r.kind === "fix" || (onServer[r.id] && !onServer[r.id].photosMissing));
        }).map(function (r) { return S.reports.remove(r.id); }));
      });
    });
  }

  /* ---------- Sending one report ---------- */
  function payloadFor(r) {
    return {
      entryId: r.id, projectId: r.projectId, entryType: r.entryType, entryDate: r.entryDate,
      latitude: r.latitude, longitude: r.longitude, gpsAccuracy: r.gpsAccuracy, locationSource: r.locationSource,
      notes: r.notes, recordedAt: r.createdAt, metrics: r.metrics, consents: r.consents,
      photos: r.photos.map(function (p) {
        return { mediaId: p.id, caption: p.caption, altText: p.altText, showsPeople: p.showsPeople,
          consentIds: p.consentIds, width: p.width, height: p.height };
      }),
      voiceNotes: (r.voiceNotes || []).map(function (v) { return { voiceId: v.id, mimeType: v.mimeType, seconds: v.seconds }; }),
    };
  }

  function sendReport(r, step) {
    var chain = Promise.resolve();
    if (!r.received) {
      chain = request("POST", "/api/field/entries", payloadFor(r)).then(function (res) {
        r.received = true;
        r.photosNeeded = res.photosNeeded || [];
        r.voiceNeeded = res.voiceNeeded || [];
        return S.reports.put(r);
      });
    }
    return chain.then(function () {
      // One photo at a time, so a dropped signal only loses the photo in flight.
      var queue = (r.photosNeeded || []).slice();
      function next() {
        if (!queue.length) return Promise.resolve();
        var id = queue.shift();
        step("Sending photo " + (r.photos.length - queue.length) + " of " + r.photos.length);
        return S.photos.get(id).then(function (p) {
          if (!p) return; // already uploaded and cleaned up on an earlier run
          var thumb = p.thumbSent ? Promise.resolve() :
            request("PUT", "/api/field/media/" + id + "?part=thumb", p.thumb, "image/jpeg", 60000)
              .then(function () { p.thumbSent = true; return S.photos.put(p); });
          return thumb
            .then(function () { return request("PUT", "/api/field/media/" + id, p.full, "image/jpeg", 120000); })
            .then(function () { return S.photos.remove(id); }); // confirmed: free the space
        }).then(function () {
          r.photosNeeded = queue.slice();
          return S.reports.put(r);
        }).then(next);
      }
      return next();
    }).then(function () {
      // Voice notes after photos (photos matter more to the office), one at a time.
      var voices = (r.voiceNeeded || []).slice();
      function nextVoice() {
        if (!voices.length) return Promise.resolve();
        var id = voices.shift();
        step("Sending voice note");
        return S.photos.get(id).then(function (v) {
          if (!v) return;
          return request("PUT", "/api/field/voice/" + id, v.blob, v.mime || "audio/webm", 120000)
            .then(function () { return S.photos.remove(id); });
        }).then(function () {
          r.voiceNeeded = voices.slice();
          return S.reports.put(r);
        }).then(nextVoice);
      }
      return nextVoice();
    }).then(function () {
      r.state = "sent";
      r.sentAt = new Date().toISOString();
      r.error = null;
      return S.reports.put(r);
    });
  }

  function sendFix(f) {
    return request("PUT", "/api/field/entries/" + f.entryId, {
      editId: f.id, baseVersion: f.baseVersion, entryDate: f.entryDate, notes: f.notes, metrics: f.metrics,
    }).then(function (res) {
      f.state = "sent";
      f.conflict = !!res.conflict;
      return S.reports.put(f);
    });
  }

  /* ---------- One full run ---------- */
  function run() {
    if (state.running) return Promise.resolve(state);
    if (!S.me.get(null)) return Promise.resolve(state); // nobody signed in on this phone
    if (navigator.onLine === false) {
      state.lastError = "No signal. Your reports are safe on this phone.";
      notify();
      return Promise.resolve(state);
    }
    state.running = true;
    state.lastError = null;
    notify();

    var work = function () {
      return S.reports.all().then(function (list) {
        var todo = list.filter(function (r) { return r.state === "waiting"; });
        var total = todo.length, done = 0;
        function step(label) { state.progress = { done: done, total: total, label: label }; notify(); }

        function next() {
          if (!todo.length) return Promise.resolve();
          var r = todo.shift();
          step("Sending report " + (done + 1) + " of " + total);
          var send = r.kind === "fix" ? sendFix(r) : sendReport(r, step);
          return send.then(function () { done++; return next(); }, function (err) {
            if (err.status === 401) throw err;
            if (temporary(err)) throw err;
            // The server refused this report (e.g. project closed). Park it and keep going.
            r.state = "problem";
            r.error = err.message;
            return S.reports.put(r).then(function () { done++; return next(); });
          });
        }
        return next();
      })
      .then(function () {
        // Fresh project list at most every 6 hours (projects rarely change; data is costly).
        var setup = S.setup.get(null);
        var stale = !setup || Date.now() - Date.parse(setup.fetchedAt) > 6 * 3600 * 1000;
        return stale ? refreshSetup() : null;
      })
      .then(refreshMyReports)
      .then(function () {
        state.needsSignIn = false;
        S.lastSync.set(new Date().toISOString());
        retryDelay = 30 * 1000;
      });
    };

    // If the browser supports Web Locks, two open tabs can't sync the same report at once.
    var guarded = navigator.locks && navigator.locks.request
      ? navigator.locks.request("srca-field-sync", work) : work();

    return guarded.catch(function (err) {
      if (err.status === 401) {
        state.needsSignIn = true;
        state.lastError = "Sign in again to send your reports. Nothing has been lost.";
      } else {
        state.lastError = err.message;
        // Try again later, waiting longer each time (30 s, 1 min, 2 min … up to 10 min).
        clearTimeout(retryTimer);
        retryTimer = setTimeout(run, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 10 * 60 * 1000);
      }
    }).then(function () {
      state.running = false;
      state.progress = null;
      notify();
      return state;
    });
  }

  // Count of things still on the phone (for the status bar and Home).
  function pending() {
    return S.reports.all().then(function (list) {
      return list.filter(function (r) { return r.state === "waiting"; });
    });
  }

  /* ---------- Automatic triggers ---------- */
  function start() {
    window.addEventListener("online", function () { retryDelay = 30 * 1000; run(); });
    window.addEventListener("offline", notify);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) run(); });
    setInterval(function () {
      pending().then(function (list) { if (list.length) run(); });
    }, 60 * 1000);
    run();
  }

  return {
    state: state,
    onChange: onChange,
    run: run,
    start: start,
    pending: pending,
    refreshSetup: refreshSetup,
    request: request,
  };
})();
