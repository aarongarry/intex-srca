/*
  Users & roles, Audit log, and System: the "running the organisation" screens.

  - #/users   (Admins only) staff, roles, MFA status, last sign-in, invite a user
  - #/audit   every change worth tracing: who did what, when, to which item
  - #/system  for the handoff: AI service and its fallback, AI accuracy, backups,
              email-domain health, running costs

  Why these matter to institutional funders: they show who can see donor and consent
  data, that every change is traceable, and that the system keeps working (and stays
  honest) when the AI service is down.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, D = A.data, M = window.SRCA_MOCK;

  var ROLE_HELP = {
    admin: "Everything, including exports and managing users.",
    editor: "Edit and publish content, review field entries. No exports or user management.",
    viewer: "Read-only. Good for board members.",
    field: "Submit reports using the field app.",
  };
  function roleBadge(role) {
    return html`<span class="badge ${role === "admin" ? "badge--solid" : role === "editor" ? "badge--success" : "badge--outline"}">${icon(role === "viewer" ? "eye" : "shield", { size: 15 })}${A.roles[role].label}</span>`;
  }

  /* ================= Users & roles ================= */
  A.register("users", {
    title: "Users & Roles",
    render: function () {
      return html`<div class="page-head"><h1 class="page-title">Users &amp; Roles</h1>
        <button type="button" class="btn btn--compact btn--primary" data-invite>Invite User</button></div>
        <section class="card" aria-labelledby="staff-heading">
          <h2 id="staff-heading">Staff accounts</h2>
          <p class="small muted" role="status">Loading staff…</p><div class="table-wrap" data-staff></div>
        </section>
        <section class="card" style="margin-top:20px"><h2>What each role can do</h2>
          <dl class="dl dl--stack">${Object.keys(ROLE_HELP).map(role => html`<dt>${roleBadge(role)}</dt><dd>${ROLE_HELP[role]}</dd>`)}</dl>
        </section>`;
    },
    mount: function (page) {
      const list = page.querySelector("[data-staff]");
      const notice = page.querySelector("[role=status]");
      let staff = [];
      async function refresh() {
        try {
          const { users } = await SRCA.api.get("/api/admin/users");
          staff = users;
          list.innerHTML = html`<table class="table">
            <thead><tr><th scope="col">Staff member</th><th scope="col">Role</th><th scope="col">Account</th>
              <th scope="col">MFA</th><th scope="col">Last sign-in</th><th scope="col">Actions</th></tr></thead>
            <tbody>${users.map(u => html`<tr>
              <td><strong>${u.name}</strong><br><span class="small muted">${u.email}</span></td><td>${u.roleName}</td>
              <td>${u.pending ? html`Awaiting setup<br><button type="button" class="btn btn--compact btn--ghost" data-renew="${u.id}">New setup link</button>` : u.active ? "Active" : "Inactive"}</td>
              <td>${u.mfa ? "On" : "Off"}</td><td>${u.lastLogin ? ui.date(u.lastLogin.slice(0, 10)) : "—"}</td>
              <td>${u.role !== "admin" ? html`<button type="button" class="btn btn--compact btn--ghost" data-edit-role="${u.id}" aria-label="Edit role for ${u.name}">Edit role</button>` : ""}</td>
            </tr>`)}</tbody>
          </table>`;
          notice.textContent = "";
        } catch (error) {
          notice.textContent = error.message;
        }
      }
      page.querySelector("[data-invite]").addEventListener("click", () => openInvite(refresh));
      list.addEventListener("click", async event => {
        const edit = event.target.closest("[data-edit-role]");
        if (edit) {
          const user = staff.find(u => String(u.id) === edit.dataset.editRole);
          if (user) openRoleEditor(user, refresh);
          return;
        }
        const button = event.target.closest("[data-renew]");
        if (!button) return;
        button.disabled = true;
        try {
          const { token } = await SRCA.api.post("/api/admin/users/" + button.dataset.renew + "/setup-link");
          showSetupLink(token);
        } catch (error) {
          notice.textContent = error.message;
        } finally {
          button.disabled = false;
        }
      });
      refresh();
    },
  });

  function openRoleEditor(user, refresh) {
    A.openDialog({
      title: "Edit staff role",
      body: html`<form id="staff-role-form" method="post">
        <p>${user.name}</p>
        <label class="field"><span class="field__label">Role</span><select class="select" name="role">
          ${Object.entries(A.roles).map(([role, info]) => html`<option value="${role}" ${role === user.role ? "selected" : ""}>${info.label}</option>`)}
        </select></label>
        <p role="status"></p>
      </form>`,
      foot: html`<button type="submit" class="btn btn--compact btn--primary" form="staff-role-form">Save role</button>`,
      mount: function (dlg) {
        const form = dlg.querySelector("form");
        const button = dlg.querySelector("[type=submit]");
        form.addEventListener("submit", async event => {
          event.preventDefault();
          if (button.disabled) return;
          button.disabled = true;
          try {
            await SRCA.api.put("/api/admin/users/" + user.id + "/role", { role: form.elements.role.value });
            dlg.close();
            refresh();
          } catch (error) {
            form.querySelector("[role=status]").textContent = error.message;
          } finally {
            button.disabled = false;
          }
        });
      },
    });
  }

  function openInvite(refresh) {
    A.openDialog({
      title: "Invite a User",
      body: html`<form id="staff-invite-form" method="post" class="stack" style="gap:16px">
        <label class="field"><span class="field__label">Full name</span><input class="input" name="name" maxlength="150" required></label>
        <label class="field"><span class="field__label">Staff email</span><input class="input" name="email" type="email" maxlength="255" required></label>
        <label class="field"><span class="field__label">Role</span><select class="select" name="role">
          ${["viewer", "editor", "admin", "field"].map(role => html`<option value="${role}">${A.roles[role].label}</option>`)}
        </select></label><p role="status"></p>
      </form>`,
      foot: html`<button type="submit" class="btn btn--compact btn--primary" form="staff-invite-form">Create Setup Link</button>`,
      mount: function (dlg) {
        const form = dlg.querySelector("form");
        const button = dlg.querySelector("[type=submit]");
        form.addEventListener("submit", async event => {
          event.preventDefault();
          if (button.disabled) return;
          button.disabled = true;
          try {
            const { token } = await SRCA.api.post("/api/admin/users", Object.fromEntries(new FormData(form)));
            dlg.close();
            showSetupLink(token);
            refresh();
          } catch (error) {
            form.querySelector("[role=status]").textContent = error.message;
          } finally {
            button.disabled = false;
          }
        });
      },
    });
  }

  function showSetupLink(token) {
    const link = new URL("/admin/setup.html", location.origin);
    link.hash = token;
    A.openDialog({
      title: "Staff Setup Link",
      body: html`<p>Share this link privately with the staff member. It expires in 24 hours and can be used once.</p>
        <label class="field"><span class="field__label">Setup link</span><input class="input" value="${link.href}" readonly></label>
        <p role="status"></p>`,
      foot: html`<button type="button" class="btn btn--compact btn--primary" data-copy>Copy Link</button>`,
      mount: function (dlg) {
        const input = dlg.querySelector("input");
        dlg.querySelector("[data-copy]").addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(input.value);
            dlg.querySelector("[role=status]").textContent = "Link copied.";
          } catch {
            input.focus();
            input.select();
          }
        });
      },
    });
  }

  /* ================= Audit log =================
     Live: GET /api/admin/audit (routes/admin-audit.js), 50 rows at a time, newest first.
     The server keeps the log read-only, so this screen only reads and exports it. */
  var AUDIT_API = "/api/admin/audit";
  // How each stored action reads on screen, and its icon (icon + words, never colour alone).
  var ACTIONS = {
    login: ["Signed in", "lock"], logout: ["Signed out", "logout"], create: ["Created", "plus"],
    update: ["Edited", "edit"], delete: ["Deleted", "xCircle"], export: ["Exported CSV", "download"],
    publish: ["Published", "upload"], approve: ["Approved", "checkCircle"], reject: ["Rejected", "xCircle"],
    resolve: ["Chose a version", "conflict"],
  };
  var TABLES = {
    field_entries: "Field entry", projects: "Project", accounts: "Organization", contacts: "Contact",
    account_notes: "CRM note", users: "Staff account", content_revisions: "Page", inquiries: "Inquiry",
    audit_logs: "Audit log", media: "Photo", consents: "Consent",
  };
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
  var audit = { key: null, rows: null, next: null, people: [], actions: [], error: null, loading: false };

  function actionLabel(a) { return (ACTIONS[a] || [a.charAt(0).toUpperCase() + a.slice(1)])[0]; }

  // "Field entry BBBBBBBB" with a link where there's a screen for it.
  function auditItem(r) {
    var label = TABLES[r.table] || r.table.replace(/_/g, " ");
    var rec = r.recordName || (UUID_RE.test(r.record) ? r.record.slice(0, 8).toUpperCase() : r.record);
    // Exports and sign-ins describe themselves; don't repeat the table name.
    var text = r.action === "export" ? rec : r.table === "users" && /^(login|logout)$/.test(r.action) ? "Staff sign-in" : label + " " + rec;
    if (r.table === "field_entries" && UUID_RE.test(r.record)) return html`<a href="#/field-review/${r.record}">${text}</a>`;
    if (r.table === "projects") return html`<a href="#/projects">${text}</a>`;
    if (r.table === "accounts" || r.table === "contacts" || r.table === "account_notes") return html`<a href="#/crm">${text}</a>`;
    return text;
  }

  function auditQuery(who, action) {
    var q = new URLSearchParams();
    if (who) q.set("user", who);
    if (action) q.set("action", action);
    return q.toString();
  }

  function loadAudit(who, action, more) {
    var key = auditQuery(who, action);
    if (audit.loading || (!more && audit.key === key && audit.rows)) return;
    audit.loading = true;
    var q = new URLSearchParams(key);
    if (more) q.set("before", audit.next);
    SRCA.api.get(AUDIT_API + (q.toString() ? "?" + q : "")).then(function (data) {
      audit.rows = more ? audit.rows.concat(data.entries) : data.entries;
      audit.key = key; audit.next = data.next; audit.people = data.people; audit.actions = data.actions; audit.error = null;
    }, function (err) { if (err.status !== 401) audit.error = err.message; })
      .then(function () { audit.loading = false; if (ui.parseHash().path === "audit") A.refresh(); });
  }

  A.register("audit", {
    title: "Audit Log",
    render: function (ctx) {
      var who = ctx.query.get("who") || "", action = ctx.query.get("action") || "";
      var ready = audit.rows && audit.key === auditQuery(who, action);
      var rows = ready ? audit.rows : [];
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">Audit Log</h1>
          <p class="page-sub">Every sign-in, edit, approval, export and role change. Entries can't be edited or deleted.</p>
        </div><div class="page-actions">${A.gatedButton("export", { label: "Export CSV", icon: "download", cls: "btn--compact btn--outline", attrs: "data-export", tipEnd: true })}</div></div>
        <div class="toolbar">
          <div class="field"><label class="field__label" for="a-who">Who</label>
            <select class="select" id="a-who" data-filter="who"><option value="">Everyone</option>
              ${audit.people.map(function (u) { return html`<option value="${u.id}" ${String(u.id) === who ? ui.raw("selected") : ""}>${u.name}</option>`; })}</select></div>
          <div class="field"><label class="field__label" for="a-action">Action</label>
            <select class="select" id="a-action" data-filter="action"><option value="">All actions</option>
              ${audit.actions.map(function (x) { return html`<option value="${x}" ${x === action ? ui.raw("selected") : ""}>${actionLabel(x)}</option>`; })}</select></div>
        </div>
        <section class="card">
          ${audit.error ? html`<div class="empty">${icon("warning", { size: 28 })}<p><b>Couldn't load the audit log.</b> ${audit.error}</p>
              <button type="button" class="btn btn--compact btn--outline" data-retry>Try Again</button></div>`
          : !ready ? html`<div class="empty" aria-busy="true">${icon("clock", { size: 28 })}<p>Loading the audit log…</p></div>`
          : html`<p class="small muted" aria-live="polite">${audit.next ? "Showing the latest " + ui.plural(rows.length, "entry", "entries") : ui.plural(rows.length, "entry", "entries")}</p>
          ${rows.length ? html`<div class="table-wrap"><table class="table">
            <caption class="visually-hidden">Audit log, newest first</caption>
            <thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Item</th></tr></thead>
            <tbody>${rows.map(function (a) {
              var act = ACTIONS[a.action] || [actionLabel(a.action), "dot"];
              return html`<tr>
                <td class="nowrap">${ui.date(a.at.slice(0, 10))}<div class="small muted">${ui.time(a.at)}</div></td>
                <td>${a.who}</td>
                <td><span class="badge badge--outline">${icon(act[1], { size: 15 })}${act[0]}</span></td>
                <td>${auditItem(a)}</td>
              </tr>`;
            })}</tbody></table></div>
            ${audit.next ? html`<button type="button" class="btn btn--compact btn--outline" data-more>Load Older Entries</button>` : ""}`
            : html`<div class="empty">${icon("list", { size: 28 })}<p>No entries match these filters.</p></div>`}`}
        </section>`;
    },
    mount: function (page, ctx) {
      var who = ctx.query.get("who") || "", action = ctx.query.get("action") || "";
      loadAudit(who, action);
      page.querySelectorAll("[data-filter]").forEach(function (sel) {
        sel.addEventListener("change", function () { var c = {}; c[sel.dataset.filter] = sel.value; A.setQuery(c); });
      });
      var more = page.querySelector("[data-more]");
      if (more) more.addEventListener("click", function () { more.setAttribute("aria-busy", "true"); loadAudit(who, action, true); });
      var retry = page.querySelector("[data-retry]");
      if (retry) retry.addEventListener("click", function () { audit.error = null; audit.rows = null; A.refresh(); });
      var exp = page.querySelector("[data-export]");
      if (exp) exp.addEventListener("click", function () {
        if (exp.getAttribute("aria-busy") === "true") return;
        exp.setAttribute("aria-busy", "true");
        var q = auditQuery(who, action);
        SRCA.api.download(AUDIT_API + "/export.csv" + (q ? "?" + q : "")).then(function () {
          // The export itself is now the newest audit row: reload so it shows.
          audit.rows = null;
          A.toast("Audit log downloaded. The export was recorded in the log.", "download");
          A.refresh();
        }, function (err) { A.toast(err.message, "warning"); })
          .then(function () { exp.removeAttribute("aria-busy"); });
      });
    },
  });

  /* ================= System ================= */
  var aiDown = false; // demo switch: shows what happens when the AI service is unavailable

  A.register("system", {
    title: "System",
    render: function () {
      var S = M.system, acc = S.aiAccuracy;
      var tot = acc.byField.reduce(function (t, f) { return { a: t.a + f.accepted, o: t.o + f.overridden }; }, { a: 0, o: 0 });
      var pct = Math.round((tot.a / (tot.a + tot.o)) * 100);
      var restoreDays = ui.daysBetween(S.backups.lastRestoreTest, M.meta.today);
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">System</h1>
          <p class="page-sub">How the site runs: AI, backups, email and costs. Useful for handover.</p>
        </div></div>

        <div class="sys-grid">
          <section class="card" aria-labelledby="ai-title">
            <div class="card__head"><h2 class="card__title" id="ai-title">AI Service</h2>
              ${aiDown ? html`<span class="badge badge--danger">${icon("xCircle", { size: 15 })}Unavailable</span>` : html`<span class="badge badge--success">${icon("checkCircle", { size: 15 })}Available</span>`}</div>
            <dl class="dl dl--stack">
              <dt>Provider</dt><dd>${S.ai.provider}</dd>
              <dt>Estimated cost</dt><dd>${S.ai.monthlyCost}</dd>
              <dt>What it receives</dt><dd><ul class="ticks">${S.ai.receives.map(function (x) { return html`<li>${icon("check", { size: 15 })}${x}</li>`; })}</ul></dd>
              <dt>Never sent to it</dt><dd><ul class="ticks ticks--no">${S.ai.never.map(function (x) { return html`<li>${icon("close", { size: 15 })}${x}</li>`; })}</ul></dd>
            </dl>
            ${aiDown ? html`<p class="notice notice--warning">${icon("warning")}<span><b>Fallback is on.</b> Staff write replies by hand, triage suggestions are hidden, and donor updates start from a blank template. Nothing else stops working.</span></p>` : ""}
            <label class="switch small" style="margin-top:10px"><input type="checkbox" id="ai-switch" data-ai-switch ${aiDown ? ui.raw("checked") : ""}><span class="switch__track"></span>Simulate "AI unavailable" (demo)</label>
          </section>

          <section class="card" aria-labelledby="acc-title">
            <div class="card__head"><h2 class="card__title" id="acc-title">AI Accuracy</h2><span class="badge badge--outline">${icon("info", { size: 15 })}Sample data</span></div>
            <p><b class="big-num">${pct}%</b> of suggestions accepted <span class="small muted">(${ui.number(tot.a)} accepted, ${ui.number(tot.o)} overridden · ${acc.period})</span></p>
            <ul role="list" class="acc-list">${acc.byField.map(function (f) {
              var p = Math.round((f.accepted / (f.accepted + f.overridden)) * 100);
              return html`<li><span class="acc-list__top"><span>${f.field}</span><span class="small"><b>${p}%</b> accepted · ${f.overridden} overridden</span></span>
                <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="${f.field}: ${p}% accepted"><div class="progress__bar" style="--value:${p / 100}"></div></div></li>`;
            })}</ul>
            <p class="small muted">Every Override in the CRM counts here. A low score (like likely value) shows where staff should keep a closer eye.</p>
          </section>

          <section class="card" aria-labelledby="bk-title">
            <div class="card__head"><h2 class="card__title" id="bk-title">Backups</h2><span class="badge badge--success">${icon("checkCircle", { size: 15 })}Healthy</span></div>
            <dl class="dl dl--stack">
              <dt>Last daily backup</dt><dd>${ui.when(S.backups.last, M.meta.today)} · kept for ${S.backups.keepDays} days</dd>
              <dt>Last tested restore</dt><dd>${ui.date(S.backups.lastRestoreTest.slice(0, 10))} (${restoreDays} days ago). Test monthly.</dd>
            </dl>
            ${A.gatedButton("export", { label: "Run Restore Test", icon: "refresh", cls: "btn--compact btn--outline", attrs: "data-restore-test" })}
          </section>

          <section class="card" aria-labelledby="em-title">
            <div class="card__head"><h2 class="card__title" id="em-title">Email Domain Health</h2></div>
            <ul role="list" class="health">${S.emailHealth.map(function (h) {
              var ok = h.status === "pass";
              return html`<li><span class="health__key">${h.key}</span>
                ${ok ? html`<span class="badge badge--success">${icon("checkCircle", { size: 15 })}Pass</span>` : html`<span class="badge badge--warning">${icon("warning", { size: 15 })}Needs attention</span>`}
                <span class="small muted health__detail">${h.detail}</span></li>`;
            })}</ul>
            <p class="small muted">These stop SR&amp;C's emails landing in spam and stop others pretending to be SR&amp;C.</p>
          </section>

          <section class="card sys-wide" aria-labelledby="cost-title">
            <div class="card__head"><h2 class="card__title" id="cost-title">Running Costs</h2><span class="badge badge--outline">${icon("info", { size: 15 })}Placeholders</span></div>
            <div class="table-wrap"><table class="table">
              <caption class="visually-hidden">Monthly running costs (to be confirmed)</caption>
              <thead><tr><th scope="col">Item</th><th scope="col">Notes</th><th scope="col" class="num">Per month (USD)</th></tr></thead>
              <tbody>${S.costs.map(function (c) { return html`<tr><td>${c.item}</td><td class="muted">${c.note}</td><td class="num muted">To be confirmed</td></tr>`; })}</tbody>
            </table></div>
          </section>
        </div>`;
    },
    mount: function (page) {
      var sw = page.querySelector("[data-ai-switch]");
      sw.addEventListener("change", function () { aiDown = sw.checked; A.refresh(); });
      var rt = page.querySelector("[data-restore-test]");
      if (rt) rt.addEventListener("click", function () { A.fakeBusy(rt, "Prototype: a restore test would run on a copy of the database. Nothing was changed."); });
    },
  });
})();
