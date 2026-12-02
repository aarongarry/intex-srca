/*
  CRM: everyone who submitted the inquiry form, plus partners and donors.

  Screens in this file
  - #/crm         list with tabs, quick views, filters and search (all kept in the URL,
                  so a filtered view can be bookmarked or shared with a colleague)
  - #/crm/board   the same records grouped by status (a simple pipeline board)
  - #/crm/:id     one record: details, status stepper, notes, AI triage and AI draft reply

  Rules shown here (from the brief)
  - Overdue = no reply after 5 business days → warning badge with icon and words.
  - Export CSV is Admin-only. Viewers can't change anything (controls explain why).
  - AI never acts on its own: suggestions need Accept/Override, replies need "Approve & Send".
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin, D = A.data, M = window.SRCA_MOCK;

  var STATUSES = [
    { key: "new", label: "New" },
    { key: "contacted", label: "Contacted" },
    { key: "in-conversation", label: "In conversation" },
    { key: "partner-donor", label: "Partner / Donor" },
    { key: "closed", label: "Closed" },
  ];
  var TYPES = ["Donor", "Partner", "University", "Volunteer", "General"];
  var TABS = [
    { key: "all", label: "All", test: function (r) { return !r.spam; } },
    { key: "inquiries", label: "Inquiries", test: function (r) { return !r.spam && r.kind === "inquiry"; } },
    { key: "partners", label: "Partners", test: function (r) { return !r.spam && r.kind === "partner"; } },
    { key: "donors", label: "Donors", test: function (r) { return !r.spam && r.kind === "donor"; } },
    { key: "spam", label: "Spam", test: function (r) { return !!r.spam; } },
  ];
  var VIEWS = [
    { key: "mine", label: "My records", test: function (r) { return r.owner === M.currentUserId; } },
    { key: "overdue", label: "Overdue", test: D.isOverdue },
    { key: "new", label: "New", test: function (r) { return r.status === "new"; } },
  ];

  function statusLabel(key) { return STATUSES.filter(function (s) { return s.key === key; })[0].label; }

  // Applies tab, quick view, dropdown filters and search, in that order.
  function filtered(q) {
    var tab = TABS.filter(function (t) { return t.key === (q.get("tab") || "all"); })[0] || TABS[0];
    var view = VIEWS.filter(function (v) { return v.key === q.get("view"); })[0];
    var text = (q.get("q") || "").toLowerCase();
    return M.crm.filter(function (r) {
      if (!tab.test(r)) return false;
      if (view && !view.test(r)) return false;
      if (q.get("type") && r.type !== q.get("type")) return false;
      if (q.get("status") && r.status !== q.get("status")) return false;
      if (q.get("pillar") && r.pillars.indexOf(q.get("pillar")) < 0) return false;
      if (q.get("owner") && (q.get("owner") === "none" ? r.owner : r.owner !== q.get("owner"))) return false;
      if (text && (r.name + " " + r.org + " " + r.email + " " + r.message).toLowerCase().indexOf(text) < 0) return false;
      return true;
    }).sort(function (a, b) { return a.received < b.received ? 1 : -1; }); // newest first
  }

  function ownerCell(r) {
    var o = r.owner ? D.user(r.owner) : null;
    return o ? html`<span class="who"><span class="avatar" aria-hidden="true">${ui.initials(o.name)}</span>${o.name}</span>` : html`<span class="muted">Unassigned</span>`;
  }

  function lastResponseCell(r) {
    if (D.isOverdue(r)) return html`<span class="badge badge--warning">${icon("warning", { size: 15 })}Overdue</span><div class="small muted">No reply · ${D.waitingDays(r)} business days</div>`;
    if (!r.lastResponse) return html`<span class="muted">No reply yet</span>`;
    return ui.shortDate(r.lastResponse);
  }

  // Level only in the table (the longer AI note is on the record), so all nine columns fit at 1280px.
  function aiValueCell(r) {
    return html`<span class="ai-value__level">${icon("sparkle", { size: 15 })}${r.aiValue}</span>`;
  }

  function select(id, name, label, options, value) {
    return html`<div class="field">
      <label class="field__label" for="${id}">${label}</label>
      <select class="select" id="${id}" name="${name}" data-filter>
        <option value="">All</option>
        ${options.map(function (o) { return html`<option value="${o.value}" ${o.value === value ? ui.raw("selected") : ""}>${o.label}</option>`; })}
      </select>
    </div>`;
  }

  function viewSwitch(active) {
    return html`<nav class="segmented segmented--links" aria-label="CRM layout">
      <a href="#/crm" ${active === "table" ? ui.raw('aria-current="page"') : ""}>${icon("list", { size: 16 })}Table</a>
      <a href="#/crm/board" ${active === "board" ? ui.raw('aria-current="page"') : ""}>${icon("grid", { size: 16 })}Board</a>
    </nav>`;
  }

  var inquiryRequests = new WeakMap();

  async function loadWebsiteInquiries(panel, canEdit, before) {
    var results = panel.querySelector("[data-inquiry-results]");
    var older = panel.querySelector("[data-inquiry-older]");
    var status = panel.querySelector("[data-inquiry-load-status]");
    var refresh = panel.querySelector("[data-inquiry-refresh]");
    var filters = panel.querySelector("[data-inquiry-filters]");
    var request = {};
    inquiryRequests.set(panel, request);
    var params = new URLSearchParams();
    if (panel.dataset.search) params.set("q", panel.dataset.search);
    var selectedStatus = filters.querySelector('select[name="status"]').value;
    if (selectedStatus) params.set("status", selectedStatus);
    if (filters.querySelector('input[name="mine"]').checked) params.set("mine", "1");
    if (before) params.set("before", before);
    if (!before) {
      results.innerHTML = "";
      older.hidden = true;
    }
    older.disabled = refresh.disabled = filters.disabled = true;
    status.textContent = "Loading inquiries…";
    try {
      var page = await SRCA.api.get("/api/admin/inquiries?" + params);
      if (inquiryRequests.get(panel) !== request) return;
      var records = page.inquiries.map(function (item) {
        return html`<details class="website-inquiry" data-account-id="${item.accountId}">
          <summary>
            <span class="website-inquiry__identity">
              <span class="avatar" aria-hidden="true">${ui.initials(item.name)}</span>
              <span class="website-inquiry__sender">
                <strong>${item.name.trim()}</strong>
                <span class="small muted" data-inquiry-owner>${item.ownerName || "Unassigned"}</span>
                <span class="small muted website-inquiry__preview">${item.message}</span>
              </span>
            </span>
            <span class="website-inquiry__meta">
              <span class="badge badge--outline">${item.type}</span>
              <span class="small muted" data-crm-inquiry-status>${item.status}</span>
              <span class="small muted website-inquiry__date">${ui.date(item.received)}</span>
            </span>
          </summary>
          <div class="website-inquiry__detail">
            <p class="website-inquiry__message">${item.message}</p>
            <div class="website-inquiry__footer">
              <a href="mailto:${encodeURIComponent(item.email).replace(/%40/g, "@")}">Reply by email</a>
              <span class="small muted">${item.email}</span>
              <span class="small muted">Status: <span data-crm-inquiry-status>${item.status}</span></span>
            </div>
            <div class="live-crm__follow-up" data-crm-follow-up="${item.accountId}">
              <p class="small muted" role="status"></p>
              <div data-crm-follow-up-content></div>
            </div>
          </div>
        </details>`;
      }).join("");
      if (before) results.insertAdjacentHTML("beforeend", records);
      else results.innerHTML = records;
      status.textContent = page.inquiries.length || before ? "" : params.size ? "No inquiries match these filters." : "No inquiries yet.";
      older.dataset.before = page.next || "";
      older.hidden = !page.next;
      results.querySelectorAll(".website-inquiry:not([data-follow-up-bound])").forEach(function (record) {
        record.setAttribute("data-follow-up-bound", "");
        SRCA.crmLive.mountFollowUp(record, canEdit, function (newStatus, ownerId, ownerName) {
          if ((params.has("status") && params.get("status") !== newStatus) ||
              (params.has("mine") && String(A.me()?.id) !== String(ownerId))) {
            loadWebsiteInquiries(panel, canEdit);
            return;
          }
          results.querySelectorAll(".website-inquiry").forEach(function (related) {
            if (related.dataset.accountId === record.dataset.accountId) {
              related.querySelector("[data-inquiry-owner]").textContent = ownerName || "Unassigned";
              related.querySelectorAll("[data-crm-inquiry-status]").forEach(node => { node.textContent = newStatus; });
            }
          });
        });
      });
    } catch {
      if (inquiryRequests.get(panel) === request) status.textContent = "Could not load inquiries. Select Refresh to try again.";
    } finally {
      if (inquiryRequests.get(panel) === request) older.disabled = refresh.disabled = filters.disabled = false;
    }
  }

  /* ================= List ================= */
  A.register("crm", {
    title: "CRM",
    render: function (ctx) {
      var q = ctx.query;
      var rows = filtered(q);
      var activeTab = q.get("tab") || "all";
      var anyFilter = ["view", "type", "status", "pillar", "owner", "q"].some(function (k) { return q.get(k); });

      return html`
        <div class="page-head">
          <div>
            <h1 class="page-title">CRM</h1>
            <p class="page-sub">Partners, donors and everyone who used the inquiry form.</p>
          </div>

        </div>

        <section class="card crm-card website-inbox" data-website-inquiries aria-labelledby="website-inquiries-title">
          <div class="website-inbox__header">
            <h2 id="website-inquiries-title">Website Inquiries</h2>
            <button type="button" class="btn btn--compact btn--outline" data-inquiry-refresh>Refresh</button>
          </div>
          <form class="website-inbox__search" role="search" aria-label="Website inquiries" data-inquiry-search>
            <label class="field">
              <span class="field__label">Search website inquiries</span>
              <input class="input" name="q" type="search" maxlength="255" value="${(q.get("inquiry") || "").slice(0, 255)}" placeholder="Name, email, or organization">
            </label>
            <button class="btn btn--compact btn--primary" type="submit">Search</button>
          </form>
          <fieldset class="website-inbox__filters" aria-label="Website inquiry filters" data-inquiry-filters>
            <label class="field">
              <span class="field__label">Status</span>
              <select class="select" name="status">
                <option value="">All statuses</option>
                ${["New", "Contacted", "In conversation", "Partner/Donor", "Closed"].map(status => html`<option value="${status}" ${q.get("inboxStatus") === status ? ui.raw("selected") : ""}>${status}</option>`)}
              </select>
            </label>
            <label class="website-inbox__mine"><input type="checkbox" name="mine" value="1"> My inquiries</label>
          </fieldset>
          <p class="small muted website-inbox__status" role="status" data-inquiry-load-status></p>
          <div class="website-inbox__list" data-inquiry-results></div>
          <button type="button" class="btn btn--compact btn--outline" data-inquiry-older hidden>Load Older Inquiries</button>
        </section>

        <details class="card crm-card live-crm" data-crm-directory>
          <summary><strong>Contacts and Organizations</strong></summary>
          <p class="small muted" role="status">Loading directory…</p>
          <div data-crm-directory-content></div>
        </details>

        <details class="card crm-card live-crm" ${anyFilter || activeTab !== "all" ? ui.raw("open") : ""}>
          <summary><strong>Sample CRM records</strong></summary>
          <p class="small muted">Demo records with sample triage and reply drafts. Use Website Inquiries above for real follow-up.</p>
          <div class="page-actions">
            ${viewSwitch("table")}
            ${A.gatedButton("export", { label: "Preview CSV export", icon: "download", cls: "btn--compact btn--outline", attrs: "data-export", tipEnd: true })}
          </div>

        <nav class="tabs" aria-label="Record types">
          ${TABS.map(function (t) {
            var n = M.crm.filter(t.test).length;
            return html`<a href="${A.hrefWith({ tab: t.key === "all" ? null : t.key })}" ${t.key === activeTab ? ui.raw('aria-current="page"') : ""}>
              ${t.key === "spam" ? icon("spam", { size: 16 }) : ""}${t.label} <span class="count">${n}</span></a>`;
          })}
        </nav>

        <div class="toolbar">
          <form class="field toolbar__search" data-crm-search role="search">
            <label class="field__label" for="crm-q">Search</label>
            <input class="input" id="crm-q" type="search" name="q" value="${q.get("q") || ""}" placeholder="Name, organization, email…" autocomplete="off">
          </form>
          ${select("f-type", "type", "Type", TYPES.map(function (t) { return { value: t, label: t }; }), q.get("type"))}
          ${select("f-status", "status", "Status", STATUSES.map(function (s) { return { value: s.key, label: s.label }; }), q.get("status"))}
          ${select("f-pillar", "pillar", "Pillar", M.pillars.map(function (p) { return { value: p.key, label: p.label }; }), q.get("pillar"))}
          ${select("f-owner", "owner", "Owner", M.users.filter(function (u) { return u.role !== "viewer"; }).map(function (u) { return { value: u.id, label: u.name }; }).concat([{ value: "none", label: "Unassigned" }]), q.get("owner"))}
        </div>

        <div class="chips" role="group" aria-label="Quick views">
          <span class="chips__label">Quick views:</span>
          ${VIEWS.map(function (v) {
            var on = q.get("view") === v.key;
            return html`<button type="button" class="chip" id="chip-${v.key}" aria-pressed="${on}" data-view="${v.key}">
              ${v.key === "overdue" ? icon("warning", { size: 15 }) : v.key === "mine" ? icon("user", { size: 15 }) : icon("dot", { size: 15 })}${v.label}</button>`;
          })}
          ${anyFilter ? html`<a class="card__link small" href="${A.hrefWith({ view: null, type: null, status: null, pillar: null, owner: null, q: null })}">Clear filters</a>` : ""}
        </div>

        ${activeTab === "spam" ? html`<div class="notice" style="margin-top:16px">${icon("spam")}<span>Flagged as spam by the AI filter. These never get an automatic reply, and you can mark one as "Not spam" from its record.</span></div>` : ""}

        <section class="card crm-card" aria-labelledby="crm-results">
          <p class="small muted" id="crm-results" aria-live="polite">${ui.plural(rows.length, "record")}</p>
          ${rows.length ? html`
          <div class="table-wrap">
            <table class="table table--crm">
              <caption class="visually-hidden">CRM records, newest first</caption>
              <thead><tr>
                <th scope="col">Name</th><th scope="col">Organization</th><th scope="col">Type</th><th scope="col">Pillars</th>
                <th scope="col">Status</th><th scope="col">Owner</th><th scope="col">Received</th><th scope="col">Last response</th><th scope="col">AI value<span class="visually-hidden"> (suggested)</span></th>
              </tr></thead>
              <tbody>
                ${rows.map(function (r) {
                  return html`<tr class="${D.isOverdue(r) ? "is-overdue" : ""}">
                    <td><a href="#/crm/${r.id}">${r.name}</a></td>
                    <td>${r.org || html`<span class="muted">Individual</span>`}</td>
                    <td>${r.type}</td>
                    <td><span class="pillar-list">${r.pillars.length ? r.pillars.map(A.badges.pillar) : html`<span class="muted">—</span>`}</span></td>
                    <td>${A.badges.crmStatus(r)}</td>
                    <td>${r.owner ? D.user(r.owner).name : html`<span class="muted">Unassigned</span>`}</td>
                    <td class="nowrap">${ui.shortDate(r.received)}</td>
                    <td>${lastResponseCell(r)}</td>
                    <td>${aiValueCell(r)}</td>
                  </tr>`;
                })}
              </tbody>
            </table>
          </div>` : html`
          <div class="empty">${icon("search", { size: 28 })}<p><b>No records match these filters.</b></p>
            <p><a class="card__link" href="${A.hrefWith({ view: null, type: null, status: null, pillar: null, owner: null, q: null })}">Clear Filters</a></p></div>`}
        </section>
        </details>`;
    },
    mount: function (view, ctx) {
      var panel = view.querySelector("[data-website-inquiries]");
      var canEdit = ctx.can("edit");
      var refresh = panel.querySelector("[data-inquiry-refresh]");
      var older = panel.querySelector("[data-inquiry-older]");
      var inquirySearch = panel.querySelector("[data-inquiry-search]");
      var inquiryTerm = inquirySearch.elements.namedItem("q");
      panel.dataset.search = inquiryTerm.value.trim();
      var inquiryTimer;
      function searchInquiries() {
        clearTimeout(inquiryTimer);
        if (!panel.isConnected) return;
        panel.dataset.search = inquiryTerm.value.trim();
        loadWebsiteInquiries(panel, canEdit);
      }
      inquirySearch.addEventListener("submit", function (event) {
        event.preventDefault();
        searchInquiries();
      });
      inquiryTerm.addEventListener("input", function () {
        clearTimeout(inquiryTimer);
        if (inquiryTerm.value.trim()) inquiryTimer = setTimeout(searchInquiries, 350);
        else searchInquiries();
      });
      var filters = panel.querySelector("[data-inquiry-filters]");
      filters.addEventListener("change", function () { loadWebsiteInquiries(panel, canEdit); });
      refresh.addEventListener("click", function () { loadWebsiteInquiries(panel, canEdit); });
      older.addEventListener("click", function () { loadWebsiteInquiries(panel, canEdit, older.dataset.before); });
      loadWebsiteInquiries(panel, canEdit);

      var directory = view.querySelector("[data-crm-directory]");
      directory.addEventListener("toggle", function loadDirectory() {
        if (!directory.open) return;
        directory.removeEventListener("toggle", loadDirectory);
        SRCA.crmLive.mountDirectory(directory, canEdit, ctx.role === "admin", function () {
          loadWebsiteInquiries(panel, canEdit);
        });
      });

      view.querySelectorAll("[data-filter]").forEach(function (sel) {
        sel.addEventListener("change", function () { var c = {}; c[sel.name] = sel.value; A.setQuery(c); });
      });
      view.querySelectorAll("[data-view]").forEach(function (chip) {
        chip.addEventListener("click", function () {
          A.setQuery({ view: chip.getAttribute("aria-pressed") === "true" ? null : chip.dataset.view });
        });
      });
      // Search runs as you type (short pause), and on Enter.
      var form = view.querySelector("[data-crm-search]"), timer;
      var search = form.elements.namedItem("q");
      form.addEventListener("submit", function (e) { e.preventDefault(); A.setQuery({ q: search.value.trim() }); });
      search.addEventListener("input", function () {
        clearTimeout(timer);
        timer = setTimeout(function () { A.setQuery({ q: search.value.trim() }); }, 350);
      });
      var exp = view.querySelector("[data-export]");
      if (exp) exp.addEventListener("click", function () { A.fakeBusy(exp, "Prototype: the CSV of these records would download here. Nothing was exported."); });
    },
  });

  /* ================= Board ================= */
  A.register("crm-board", {
    title: "CRM board",
    render: function () {
      var rows = M.crm.filter(function (r) { return !r.spam; });
      return html`
        <div class="page-head">
          <div>${A.backLink("#/crm", "CRM")}<h1 class="page-title">CRM Board</h1>
            <p class="page-sub">Demo board showing sample records grouped by status.</p></div>
          <div class="page-actions">${viewSwitch("board")}</div>
        </div>
        <div class="board">
          ${STATUSES.map(function (s) {
            var col = rows.filter(function (r) { return r.status === s.key; });
            return html`<section class="board__col" aria-labelledby="col-${s.key}">
              <h2 class="board__title" id="col-${s.key}">${s.label} <span class="count">${col.length}</span></h2>
              <ul role="list" class="board__list">
                ${col.map(function (r) {
                  return html`<li><a class="board__card" href="#/crm/${r.id}">
                    <span class="board__name">${r.name}</span>
                    <span class="small muted">${r.org || "Individual"} · ${r.type}</span>
                    <span class="board__foot">${ownerCell(r)}${D.isOverdue(r) ? html`<span class="badge badge--warning">${icon("warning", { size: 15 })}${D.waitingDays(r)} days</span>` : ""}</span>
                  </a></li>`;
                })}
              </ul>
            </section>`;
          })}
        </div>`;
    },
  });

  /* ================= Record detail ================= */

  // Local, demo-only state per record (status, owner, triage decisions, notes, AI panel).
  // Lets the prototype respond to clicks without pretending anything was saved.
  var local = {};
  function stateFor(r) {
    if (!local[r.id]) local[r.id] = { status: r.status, owner: r.owner, triage: {}, notes: r.notes.slice(), draftIndex: 0, aiDown: false };
    return local[r.id];
  }

  function firstName(r) { return r.name.split(" ")[0]; }

  // Simple sample draft for records without a prepared one.
  function genericDraft(r, alt) {
    var owner = D.user(r.owner || r.ai.owner || "U-01");
    var opener = alt ? "Thanks so much for writing to us" : "Thank you for getting in touch with SR&C";
    return "Hi " + firstName(r) + ",\n\n" + opener + ". " +
      (r.type === "Donor" ? "We'd be glad to help you set up your gift and tell you exactly where it goes." :
       r.type === "Partner" ? "We'd love to talk about working together." :
       r.type === "University" ? "Our university project board lists the problems we need help with right now." :
       "We've passed your message to the right person.") +
      "\n\nCould we find a time to talk this week or next?\n\nWarm regards,\n" + owner.name + "\n" + owner.title + ", SR&C";
  }
  function drafts(r) { return M.aiDrafts[r.id] || [genericDraft(r, false), genericDraft(r, true)]; }

  function stepper(r, st, ctx) {
    var idx = STATUSES.map(function (s) { return s.key; }).indexOf(st.status);
    var editable = ctx.can("edit");
    return html`<ol class="stepper" aria-label="Status">
      ${STATUSES.map(function (s, i) {
        var state = i < idx ? "done" : i === idx ? "current" : "todo";
        var label = s.key === "partner-donor" ? (r.kind === "donor" ? "Donor" : r.kind === "partner" ? "Partner" : "Partner / Donor") : s.label;
        var inner = html`<span class="stepper__dot" aria-hidden="true">${state === "done" ? icon("check", { size: 14 }) : i + 1}</span><span class="stepper__label">${label}</span>${state === "current" ? html`<span class="visually-hidden"> (current status)</span>` : ""}`;
        return html`<li class="stepper__step is-${state}" ${state === "current" ? ui.raw('aria-current="step"') : ""}>
          ${editable ? html`<button type="button" class="stepper__btn" data-status="${s.key}">${inner}</button>` : html`<span class="stepper__btn">${inner}</span>`}
        </li>`;
      })}
    </ol>`;
  }

  function triagePanel(r, st, ctx) {
    var rows = [
      { key: "type", label: "Inquiry type", value: r.ai.type, options: TYPES },
      { key: "pillar", label: "Pillar", value: r.ai.pillar ? D.pillar(r.ai.pillar) : "None", options: M.pillars.map(function (p) { return p.label; }).concat(["None"]) },
      { key: "value", label: "Likely value", value: r.ai.value + " · " + r.ai.valueNote, options: ["High", "Medium", "Low"] },
      { key: "spam", label: "Spam flag", value: r.ai.spam ? "Spam" : "Not spam", options: ["Spam", "Not spam"] },
      { key: "owner", label: "Suggested owner", value: r.ai.owner ? D.user(r.ai.owner).name : "No suggestion", options: M.users.filter(function (u) { return u.role !== "viewer"; }).map(function (u) { return u.name; }) },
    ];
    return html`<section class="card ai-card" aria-labelledby="triage-title">
      <div class="card__head">
        <h2 class="card__title" id="triage-title">Sample AI triage</h2>
        <span class="ai-label">${icon("sparkle", { size: 16 })}Suggestions, not decisions</span>
      </div>
      <ul class="triage" role="list">
        ${rows.map(function (row) {
          var d = st.triage[row.key];
          return html`<li class="triage__row">
            <span class="triage__label">${row.label}</span>
            <span class="triage__value">${d && d.overridden ? html`<s class="muted">${row.value}</s> → <b>${d.value}</b>` : row.value}</span>
            <span class="triage__actions">
              ${d ? html`<span class="badge ${d.overridden ? "badge--warning" : "badge--success"}">${icon(d.overridden ? "edit" : "check", { size: 15 })}${d.overridden ? "Overridden" : "Accepted"}</span>
                ${ctx.can("edit") ? html`<button type="button" class="btn btn--ghost btn--compact" data-triage-undo="${row.key}">Undo</button>` : ""}` :
              d === undefined && st.overrideOpen === row.key ? html`
                <label class="visually-hidden" for="ov-${row.key}">New ${row.label}</label>
                <select class="select select--sm" id="ov-${row.key}">${row.options.map(function (o) { return html`<option>${o}</option>`; })}</select>
                <button type="button" class="btn btn--forest btn--compact" data-triage-save="${row.key}">Save</button>
                <button type="button" class="btn btn--ghost btn--compact" data-triage-cancel>Cancel</button>` : html`
                ${A.gatedButton("edit", { label: "Accept", cls: "btn--compact btn--outline", attrs: 'data-triage-accept="' + row.key + '"' })}
                ${A.gatedButton("edit", { label: "Override", cls: "btn--compact btn--ghost", attrs: 'data-triage-override="' + row.key + '"', tipEnd: true })}`}
            </span>
          </li>`;
        })}
      </ul>
      <p class="small muted">Overrides are logged to measure accuracy.</p>
    </section>`;
  }

  function draftPanel(r, st, ctx) {
    var head = html`<div class="card__head">
        <h2 class="card__title" id="draft-title">Sample reply draft</h2>
        <label class="switch small"><input type="checkbox" id="ai-down" data-ai-down ${st.aiDown ? ui.raw("checked") : ""}><span class="switch__track"></span>Show "AI unavailable" (demo)</label>
      </div>`;
    if (st.aiDown) {
      return html`<section class="card ai-card" aria-labelledby="draft-title">${head}
        <div class="notice notice--warning">${icon("warning")}<span><b>AI unavailable.</b> Write your reply manually. Everything else in the CRM still works.</span></div>
        <div class="field" style="margin-top:14px">
          <label class="field__label" for="reply-text">Reply to ${firstName(r)}</label>
          <textarea class="textarea" id="reply-text" rows="8" placeholder="Hi ${firstName(r)},"></textarea>
        </div>
        <div class="btn-row" style="margin-top:14px">${A.gatedButton("edit", { label: "Simulate sending", icon: "mail", cls: "btn--compact btn--primary", attrs: "data-send" })}</div>
      </section>`;
    }
    return html`<section class="card ai-card" aria-labelledby="draft-title">${head}
      <p class="ai-label">${icon("sparkle", { size: 16 })}Written by AI from the inquiry. Check it before you approve.</p>
      <div class="field" style="margin-top:12px">
        <label class="field__label" for="reply-text">Reply to ${firstName(r)} (editable)</label>
        <textarea class="textarea" id="reply-text" rows="12" ${ctx.can("edit") ? "" : ui.raw("readonly")}>${drafts(r)[st.draftIndex % 2]}</textarea>
      </div>
      <p class="notice notice--info" style="margin-top:14px">${icon("lock")}<span>Nothing is sent until a staff member approves it.</span></p>
      <div class="btn-row" style="margin-top:14px">
        ${A.gatedButton("edit", { label: "Regenerate", icon: "refresh", cls: "btn--compact btn--outline", attrs: "data-regenerate" })}
        ${A.gatedButton("edit", { label: "Simulate sending", icon: "check", cls: "btn--compact btn--primary", attrs: "data-send" })}
      </div>
    </section>`;
  }

  function notesPanel(r, st, ctx) {
    return html`<section class="card" aria-labelledby="notes-title">
      <div class="card__head"><h2 class="card__title" id="notes-title">Notes</h2><span class="small muted">${ui.plural(st.notes.length, "note")}</span></div>
      ${st.notes.length ? html`<ol class="timeline" role="list">
        ${st.notes.slice().reverse().map(function (n) {
          var who = D.user(n.by);
          return html`<li class="timeline__item"><span class="avatar" aria-hidden="true">${ui.initials(who.name)}</span>
            <div><p class="timeline__meta"><b>${who.name}</b> · <span class="muted">${ui.when(n.at, M.meta.today)}</span></p><p>${n.text}</p></div></li>`;
        })}
      </ol>` : html`<p class="muted">No notes yet. Add the first one below.</p>`}
      <div class="note-form">
        <label class="field__label" for="note-text">Add a note</label>
        <textarea class="textarea" id="note-text" rows="3" placeholder="What happened, and what's next…" ${ctx.can("edit") ? "" : ui.raw("readonly")}></textarea>
        <div>${A.gatedButton("edit", { label: "Add Note", icon: "plus", cls: "btn--compact btn--forest", attrs: "data-add-note" })}</div>
      </div>
    </section>`;
  }

  A.register("crm-detail", {
    title: function (ctx) { var r = D.crm(ctx.params.id); return r ? r.name : "Record not found"; },
    render: function (ctx) {
      var r = D.crm(ctx.params.id);
      if (!r) return html`${A.backLink("#/crm", "CRM")}<h1 class="page-title">Record Not Found</h1><p class="page-sub">There's no CRM record ${ctx.params.id}.</p>`;
      var st = stateFor(r);
      var owners = M.users.filter(function (u) { return u.role !== "viewer"; });
      var a = r.answers;

      return html`
        <div class="page-head">
          <div>
            ${A.backLink("#/crm", "CRM")}
            <h1 class="page-title">${r.name}</h1>
            <p class="page-sub">${[r.role, r.org].filter(Boolean).join(", ") || "Individual"} · ${r.id}</p>
          </div>
          <div class="page-actions badges-row">
            <span class="badge badge--outline">${r.type}</span>
            ${r.spam ? html`<span class="badge badge--danger">${icon("spam", { size: 15 })}Spam</span>` : ""}
            ${D.isOverdue(r) ? html`<span class="badge badge--warning">${icon("warning", { size: 15 })}Overdue · ${D.waitingDays(r)} business days</span>` : ""}
          </div>
        </div>

        <section class="card status-card" aria-label="Status and owner">
          ${stepper(r, st, ctx)}
          <div class="owner-field">
            ${ctx.can("edit") ? html`<label class="field__label" for="owner-select">Owner</label>
              <select class="select" id="owner-select" data-owner>
                <option value="">Unassigned</option>
                ${owners.map(function (u) { return html`<option value="${u.id}" ${u.id === st.owner ? ui.raw("selected") : ""}>${u.name}</option>`; })}
              </select>` : html`<span class="field__label">Owner</span><p class="readonly-line">${icon("lock", { size: 15 })}${st.owner ? D.user(st.owner).name : "Unassigned"}</p>`}
          </div>
        </section>

        ${r.matches.length ? html`<section class="notice notice--info repeat" aria-labelledby="repeat-title">
          ${icon("users")}
          <div><p id="repeat-title"><b>${r.matches.length + 1} inquiries matched by email</b> (${r.email}). This person has written before:</p>
            <ul role="list" class="repeat__list">
              ${r.matches.map(function (m) { return html`<li>${ui.date(m.date)} · ${m.type}: ${m.summary} <span class="muted">(${m.id})</span></li>`; })}
              <li>${ui.date(r.received)} · ${r.type}: this inquiry <span class="muted">(${r.id})</span></li>
            </ul></div>
        </section>` : ""}

        <div class="split">
          <div class="stack">
            <section class="card" aria-labelledby="msg-title">
              <div class="card__head"><h2 class="card__title" id="msg-title">Inquiry</h2><span class="small muted">Received ${ui.date(r.received)} from ${r.source}</span></div>
              <blockquote class="message">${r.message}</blockquote>
              <h3 class="sub-title">Form Answers</h3>
              <dl class="dl">
                <dt>Pillars</dt><dd>${r.pillars.length ? r.pillars.map(D.pillar).join(", ") : "None chosen"}</dd>
                <dt>Type of support</dt><dd>${a.supportType || "—"}</dd>
                ${a.givingRange ? html`<dt>Giving range</dt><dd>${a.givingRange}</dd>` : ""}
                ${a.university ? html`<dt>University</dt><dd>${a.university}</dd>` : ""}
                ${a.program ? html`<dt>Program</dt><dd>${a.program}</dd>` : ""}
              </dl>
            </section>
            ${triagePanel(r, st, ctx)}
            <div data-draft-slot>${draftPanel(r, st, ctx)}</div>
            ${notesPanel(r, st, ctx)}
          </div>

          <div class="stack">
            <section class="card" aria-labelledby="contact-title">
              <div class="card__head"><h2 class="card__title" id="contact-title">Contact</h2></div>
              <dl class="dl dl--stack">
                <dt>Email</dt><dd><a href="mailto:${r.email}">${r.email}</a></dd>
                <dt>Phone</dt><dd>${r.phone || html`<span class="muted">Not given</span>`}</dd>
                <dt>Location</dt><dd>${[r.state, r.country].filter(Boolean).join(", ")}</dd>
                <dt>Inquiry type</dt><dd>${r.type}</dd>
                <dt>Newsletter</dt><dd>${r.newsletter ? html`<span class="yes">${icon("checkCircle", { size: 16 })}Opted in</span>` : html`<span class="no">${icon("xCircle", { size: 16 })}Not opted in</span>`}</dd>
                <dt>Consent to contact</dt><dd>${r.consent.given ? html`<span class="yes">${icon("checkCircle", { size: 16 })}Given ${ui.date(r.consent.date)}</span>` : html`<span class="no">${icon("xCircle", { size: 16 })}Not given: don't contact</span>`}</dd>
                <dt>Source page</dt><dd>${r.source}</dd>
              </dl>
            </section>
            <section class="card" aria-labelledby="contacts-title">
              <div class="card__head"><h2 class="card__title" id="contacts-title">Other Contacts</h2></div>
              ${r.contacts.length ? html`<ul role="list" class="contacts">${r.contacts.map(function (c) {
                return html`<li><span class="avatar" aria-hidden="true">${ui.initials(c.name)}</span><span><b>${c.name}</b><br><span class="small muted">${c.role}</span><br><a class="small" href="mailto:${c.email}">${c.email}</a></span></li>`;
              })}</ul>` : html`<p class="muted small">No other contacts at this organization yet.</p>`}
              <div style="margin-top:12px">${A.gatedButton("edit", { label: "Add Contact", icon: "plus", cls: "btn--compact btn--ghost" })}</div>
            </section>
          </div>
        </div>`;
    },

    mount: function (page, ctx) {
      var r = D.crm(ctx.params.id);
      if (!r) return;
      var st = stateFor(r);
      // Demo changes live in `local`; refresh() re-draws the screen, keeping scroll and focus by id.
      function refreshThenFocus(selector) {
        A.refresh();
        var el = selector && document.querySelector(selector);
        if (el) el.focus();
      }

      page.addEventListener("click", function (e) {
        var t = e.target.closest("button");
        if (!t || t.getAttribute("aria-disabled") === "true") return;
        if (t.dataset.status) {
          st.status = t.dataset.status;
          refreshThenFocus('[aria-current="step"] .stepper__btn');
          A.toast("Status set to " + statusLabel(st.status) + ". Prototype: not saved.");
        } else if (t.dataset.triageAccept) {
          st.triage[t.dataset.triageAccept] = { overridden: false };
          refreshThenFocus('[data-triage-undo="' + t.dataset.triageAccept + '"]');
        } else if (t.dataset.triageOverride) {
          st.overrideOpen = t.dataset.triageOverride;
          refreshThenFocus("#ov-" + st.overrideOpen);
        } else if (t.dataset.triageSave) {
          var k = t.dataset.triageSave;
          st.triage[k] = { overridden: true, value: document.querySelector("#ov-" + k).value };
          st.overrideOpen = null;
          refreshThenFocus('[data-triage-undo="' + k + '"]');
          A.toast("Override recorded. It will count toward the AI accuracy figures.", "edit");
        } else if (t.hasAttribute("data-triage-cancel")) {
          var open = st.overrideOpen; st.overrideOpen = null;
          refreshThenFocus('[data-triage-override="' + open + '"]');
        } else if (t.dataset.triageUndo) {
          var u = t.dataset.triageUndo; delete st.triage[u];
          refreshThenFocus('[data-triage-accept="' + u + '"]');
        } else if (t.hasAttribute("data-regenerate")) {
          t.setAttribute("aria-busy", "true");
          setTimeout(function () {
            st.draftIndex++;
            page.querySelector("#reply-text").value = drafts(r)[st.draftIndex % 2];
            t.removeAttribute("aria-busy");
            A.toast("New draft ready. Check it before approving.", "sparkle");
          }, 1100);
        } else if (t.hasAttribute("data-send")) {
          A.fakeBusy(t, "Prototype: the reply would be sent now. Nothing was sent.");
        } else if (t.hasAttribute("data-add-note")) {
          var text = page.querySelector("#note-text").value.trim();
          if (!text) { page.querySelector("#note-text").focus(); return; }
          st.notes.push({ by: M.currentUserId, at: M.meta.now, text: text });
          refreshThenFocus("#note-text");
          A.toast("Note added (this demo session only).", "plus");
        }
      });

      var ai = page.querySelector("[data-ai-down]");
      if (ai) ai.addEventListener("change", function () { st.aiDown = ai.checked; A.refresh(); });

      var owner = page.querySelector("[data-owner]");
      if (owner) owner.addEventListener("change", function () {
        st.owner = owner.value || null;
        A.toast("Owner set to " + (st.owner ? D.user(st.owner).name : "Unassigned") + ". Prototype: not saved.", "user");
      });
    },
  });
})();
