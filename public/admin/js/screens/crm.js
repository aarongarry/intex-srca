/* The inbox is the default workspace. The directory holds longer-term relationships. */
(function () {
  "use strict";
  const { html, date, raw } = SRCA.ui;
  const A = SRCA.admin;
  const api = SRCA.api;
  const views = [["needs-reply", "Needs reply"], ["overdue", "Overdue"], ["all", "All"], ["spam", "Spam review"]];
  const types = ["Donor", "Funder", "University", "Business", "Volunteer/mentor", "Other"];
  // Same list and order as the server's (routes/admin-crm.js), which rejects anything else.
  const statuses = ["New", "Contacted", "In conversation", "Partner/Donor", "Closed"];

  function options(items, selected) {
    return items.map(([id, label]) => html`<option value="${id}" ${String(id) === selected ? raw("selected") : ""}>${label}</option>`);
  }

  function inboxView(query) {
    return views.some(([id]) => id === query.get("view")) ? query.get("view") : (query.has("inquiry") || query.has("inboxStatus")) ? "all" : "needs-reply";
  }

  function inquiryRow(item, canDraft, canDelete, canEdit) {
    const canToggleContacted = canEdit && !item.confirmedSpam && ["New", "Contacted"].includes(item.status);
    return html`<details class="website-inquiry">
      <summary>
        <span class="website-inquiry__sender"><strong>${item.name.trim()}</strong>${item.organization ? html`<small>${item.organization}</small>` : ""}</span>
        <span class="small ${item.overdue ? "inbox-overdue" : ""}">${item.confirmedSpam ? "Spam" : item.suspectedSpam ? "Suspected spam" : item.overdue ? "Overdue" : item.status}</span>
        <span class="small muted">${item.ownerName || "Unassigned"}</span>
        <span class="small muted">${date(item.received)}</span>
      </summary>
      <div class="website-inquiry__detail">
        <section class="website-inquiry__message-card" aria-label="Inquiry message">
          <p class="website-inquiry__message">${item.message}</p>
          <p class="website-inquiry__message-meta small muted">${item.type} · ${item.email}</p>
        </section>
        <div data-crm-triage-summary></div>
        ${!item.confirmedSpam ? html`<div class="inquiry-reply-actions">
          <a class="btn btn--compact btn--outline" href="mailto:${encodeURIComponent(item.email).replace(/%40/g, "@")}">Reply by email</a>
          ${canToggleContacted ? html`<button type="button" class="btn btn--compact ${item.status === "New" ? "btn--primary" : "btn--outline"}" data-toggle-contacted>${item.status === "New" ? "Mark contacted" : "Move back to Needs reply"}</button>` : ""}
          ${canDraft ? html`<button type="button" class="btn btn--compact btn--outline" data-generate-draft aria-controls="reply-draft-${item.id}" aria-expanded="false">Draft email with AI</button>` : ""}
        </div>` : ""}
        ${canToggleContacted ? html`<p class="small muted" role="status" data-contacted-status></p>` : ""}
        ${canDraft && !item.confirmedSpam ? html`
          <label class="inquiry-draft-option small"><input type="checkbox" data-include-inquiry-message> Include inquiry message in request to Gemini</label>
          <p class="small muted" role="status" data-draft-status></p>
          <div class="inquiry-draft" id="reply-draft-${item.id}" data-draft-fields hidden>
            <label class="field"><span class="field__label">Subject</span><input class="input" data-draft-subject maxlength="200"></label>
            <label class="field"><span class="field__label">Message</span><textarea class="input" data-draft-body rows="6" maxlength="3000"></textarea></label>
            <div class="inquiry-reply-actions"><a class="btn btn--compact btn--primary" target="_blank" rel="noopener" data-open-draft>Open in email</a></div>
          </div>` : ""}
        ${canDelete ? html`
          <div class="inquiry-reply-actions">
            <button type="button" class="btn btn--compact btn--outline" data-delete-inquiry>Delete inquiry</button>
          </div>
          <p class="small muted" role="status" data-delete-inquiry-status></p>` : ""}
        <div class="live-crm__follow-up" data-crm-follow-up="${item.id}">
          <p class="small muted" role="status"></p>
          <div data-crm-follow-up-content></div>
        </div>
      </div>
    </details>`;
  }

  function mountDraft(row, item) {
    const generate = row.querySelector("[data-generate-draft]");
    if (!generate) return;
    const includeMessage = row.querySelector("[data-include-inquiry-message]");
    const status = row.querySelector("[data-draft-status]");
    const fields = row.querySelector("[data-draft-fields]");
    const subject = row.querySelector("[data-draft-subject]");
    const body = row.querySelector("[data-draft-body]");
    const open = row.querySelector("[data-open-draft]");

    function updateEmailLink() {
      const recipient = encodeURIComponent(item.email).replace(/%40/g, "@");
      const message = body.value.replace(/\r?\n/g, "\r\n");
      open.href = `mailto:${recipient}?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(message)}`;
    }

    fields.addEventListener("input", updateEmailLink);
    let hasDraft = false;
    generate.addEventListener("click", async () => {
      if (hasDraft) {
        fields.hidden = !fields.hidden;
        generate.setAttribute("aria-expanded", String(!fields.hidden));
        if (!fields.hidden) subject.focus();
        return;
      }
      generate.disabled = true;
      includeMessage.disabled = true;
      status.textContent = "Drafting a reply…";
      try {
        const request = { type: item.type };
        if (includeMessage.checked) request.message = item.message;
        const draft = await api.post("/api/admin/inquiries/draft-reply", request);
        hasDraft = true;
        subject.value = draft.subject;
        const firstName = item.name.trim().split(/\s+/)[0];
        body.value = firstName ? `Hi ${firstName},\n\n${draft.body}` : draft.body;
        updateEmailLink();
        fields.hidden = false;
        generate.setAttribute("aria-expanded", "true");
        generate.textContent = "Edit draft";
        status.textContent = "";
        subject.focus();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        generate.disabled = false;
        includeMessage.disabled = hasDraft;
      }
    });
  }

  A.register("crm", {
    title: "CRM",
    render({ query, role }) {
      const directory = query.get("tab") === "directory";
      const view = inboxView(query);
      const item = query.get("item");
      const statusFilter = query.get("inboxStatus") || "";
      // Status sits in the main filter row on every tab so staff can find it. Needs reply and
      // Overdue only ever hold New inquiries, so there it shows "New"; picking anything else
      // moves to the All tab with that status (see the change handler in mount).
      return html`
        <div class="page-head"><h1 class="page-title">CRM</h1></div>
        <nav class="crm-tabs" aria-label="CRM">
          <a href="#/crm" aria-current="${directory ? "false" : "page"}">Inquiries</a>
          <a href="#/crm?tab=directory" aria-current="${directory ? "page" : "false"}">Contacts & Organizations</a>
        </nav>
        ${directory ? html`<section class="card crm-card live-crm" data-crm-directory aria-label="Contacts and organizations">
          <p class="small muted" role="status">Loading directory…</p>
          <div data-crm-directory-content></div>
        </section>` : html`
        <section class="card crm-card website-inbox" aria-label="Website inquiries">
          ${item ? html`<a href="#/crm">Back to inquiries</a>` : html`
          <div class="website-inbox__header">
            <nav class="crm-tabs crm-tabs--views" aria-label="Inquiry views">
              ${views.map(([id, label]) => html`<a href="#/crm?view=${id}" aria-current="${id === view ? "page" : "false"}">${label}</a>`)}
            </nav>
            ${role === "admin" ? html`<a class="btn btn--compact btn--outline" href="/api/admin/inquiries/export.csv?view=${view}" data-inquiry-export>Export CSV</a>` : ""}
          </div>
          <form class="inbox-controls" role="search" aria-label="Search and filter inquiries">
            <label class="field"><span class="field__label">Search</span>
              <input class="input" name="q" type="search" maxlength="255" value="${(query.get("inquiry") || "").slice(0, 255)}" placeholder="Name, email, or organization">
            </label>
            <label class="field"><span class="field__label">Assigned to</span>
              <select class="select" name="owner">
                ${options([["", "Everyone"], ["me", "Me"], ["unassigned", "Unassigned"]], "")}
              </select>
            </label>
            <label class="field"><span class="field__label">Status</span>
              <select class="select" name="status">${options([["", "All statuses"], ...statuses.map(status => [status, status])], view === "all" ? statusFilter : "New")}</select>
            </label>
            <button type="submit" hidden>Apply filters</button>
            <details class="inbox-more"><summary>More filters</summary>
              <div>
                <label class="field"><span class="field__label">Type</span><select class="select" name="type">${options([["", "All types"], ...types.map(type => [type, type])], "")}</select></label>
                <label class="field"><span class="field__label">Pillar</span><select class="select" name="pillar"><option value="">All pillars</option></select></label>
              </div>
            </details>
          </form>`}
          <p class="small muted website-inbox__status" role="status" data-inquiry-load-status></p>
          <div class="website-inbox__list" data-inquiry-results></div>
          <details class="small muted" data-triage-report>
            <summary>Triage agreement</summary>
            <p role="status"></p>
          </details>
          <button type="button" class="btn btn--compact btn--outline" data-inquiry-more hidden>Load more</button>
        </section>`}
      `;
    },

    mount(page, ctx) {
      const directory = page.querySelector("[data-crm-directory]");
      const canEdit = ctx.can("edit");
      if (directory) {
        SRCA.crmLive.mountDirectory(directory, canEdit, ctx.role === "admin", () => {});
        return;
      }

      const form = page.querySelector(".inbox-controls");
      const results = page.querySelector("[data-inquiry-results]");
      const feedback = page.querySelector("[data-inquiry-load-status]");
      const more = page.querySelector("[data-inquiry-more]");
      const exportLink = page.querySelector("[data-inquiry-export]");
      const item = ctx.query.get("item");
      const view = inboxView(ctx.query);
      let request = 0, timer, cursor;

      const report = page.querySelector("[data-triage-report]");
      async function updateAgreement() {
        if (!report?.open) return;
        const summary = report.querySelector("[role=status]");
        try {
          const result = await api.get("/api/admin/crm/triage-accuracy");
          const fields = [["type", "Type"], ["pillar", "Pillar"], ["value", "Value"], ["spam", "Spam"], ["owner", "Owner"]];
          summary.textContent = result.reviewed
            ? `Agreement with staff across ${result.reviewed} reviewed inquiries. ` +
              fields.map(([key, label]) => `${label} ${result[key]}/${result.reviewed}`).join(" · ")
            : "No triage reviews yet.";
        } catch {
          summary.textContent = "Could not load triage agreement.";
        }
      }
      report?.addEventListener("toggle", updateAgreement);


      function filterParams() {
        if (item) return new URLSearchParams({ id: item });
        const params = new URLSearchParams({ view });
        for (const [name, value] of new FormData(form)) if (value.trim()) params.set(name, value.trim());
        // On Needs reply / Overdue the "New" status is implied by the tab, not a filter the
        // person chose, so it must not turn the empty message into "No inquiries match these filters."
        if (view !== "all") params.delete("status");
        return params;
      }

      async function load(before, reopenId) {
        clearTimeout(timer);
        const current = ++request;
        const params = filterParams();
        if (exportLink) exportLink.href = "/api/admin/inquiries/export.csv?" + params;
        if (before) params.set("before", before);
        else {
          results.replaceChildren();
          more.hidden = true;
        }
        more.disabled = true;
        feedback.textContent = "Loading inquiries…";
        try {
          const data = await api.get("/api/admin/inquiries?" + params);
          if (current !== request || !page.isConnected) return;
          if (!before && data.inquiries.length && !item) {
            results.innerHTML = '<div class="inbox-columns small muted" aria-hidden="true"><span>Name / organization</span><span>Status</span><span>Assigned to</span><span>Received</span></div>';
          }
          results.insertAdjacentHTML("beforeend", data.inquiries.map(record => inquiryRow(record, canEdit && data.draftReplyEnabled,
            ctx.role === "admin" && view === "spam" && (record.confirmedSpam || record.suspectedSpam), canEdit)).join(""));
          const rows = data.inquiries.length ? [...results.querySelectorAll(".website-inquiry")].slice(-data.inquiries.length) : [];
          rows.forEach((row, index) => {
            const record = data.inquiries[index];
            const id = record.id;
            mountDraft(row, record);
            const toggle = row.querySelector("[data-toggle-contacted]");
            toggle?.addEventListener("click", async () => {
              toggle.disabled = true;
              const contacted = record.status === "New";
              try {
                await api.put("/api/admin/crm/inquiries/" + id + "/contacted", { contacted });
                A.toast(contacted ? "Marked contacted." : "Moved back to Needs reply.", "checkCircle");
                A.invalidateDashboard();
                A.updateShell();
                await load(undefined, id);
              } catch (error) {
                row.querySelector("[data-contacted-status]").textContent = error.message;
                toggle.disabled = false;
              }
            });
            const remove = row.querySelector("[data-delete-inquiry]");
            remove?.addEventListener("click", async () => {
              if (!window.confirm("Permanently delete this inquiry and its notes and triage history? The contact will be kept.")) return;
              remove.disabled = true;
              try {
                await api.del("/api/admin/crm/inquiries/" + id);
                A.toast("Inquiry deleted.", "checkCircle");
                A.invalidateDashboard();
                A.updateShell();
                await load();
              } catch (error) {
                row.querySelector("[data-delete-inquiry-status]").textContent = error.message;
                remove.disabled = false;
              }
            });
            SRCA.crmLive.mountFollowUp(row, canEdit, () => {
              load(undefined, id);
              updateAgreement();
              A.invalidateDashboard();
              A.updateShell();
            });
            if (item || id === reopenId) row.open = true;
            if (id === reopenId) row.querySelector("summary").focus();
          });
          if (reopenId && !data.inquiries.some(record => record.id === reopenId)) form?.elements.q.focus();
          feedback.textContent = data.inquiries.length || before ? "" : item ? "Inquiry unavailable."
            : view === "spam" ? "No inquiries are flagged as spam."
            : view === "all" || params.size > 1 ? "No inquiries match these filters."
              : view === "overdue" ? "No overdue inquiries." : "No inquiries need a reply.";
          cursor = data.next;
          more.hidden = !cursor;
        } catch {
          if (current === request) {
            feedback.textContent = "Could not load inquiries.";
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "btn btn--compact btn--outline";
            retry.textContent = "Try again";
            retry.addEventListener("click", () => load(before));
            feedback.append(" ", retry);
          }
        } finally {
          if (current === request) more.disabled = false;
        }
      }

      if (form) {
        form.addEventListener("submit", event => { event.preventDefault(); load(); });
        form.addEventListener("change", event => {
          // Any status other than New can't appear on Needs reply / Overdue: open the All tab
          // with that status chosen (inboxView treats an inboxStatus link as the All tab).
          if (event.target.name === "status" && view !== "all") {
            location.hash = "#/crm?" + new URLSearchParams(event.target.value ? { inboxStatus: event.target.value } : { view: "all" });
            return;
          }
          if (event.target.name !== "q") load();
        });
        form.elements.q.addEventListener("input", () => {
          clearTimeout(timer);
          timer = setTimeout(() => { if (page.isConnected) load(); }, 300);
        });
        api.get("/api/admin/crm/inquiry-filters").then(({ owners, pillars }) => {
          form.elements.owner.insertAdjacentHTML("beforeend", options(owners.map(owner => [owner.id, owner.name]), "").join(""));
          form.elements.pillar.insertAdjacentHTML("beforeend", options(pillars.map(pillar => [pillar.id, pillar.name]), "").join(""));
        }).catch(() => {
          const error = document.createElement("p");
          error.className = "small muted";
          error.textContent = "Could not load the staff and pillar filter options. Reload to try again.";
          form.after(error);
        });
      }

      more.addEventListener("click", () => load(cursor));
      load();
    },
  });
})();
