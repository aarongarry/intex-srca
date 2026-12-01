/*
  Tiny wrapper around fetch() for the staff API (/api/...).

  Why: every screen needs the same things when it talks to the server:
  - send and receive JSON (the server rejects non-JSON writes as a CSRF guard),
  - send the session cookie,
  - turn an error response into a thrown Error with the server's plain-language message,
  - notice when the session has ended (401) so the app can go back to the sign-in screen.

  Usage:
    SRCA.api.get("/api/admin/dashboard").then(function (data) { ... })
    SRCA.api.post("/api/auth/login", { email: e, password: p })
*/
window.SRCA = window.SRCA || {};

SRCA.api = (function () {
  "use strict";

  function request(method, url, body) {
    var opts = {
      method: method,
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.ok) return data;
        var err = new Error(data.error || "Something went wrong. Please try again.");
        err.status = res.status;
        err.data = data;
        // Session expired or signed out elsewhere: tell the app shell (sign-in calls handle 401 themselves).
        if (res.status === 401 && url.indexOf("/api/auth/") !== 0) {
          document.dispatchEvent(new CustomEvent("srca:signed-out"));
        }
        throw err;
      });
    }, function () {
      // fetch() itself failed: no connection (common in the provinces) or the server is down.
      var err = new Error("Can't reach the server. Check your connection and try again.");
      err.status = 0;
      throw err;
    });
  }

  return {
    get: function (url) { return request("GET", url); },
    post: function (url, body) { return request("POST", url, body || {}); },
    put: function (url, body) { return request("PUT", url, body || {}); },
    del: function (url) { return request("DELETE", url, {}); },
  };
})();
