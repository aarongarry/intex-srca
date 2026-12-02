/* Live website inquiries and the staff contact directory. */
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html;
  var A = SRCA.admin;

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
    title: "Website Inquiries",
    render: function (ctx) {
      var q = ctx.query;
      return html`
        <div class="page-head">
          <div>
            <h1 class="page-title">Website Inquiries</h1>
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
    },
  });
})();
