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
  var A = SRCA.admin;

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
              <td>${u.mfa ? html`On<br><button type="button" class="btn btn--compact btn--ghost" data-mfa-reset="${u.id}" aria-label="Reset two-step sign-in for ${u.name}">Reset</button>` : "Off"}</td><td>${u.lastLogin ? ui.date(u.lastLogin.slice(0, 10)) : "—"}</td>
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
        const reset = event.target.closest("[data-mfa-reset]");
        if (reset) {
          const user = staff.find(u => String(u.id) === reset.dataset.mfaReset);
          if (user) openMfaReset(user, refresh);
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

  /* Reset two-step sign-in (lost or new phone). A confirm step first, because it lowers
     that account's protection to password-only until they set it up again. */
  function openMfaReset(user, refresh) {
    A.openDialog({
      title: "Reset two-step sign-in?",
      body: html`<p><b>${user.name}</b> will sign in with just their password until they set up two-step sign-in again from their account page.</p>
        <p class="small muted">Do this when someone has lost or replaced their phone. Check it's really them first (call or ask in person), because this is what an attacker would ask for. It's recorded in the audit log.</p>
        <p class="small" role="alert" data-error hidden></p>`,
      foot: html`<button type="button" class="btn btn--compact btn--ghost" data-dlg-close>Cancel</button>
        <button type="button" class="btn btn--compact btn--danger" data-confirm-reset>Reset</button>`,
      mount: function (dlg) {
        const button = dlg.querySelector("[data-confirm-reset]");
        button.addEventListener("click", async () => {
          if (button.disabled) return;
          button.disabled = true;
          try {
            await SRCA.api.post("/api/admin/users/" + user.id + "/mfa-reset");
            dlg.close();
            A.toast("Two-step sign-in was reset for " + user.name + ".", "shield");
            // Reset your own: update the top bar and your account page too.
            if (user.id === A.me().id) await A.updateMe(Object.assign({}, A.me(), { mfaEnrolled: false }));
            refresh();
          } catch (error) {
            const box = dlg.querySelector("[data-error]");
            box.textContent = error.message;
            box.hidden = false;
            button.disabled = false;
          }
        });
      },
    });
  }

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
    restore: ["Restored a version", "refresh"],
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
})();
