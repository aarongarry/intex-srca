/* Live CRM forms use the shared escaped templates and staff API client. */
(function () {
  "use strict";

  const { html, raw, date } = SRCA.ui;
  const base = "/api/admin/crm";
  const api = SRCA.api;

  function option(value, label, current) {
    return html`<option value="${value}" ${String(value) === String(current) ? raw("selected") : ""}>${label}</option>`;
  }

  function input(key, label, value, limit, required = false, type = "text") {
    return html`<label class="field">
      <span class="field__label">${label}</span>
      <input class="input" type="${type}" name="${key}" value="${value}" maxlength="${limit}" ${required ? raw("required") : ""}>
    </label>`;
  }

  function select(key, label, options, required = true) {
    return html`<label class="field">
      <span class="field__label">${label}</span>
      <select class="select" name="${key}" ${required ? raw("required") : ""}>${options}</select>
    </label>`;
  }

  function actions(record, canDelete, label) {
    return html`<div class="btn-row live-crm__actions">
      <button type="submit" class="btn btn--compact btn--primary">Save ${label}</button>
      ${record && canDelete ? html`<button type="button" class="btn btn--compact btn--outline" data-crm-delete>Delete ${label}</button>` : ""}
    </div>`;
  }

  function directory(canEdit, canDelete, { organizations, contacts, types }) {
    function organizationForm(item = {}) {
      return html`<form class="live-crm__form" data-crm-path="/organizations${item.id ? "/" + item.id : ""}" data-crm-id="${item.id}">
        ${input("name", "Name", item.name, 150, true)}
        ${select("type", "Type", types.map(type => option(type, type, item.type)))}
        ${input("country", "Country", item.country, 150)}
        ${actions(item.id, canDelete, "organization")}
      </form>`;
    }

    function contactForm(item = {}) {
      return html`<form class="live-crm__form" data-crm-path="/contacts${item.id ? "/" + item.id : ""}" data-crm-id="${item.id}">
        ${input("firstName", "First name", item.firstName, 150, true)}
        ${input("lastName", "Last name", item.lastName, 150)}
        ${input("email", "Email", item.email, 255, true, "email")}
        ${input("phone", "Phone", item.phone, 50, false, "tel")}
        ${input("country", "Country", item.country, 150)}
        ${select("accountId", "Organization", [
          option("", "Choose an organization", item.accountId || ""),
          ...organizations.map(org => option(org.id, org.name, item.accountId)),
        ])}
        ${actions(item.id, canDelete, "contact")}
      </form>`;
    }

    const orgNames = new Map(organizations.map(org => [org.id, org.name]));
    return html`<div class="live-crm__directory">
      <section>
        <h3 class="card__title">Organizations</h3>
        ${canEdit ? html`<details class="live-crm__add"><summary class="btn btn--compact btn--outline"><span>Add organization</span><span>Close organization form</span></summary>${organizationForm()}</details>` : ""}
        ${organizations.map(org => html`<details class="live-crm__record">
          <summary><strong>${org.name}</strong> <span class="small muted">${org.type}</span></summary>
          ${canEdit ? organizationForm(org) : html`<p>${org.type} · ${org.country}</p>`}
          <details class="live-crm__record" data-relationship>
            <summary>Relationship history</summary>
            <div class="live-crm__follow-up" data-crm-follow-up="${org.id}">
              <p class="small muted" role="status"></p>
              <div data-crm-follow-up-content></div>
            </div>
          </details>
        </details>`)}
        ${organizations.length ? "" : html`<p class="small muted">No organizations yet.</p>`}
      </section>
      <section>
        <h3 class="card__title">Contacts</h3>
        ${canEdit && organizations.length ? html`<details class="live-crm__add"><summary class="btn btn--compact btn--outline"><span>Add contact</span><span>Close contact form</span></summary>${contactForm()}</details>` : ""}
        ${contacts.map(contact => html`<details class="live-crm__record">
          <summary><strong>${contact.firstName} ${contact.lastName}</strong> <span class="small muted">${orgNames.get(contact.accountId)} · ${contact.email}</span></summary>
          ${canEdit ? contactForm(contact) : html`<p>${contact.email} · ${contact.country}</p>${contact.phone ? html`<p>${contact.phone}</p>` : ""}`}
        </details>`)}
        ${canEdit && !organizations.length ? html`<p class="small muted">Add an organization before adding a contact.</p>` : ""}
        ${contacts.length ? "" : html`<p class="small muted">No contacts yet.</p>`}
      </section>
    </div>`;
  }

  async function mountDirectory(panel, canEdit, canDelete, onChange) {
    const content = panel.querySelector("[data-crm-directory-content]");
    const status = panel.querySelector("[role=status]");
    async function load(message) {
      content.innerHTML = directory(canEdit, canDelete, await api.get(base + "/directory"));
      status.textContent = message || "";
      content.querySelectorAll("[data-relationship]").forEach(record => {
        mountFollowUp(record, canEdit, () => {}, "organizations");
      });
    }
    function bind(event, remove) {
      const form = event.target.closest("[data-crm-directory-content] form");
      if (!form || !form.hasAttribute("data-crm-path") || !canEdit) return;
      if (remove && (!event.target.closest("[data-crm-delete]") || !canDelete)) return;
      event.preventDefault();
      if (remove && !window.confirm("Delete this CRM record?")) return;
      const path = base + form.dataset.crmPath;
      const values = Object.fromEntries(new FormData(form));
      save(form, status, async () => {
        if (remove) await api.del(path);
        else if (form.dataset.crmId) await api.put(path, values);
        else await api.post(path, values);
        try {
          await load(remove ? "Record deleted." : "Record saved.");
        } catch {
          status.textContent = "Change saved. Reopen the CRM to refresh the directory.";
        }
        onChange();
      });
    }
    panel.addEventListener("submit", event => bind(event, false));
    panel.addEventListener("click", event => bind(event, true));
    try {
      await load();
    } catch (error) {
      status.textContent = error.message;
    }
  }

  async function save(form, status, operation) {
    const buttons = [...form.querySelectorAll("button")];
    if (buttons.some(button => button.disabled)) return;
    buttons.forEach(button => { button.disabled = true; });
    status.textContent = "";
    try {
      await operation();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  }

  function triageSummary(canEdit, { triage, owners, pillars }) {
    if (!triage) return "";
    const { original, review } = triage;
    const pillar = pillars.find(item => item.id === original.pillar)?.name;
    const owner = owners.find(item => item.id === original.owner)?.name;
    const summary = [original.type, pillar, owner && "Assign to " + owner,
      original.value + " priority", original.spam && "Suspected spam"].filter(Boolean).join(" · ");
    return html`
      <div class="live-crm__actions">
        <p class="small muted"><strong>AI suggestion</strong> ${summary}</p>
        ${canEdit && !review ? html`<button type="button" class="btn btn--compact btn--primary" data-apply-suggestion>Apply suggestion</button>` : ""}
      </div>
    `;
  }

  function followUp(canEdit, { inquiry, organization, owners, notes, statuses, pillars = [], selectedPillars = [], triage }) {
    const record = inquiry || organization;
    const currentOwner = owners.some(owner => owner.id === record.ownerId);
    const review = triage?.review;
    return html`${canEdit ? html`
        <form class="live-crm__form" data-crm-follow-up-form>
          ${triage ? html`
            ${select("type", "Inquiry type", ["Donor", "Funder", "University", "Business", "Volunteer/mentor", "Other"].map(type => option(type, type, review?.type ?? inquiry.type)))}
            ${select("pillar", "Primary pillar", [option("", "None", review?.pillar ?? ""), ...pillars.map(pillar => option(pillar.id, pillar.name, review?.pillar))], false)}
            ${select("value", "Follow-up priority", ["Low", "Medium", "High"].map(value => option(value, value, review?.value ?? triage.original.value)))}
            ${select("spam", "Spam decision", [option("false", "Not spam", String(inquiry.spam)), option("true", "Spam", String(inquiry.spam))])}
          ` : ""}
          ${select("status", inquiry ? "Inquiry status" : "Relationship status", statuses.map(status => option(status, status, record.status)))}
          <label class="field"><span class="field__label">Assigned to</span>
            <select class="select" name="ownerId">
              ${option("", "Unassigned", record.ownerId ?? "")}
              ${record.ownerId && !currentOwner ? option(record.ownerId, record.ownerName + " (current owner)", record.ownerId) : ""}
              ${owners.map(owner => option(owner.id, owner.name, record.ownerId))}
            </select>
          </label>
          ${inquiry ? html`
            <p class="small muted live-crm__actions">Assigning this inquiry keeps it in Needs reply. Mark it contacted after you reply.</p>
            <fieldset class="live-crm__actions inbox-pillars"><legend>Pillars</legend>
              ${pillars.map(pillar => html`<label><input name="pillarIds" type="checkbox" value="${pillar.id}" ${selectedPillars.includes(pillar.id) ? raw("checked") : ""}> ${pillar.name}</label>`)}
            </fieldset>` : ""}
          <div class="live-crm__actions"><button type="submit" class="btn btn--compact btn--primary">Save changes</button></div>
        </form>` : html`<p>${record.status} · ${record.ownerName || "Unassigned"}</p>
          ${selectedPillars.length ? html`<p class="small muted">${pillars.filter(p => selectedPillars.includes(p.id)).map(p => p.name).join(" · ")}</p>` : ""}`}
      <h4>Staff notes</h4>
      ${notes.length ? notes.map(note => html`<div class="live-crm__note">
        <p class="small muted">${note.author} · ${date(note.created)}</p>
        <p class="website-inquiry__message">${note.text}</p>
      </div>`) : html`<p class="small muted">No staff notes yet.</p>`}
      ${canEdit ? html`<form class="live-crm__form" data-crm-note-form>
        <label class="field live-crm__actions"><span class="field__label">Add a staff note</span>
          <textarea class="input" name="text" maxlength="2000" required></textarea>
        </label>
        <div class="live-crm__actions"><button type="submit" class="btn btn--compact btn--outline">Add note</button></div>
      </form>` : ""}`;
  }

  async function mountFollowUp(inquiry, canEdit, onSave, recordType = "inquiries") {
    const panel = inquiry.querySelector("[data-crm-follow-up]");
    const status = panel.querySelector("[role=status]");
    const content = panel.querySelector("[data-crm-follow-up-content]");
    const summary = inquiry.querySelector("[data-crm-triage-summary]");
    const path = base + "/" + recordType + "/" + panel.dataset.crmFollowUp;
    let originalStatus;
    async function load(message) {
      const data = await api.get(path + "/follow-up");
      originalStatus = (data.inquiry || data.organization).status;
      content.innerHTML = followUp(canEdit, data);
      if (summary) summary.innerHTML = triageSummary(canEdit, data);
      const apply = summary?.querySelector("[data-apply-suggestion]");
      apply?.addEventListener("click", () => {
        const form = content.querySelector("[data-crm-follow-up-form]");
        const suggestion = data.triage.original;
        form.elements.type.value = suggestion.type;
        form.elements.pillar.value = String(suggestion.pillar ?? "");
        form.elements.value.value = suggestion.value;
        form.elements.spam.value = String(suggestion.spam);
        if (suggestion.owner !== null && data.owners.some(owner => owner.id === suggestion.owner)) {
          form.elements.ownerId.value = String(suggestion.owner);
        } else if (suggestion.owner === null) {
          form.elements.ownerId.value = "";
        }
        form.requestSubmit();
      });
      status.textContent = message || "";
    }

    panel.addEventListener("submit", event => {
      event.preventDefault();
      if (!canEdit) return;
      const form = event.target;
      const data = new FormData(form);
      const values = Object.fromEntries(data);
      const isNote = form.hasAttribute("data-crm-note-form");
      save(form, status, async () => {
        if (isNote) {
          await api.post(path + "/notes", values);
          form.reset();
        } else {
          const update = { ownerId: values.ownerId || null, pillarIds: data.getAll("pillarIds") };
          if (recordType !== "inquiries" || values.status !== originalStatus) update.status = values.status;
          if (data.has("spam")) {
            update.triage = { type: values.type, pillar: values.pillar || null, value: values.value, spam: values.spam === "true" };
          }
          await api.put(path + "/follow-up", update);
          SRCA.admin.toast("Changes saved.", "checkCircle");
        }
        try {
          await load(isNote ? "Note added." : "Changes saved.");
        } catch {
          status.textContent = "Change saved. Reopen this record to refresh.";
        }
        if (!isNote) onSave();
      });
    });

    // Load only when staff open a record. Retry the next time it is opened.
    inquiry.addEventListener("toggle", async () => {
      if (!inquiry.open) return;
      status.textContent = "Loading follow-up…";
      try {
        await load();
      } catch (error) {
        status.textContent = error.message;
      }
    });
  }

  SRCA.crmLive = { mountDirectory, mountFollowUp };
})();
