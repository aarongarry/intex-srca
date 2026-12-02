/*
  SR&C Field: storage on the phone.

  Two kinds of storage, chosen for what they hold:
  - IndexedDB ("srca-field" database) for reports waiting to send and their photos.
    It survives the app being closed, the phone restarting and days without signal, and
    it can hold photos (binary Blobs), which localStorage can't.
      reports: one record per report or fix, keyed by its ID (a UUID made on the phone)
      photos:  the shrunk photo + thumbnail for each report, deleted once uploaded
  - localStorage for small things the screens read instantly: who's signed in, the
    project list, the last copy of "my reports" from the server, an unfinished report.

  Why IDs are made on the phone: the server recognises a report it has already received
  by its ID, so a report that's sent twice (signal dropped before our "OK" arrived) is
  never saved twice.
*/
window.SRCA = window.SRCA || {};

SRCA.store = (function () {
  "use strict";

  var DB_NAME = "srca-field", DB_VERSION = 1;
  var dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains("reports")) db.createObjectStore("reports", { keyPath: "id" });
        if (!db.objectStoreNames.contains("photos")) {
          db.createObjectStore("photos", { keyPath: "id" }).createIndex("reportId", "reportId");
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  // Run one IndexedDB request inside a transaction and resolve when the transaction commits
  // (not just when the request succeeds), so "saved" really means saved.
  function tx(storeName, mode, work) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(storeName, mode);
        var result;
        var req = work(t.objectStore(storeName));
        if (req) req.onsuccess = function () { result = req.result; };
        t.oncomplete = function () { resolve(result); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error || new Error("Storage full")); };
      });
    });
  }

  /* ---------- Reports and photos (IndexedDB) ---------- */
  var reports = {
    put: function (r) { return tx("reports", "readwrite", function (s) { return s.put(r); }); },
    get: function (id) { return tx("reports", "readonly", function (s) { return s.get(id); }); },
    all: function () {
      return tx("reports", "readonly", function (s) { return s.getAll(); }).then(function (list) {
        return (list || []).sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; });
      });
    },
    remove: function (id) { return tx("reports", "readwrite", function (s) { return s.delete(id); }); },
  };

  var photos = {
    put: function (p) { return tx("photos", "readwrite", function (s) { return s.put(p); }); },
    get: function (id) { return tx("photos", "readonly", function (s) { return s.get(id); }); },
    remove: function (id) { return tx("photos", "readwrite", function (s) { return s.delete(id); }); },
    forReport: function (reportId) {
      return tx("photos", "readonly", function (s) { return s.index("reportId").getAll(reportId); });
    },
    removeForReport: function (reportId) {
      return photos.forReport(reportId).then(function (list) {
        return Promise.all((list || []).map(function (p) { return photos.remove(p.id); }));
      });
    },
  };

  /* ---------- Small saved values (localStorage) ---------- */
  function readJson(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try {
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* storage full or blocked: the app keeps working from memory */ }
  }
  function local(key) {
    return { get: function (fallback) { return readJson(key, fallback); }, set: function (v) { writeJson(key, v); } };
  }

  // Random UUID for new reports/photos/people. crypto.randomUUID needs HTTPS (or localhost),
  // which the app always runs on; the fallback covers older Android browsers.
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }

  // Wipe everything (sign out). Callers check first that nothing is waiting to send.
  function clearAll() {
    ["srca-field-me", "srca-field-setup", "srca-field-server", "srca-field-draft", "srca-field-recent", "srca-field-lastsync", "srca-field-signedin"]
      .forEach(function (k) { localStorage.removeItem(k); });
    return openDb().then(function (db) {
      return new Promise(function (resolve) {
        var t = db.transaction(["reports", "photos"], "readwrite");
        t.objectStore("reports").clear();
        t.objectStore("photos").clear();
        t.oncomplete = resolve; t.onerror = resolve;
      });
    });
  }

  // How much of the phone's storage the app uses (shown on the Sync screen).
  function usage() {
    if (!navigator.storage || !navigator.storage.estimate) return Promise.resolve(null);
    return navigator.storage.estimate().then(function (e) { return e.usage || 0; }, function () { return null; });
  }

  // Ask the browser not to clear our storage when the phone is low on space.
  // (Android Chrome grants this to installed apps; harmless if refused.)
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});

  return {
    reports: reports,
    photos: photos,
    me: local("srca-field-me"),               // signed-in user (so the app works offline)
    setup: local("srca-field-setup"),         // projects + questions from /api/field/setup
    server: local("srca-field-server"),       // last copy of my reports from the server
    draft: local("srca-field-draft"),         // the report being filled in right now
    recent: local("srca-field-recent"),       // recently used project IDs (shown first)
    lastSync: local("srca-field-lastsync"),
    signedInAt: local("srca-field-signedin"), // when this phone signed in (Account: "signed in until")
    uuid: uuid,
    clearAll: clearAll,
    usage: usage,
  };
})();
