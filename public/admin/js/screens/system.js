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
  };
  function roleBadge(role) {
    return html`<span class="badge ${role === "admin" ? "badge--solid" : role === "editor" ? "badge--success" : "badge--outline"}">${icon(role === "viewer" ? "eye" : "shield", { size: 15 })}${A.roles[role].label}</span>`;
  }

  /* ================= Users & roles ================= */
  A.register("users", {
    title: "Users & Roles",
    render: function () {
      var mfaOff = M.users.filter(function (u) { return !u.mfa; }).length;
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">Users &amp; Roles</h1>
          <p class="page-sub">Who can sign in to the admin site, and what they can do.</p>
        </div><div class="page-actions"><button type="button" class="btn btn--compact btn--primary" data-invite>${icon("plus", { size: 18 })}Invite User</button></div></div>

        ${mfaOff ? html`<p class="notice notice--warning" style="margin-bottom:20px">${icon("warning")}<span><b>${ui.plural(mfaOff, "person has", "people have")} two-step sign-in (MFA) switched off.</b> MFA is required for anyone who can see donor or consent records.</span></p>` : ""}

        <section class="card" aria-labelledby="staff-title">
          <div class="card__head"><h2 class="card__title" id="staff-title">Staff</h2><span class="small muted">${ui.plural(M.users.length, "person", "people")}</span></div>
          <div class="table-wrap"><table class="table">
            <caption class="visually-hidden">Admin site users</caption>
            <thead><tr><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Two-step sign-in</th><th scope="col">Last sign-in</th><th scope="col"><span class="visually-hidden">Change role</span></th></tr></thead>
            <tbody>${M.users.map(function (u) {
              return html`<tr>
                <td><span class="who"><span class="avatar" aria-hidden="true">${ui.initials(u.name)}</span><span><b>${u.name}</b>${u.id === M.currentUserId ? html` <span class="small muted">(you)</span>` : ""}<br><span class="small muted">${u.title} · ${u.location}</span></span></span></td>
                <td>${roleBadge(u.role)}</td>
                <td>${u.mfa ? html`<span class="badge badge--success">${icon("checkCircle", { size: 15 })}On</span>`
                  : html`<span class="badge badge--danger">${icon("warning", { size: 15 })}Off</span> <button type="button" class="btn btn--compact btn--ghost" data-remind="${u.name}">Send Reminder</button>`}</td>
                <td class="nowrap">${ui.when(u.lastLogin, M.meta.today)}</td>
                <td>${u.id === M.currentUserId ? html`<span class="small muted">Can't change your own role</span>` : html`
                  <label class="visually-hidden" for="role-${u.id}">Role for ${u.name}</label>
                  <select class="select select--sm" id="role-${u.id}" data-role-for="${u.name}">
                    ${["admin", "editor", "viewer"].map(function (r) { return html`<option value="${r}" ${r === u.role ? ui.raw("selected") : ""}>${A.roles[r].label}</option>`; })}
                  </select>`}</td>
              </tr>`;
            })}</tbody></table></div>
        </section>

        <div class="dash-grid" style="margin-top:20px">
          <section class="card" aria-labelledby="roles-title">
            <div class="card__head"><h2 class="card__title" id="roles-title">What Each Role Can Do</h2></div>
            <dl class="dl dl--stack">${["admin", "editor", "viewer"].map(function (r) { return html`<dt>${roleBadge(r)}</dt><dd>${ROLE_HELP[r]}</dd>`; })}</dl>
          </section>
          <section class="card" aria-labelledby="field-title">
            <div class="card__head"><h2 class="card__title" id="field-title">Field App Accounts</h2></div>
            <ul role="list" class="contacts">${M.fieldStaff.map(function (f) {
              return html`<li><span class="avatar" aria-hidden="true">${ui.initials(f.name)}</span><span><b>${f.name}</b><br><span class="small muted">${f.area} · based in ${M.places[f.base].town}</span></span></li>`;
            })}</ul>
            <p class="small muted" style="margin-top:12px">Field staff can record entries only. They can't see the CRM or the admin site.</p>
          </section>
        </div>`;
    },
    mount: function (page) {
      page.querySelectorAll("[data-role-for]").forEach(function (sel) {
        sel.addEventListener("change", function () { A.toast(sel.dataset.roleFor + " is now " + A.roles[sel.value].label + ". Prototype: not saved; it would appear in the audit log.", "shield"); });
      });
      page.querySelectorAll("[data-remind]").forEach(function (b) {
        b.addEventListener("click", function () { A.fakeBusy(b, "Prototype: an MFA reminder would go to " + b.dataset.remind + ". Nothing was sent."); });
      });
      page.querySelector("[data-invite]").addEventListener("click", openInvite);
    },
  });

  function openInvite() {
    A.openDialog({
      title: "Invite a User",
      body: html`<form class="stack invite-form" data-invite-form novalidate style="gap:16px">
        <div class="field"><label class="field__label" for="inv-name">Full name</label><input class="input" id="inv-name" name="name" type="text" autocomplete="off"></div>
        <div class="field"><label class="field__label" for="inv-email">Email</label><input class="input" id="inv-email" name="email" type="email" autocomplete="off" spellcheck="false" placeholder="name@srca.org.sb"></div>
        <fieldset class="role-pick"><legend class="field__label">Role</legend>
          ${["viewer", "editor", "admin"].map(function (r, i) {
            return html`<label class="role-pick__opt"><input type="radio" name="role" value="${r}" ${i === 0 ? ui.raw("checked") : ""}><span><b>${A.roles[r].label}</b><br><span class="small muted">${ROLE_HELP[r]}</span></span></label>`;
          })}
        </fieldset>
        <p class="notice notice--info">${icon("lock")}<span>They'll be asked to set up two-step sign-in (MFA) the first time they sign in. It can't be skipped.</span></p>
      </form>`,
      foot: html`<button type="button" class="btn btn--compact btn--ghost" data-dlg-close>Cancel</button>
        <button type="button" class="btn btn--compact btn--primary" data-send-invite>${icon("mail", { size: 18 })}Send Invite</button>`,
      mount: function (dlg) {
        dlg.querySelector("#inv-name").focus();
        dlg.querySelector("[data-send-invite]").addEventListener("click", function (e) {
          var btn = e.currentTarget;
          btn.setAttribute("aria-busy", "true");
          setTimeout(function () { dlg.close(); A.toast("Prototype: the invite email would be sent now. Nothing was sent.", "mail"); }, 900);
        });
      },
    });
  }

  /* ================= Audit log ================= */
  var ACTION_ICON = { "Edited": "edit", "Published": "upload", "Approved entry": "checkCircle", "Rejected entry": "xCircle", "Exported CSV": "download", "Withdrew photo": "image", "Changed role": "shield" };

  A.register("audit", {
    title: "Audit Log",
    render: function (ctx) {
      var who = ctx.query.get("who") || "", action = ctx.query.get("action") || "";
      var rows = M.auditLog.filter(function (a) { return (!who || a.by === who) && (!action || a.action === action); });
      var actions = Object.keys(ACTION_ICON);
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">Audit Log</h1>
          <p class="page-sub">Every edit, publish, approval, export and role change. Entries can't be edited or deleted.</p>
        </div><div class="page-actions">${A.gatedButton("export", { label: "Export CSV", icon: "download", cls: "btn--compact btn--outline", attrs: "data-export", tipEnd: true })}</div></div>
        <div class="toolbar">
          <div class="field"><label class="field__label" for="a-who">Who</label>
            <select class="select" id="a-who" data-filter="who"><option value="">Everyone</option>
              ${M.users.map(function (u) { return html`<option value="${u.id}" ${u.id === who ? ui.raw("selected") : ""}>${u.name}</option>`; })}</select></div>
          <div class="field"><label class="field__label" for="a-action">Action</label>
            <select class="select" id="a-action" data-filter="action"><option value="">All actions</option>
              ${actions.map(function (x) { return html`<option ${x === action ? ui.raw("selected") : ""}>${x}</option>`; })}</select></div>
        </div>
        <section class="card">
          <p class="small muted" aria-live="polite">${ui.plural(rows.length, "entry", "entries")}</p>
          ${rows.length ? html`<div class="table-wrap"><table class="table">
            <caption class="visually-hidden">Audit log, newest first</caption>
            <thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Item</th></tr></thead>
            <tbody>${rows.map(function (a) {
              var u = D.user(a.by);
              return html`<tr>
                <td class="nowrap">${ui.date(a.at.slice(0, 10))}<div class="small muted">${ui.time(a.at)}</div></td>
                <td>${u.name}</td>
                <td><span class="badge badge--outline">${icon(ACTION_ICON[a.action] || "dot", { size: 15 })}${a.action}</span></td>
                <td><a href="#/${a.link}">${a.item}</a></td>
              </tr>`;
            })}</tbody></table></div>` : html`<div class="empty">${icon("list", { size: 28 })}<p>No entries match these filters.</p></div>`}
        </section>`;
    },
    mount: function (page) {
      page.querySelectorAll("[data-filter]").forEach(function (sel) {
        sel.addEventListener("change", function () { var c = {}; c[sel.dataset.filter] = sel.value; A.setQuery(c); });
      });
      var exp = page.querySelector("[data-export]");
      if (exp) exp.addEventListener("click", function () { A.fakeBusy(exp, "Prototype: the audit CSV would download here. Nothing was exported."); });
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
