/*
  Projects & businesses.

  - #/projects                 live project and business management
  - #/projects/business/B-01   one business: revenue by month (SBD), staff, path to self-sustaining

  Businesses are SR&C's job-creation model: SR&C starts and runs a small business, hires
  community members, and hands over once it pays its own way. "Self-sustaining" progress
  is shown as a bar AND a milestone in words, so it never relies on the bar alone.
  People-served totals come only from approved field entries.
*/
(function () {
  "use strict";
  var ui = SRCA.ui, html = ui.html, icon = ui.icon;
  var A = SRCA.admin;
  var MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

  function progress(b, label) {
    var s = b.selfSustaining;
    return html`<div class="sustain">
      <div class="sustain__top"><span class="small"><b>${s.pct}% self-sustaining</b></span><span class="small muted">${s.milestone}</span></div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.pct}" aria-label="${label || b.name} progress to self-sustaining">
        <div class="progress__bar" style="--value:${s.pct / 100}"></div>
      </div>
      <p class="small muted">Next milestone: ${s.next}</p>
    </div>`;
  }

  function trendWords(rev) {
    // Compare the last full month (October) with June.
    var change = Math.round(((rev[4] - rev[0]) / rev[0]) * 100);
    return (change >= 0 ? "Up " : "Down ") + Math.abs(change) + "% from June to October";
  }

  const endpoint = "/api/admin/projects";

  function projectDialog(project, options, refresh, canDelete) {
    const record = project || {};
    const textField = (name, label, attrs = {}) => html`<label class="field">
      <span class="field__label">${label}</span>
      <input class="input" name="${name}" type="${attrs.type || "text"}" value="${record[name] ?? attrs.default ?? ""}"
        ${attrs.required === false ? "" : ui.raw("required")}
        ${attrs.step ? ui.raw('step="' + attrs.step + '"') : ""}
        ${attrs.max ? ui.raw('maxlength="' + attrs.max + '"') : ""}>
    </label>`;
    const selectField = (name, label, choices) => html`<label class="field"><span class="field__label">${label}</span>
      <select class="select" name="${name}" required><option value="">Choose ${label.toLowerCase()}</option>
        ${choices.map(([value, text]) => html`<option value="${value}" ${record[name] === value ? ui.raw("selected") : ""}>${text}</option>`)}
      </select></label>`;
    const memo = (name, label) => html`<label class="field live-crm__actions"><span class="field__label">${label}</span>
      <textarea class="input" name="${name}" maxlength="5000" rows="3" required>${record[name] || ""}</textarea>
    </label>`;
    A.openDialog({
      title: project ? "Edit Project" : "New Project or Business",
      drawer: true,
      body: html`<form id="project-form" method="post" class="live-crm__form">
        ${textField("project_name", "Name", {max: 150})}
        ${selectField("pillar_id", "Pillar", options.pillars.map(p => [p.pillar_id, p.pillar_name]))}
        ${selectField("community_id", "Community", [...options.communities.map(c => [c.community_id, c.community_name + " · " + c.province_name]), ["new", "+ Add a new community…"]])}
        <fieldset class="live-crm__actions" data-new-community hidden>
          <legend>New community</legend>
          <label class="field"><span class="field__label">Town or village name</span>
            <input class="input" name="new_community_name" maxlength="150" placeholder="e.g. Gizo"></label>
          <label class="field"><span class="field__label">Province</span>
            <select class="select" name="new_province_id"><option value="">Choose province</option>
              ${options.provinces.map(p => html`<option value="${p.province_id}">${p.province_name}</option>`)}
            </select></label>
          <p class="small muted">A new community has no map spot yet, so enter its location below.</p>
        </fieldset>
        <fieldset class="live-crm__actions project-pin">
          <legend>Map location</legend>
          <p class="small muted">Where the pin goes on the public Impact Map. Leave blank to use the community's usual spot.
            For a new place: on <a href="https://www.openstreetmap.org/#map=7/-9.1/160.5" target="_blank" rel="noopener">openstreetmap.org</a>,
            right-click the spot and choose "Show address", then copy the two numbers. Use the site or town, never a family's home.</p>
          ${textField("latitude", "Latitude (e.g. -9.4319)", {type: "number", step: "any", required: false})}
          ${textField("longitude", "Longitude (e.g. 159.9556)", {type: "number", step: "any", required: false})}
        </fieldset>
        ${textField("start_date", "Start date", {type: "date"})}
        ${textField("end_date", "End date", {type: "date", required: false})}
        ${selectField("status", "Status", options.statuses.map(status => [status, status]))}
        <label><input type="checkbox" name="is_public" ${record.is_public ? ui.raw("checked") : ""}> Public visibility</label>
        ${memo("description", "Description")}
        <label class="live-crm__actions"><input type="checkbox" name="business"
          ${record.business_model != null ? ui.raw("checked disabled") : ""}> Business project</label>
        <fieldset class="live-crm__actions" data-business-fields>
          <legend>Business details</legend>
          ${memo("business_model", "Business model")}
          ${memo("sustainability_goal", "Sustainability goal")}
          ${textField("target_monthly_revenue", "Monthly revenue target", {type: "number", step: "0.01"})}
          ${textField("currency_code", "Currency code", {default: "SBD", max: 3})}
        </fieldset>
        <p class="live-crm__actions" role="status"></p>
      </form>`,
      foot: html`
        ${project && canDelete ? html`<button type="button" class="btn btn--compact btn--outline" data-delete-project>Delete Project</button>` : ""}
        <button type="submit" form="project-form" class="btn btn--compact btn--primary">Save Project</button>`,
      mount(dlg) {
        const form = dlg.querySelector("form");
        const notice = form.querySelector("[role=status]");
        const fields = form.querySelector("[data-business-fields]");
        const { business, is_public } = form.elements;
        const path = project ? endpoint + "/" + project.project_id : endpoint;
        const updateFields = () => { fields.hidden = fields.disabled = !business.checked; };
        // "+ Add a new community…" shows the name + province fields, and makes the map
        // location required (a new place has no pin to borrow).
        const newCommunity = form.querySelector("[data-new-community]");
        const showNewCommunity = () => {
          const on = form.elements.community_id.value === "new";
          newCommunity.hidden = newCommunity.disabled = !on;
          form.elements.new_community_name.required = form.elements.new_province_id.required = on;
          form.elements.latitude.required = form.elements.longitude.required = on;
          if (on) form.elements.new_community_name.focus();
        };
        form.elements.community_id.addEventListener("change", showNewCommunity);
        showNewCommunity();
        // Moving a project to another community: clear the old pin (if it wasn't changed by
        // hand) so the server uses the new community's spot instead of leaving it behind.
        form.elements.community_id.addEventListener("change", () => {
          const { latitude, longitude } = form.elements;
          if (latitude.value === String(record.latitude ?? "") && longitude.value === String(record.longitude ?? "")) {
            latitude.value = ""; longitude.value = "";
          }
        });
        business.addEventListener("change", updateFields);
        updateFields();
        async function save(operation) {
          const buttons = [...dlg.querySelectorAll("[type=submit], [data-delete-project]")];
          if (buttons.some(button => button.disabled)) return;
          buttons.forEach(button => { button.disabled = true; });
          notice.textContent = "";
          try {
            await operation();
            dlg.close();
            refresh();
          } catch (error) {
            notice.textContent = error.message;
          } finally {
            buttons.forEach(button => { button.disabled = false; });
          }
        }
        form.addEventListener("submit", event => {
          event.preventDefault();
          const values = { ...Object.fromEntries(new FormData(form)), business: business.checked, is_public: is_public.checked };
          save(() => project ? SRCA.api.put(path, values) : SRCA.api.post(path, values));
        });
        dlg.querySelector("[data-delete-project]")?.addEventListener("click", () => {
          if (window.confirm("Delete this project?")) save(() => SRCA.api.del(path));
        });
      },
    });
  }

  A.register("projects", {
    title: "Projects & Businesses",
    render(ctx) {
      return html`<div class="page-head"><h1 class="page-title">Projects &amp; Businesses</h1>
        ${ctx.can("edit") ? html`<button type="button" class="btn btn--compact btn--primary" data-new-project disabled>New Project or Business</button>` : ""}
      </div>
      <section class="card"><p role="status" data-project-status>Loading projects…</p><div data-projects></div></section>`;
    },
    mount(page, ctx) {
      const notice = page.querySelector("[data-project-status]");
      const container = page.querySelector("[data-projects]");
      const add = page.querySelector("[data-new-project]");
      let options;
      async function refresh() {
        try {
          options = await SRCA.api.get(endpoint);
          const { projects, pillars, communities } = options;
          const pillarNames = new Map(pillars.map(p => [p.pillar_id, p.pillar_name]));
          const places = new Map(communities.map(c => [c.community_id, c.community_name + " · " + c.province_name]));
          container.innerHTML = projects.map(project => html`<details class="live-crm__record">
            <summary><strong>${project.project_name}</strong>
              <span class="small muted">${project.business_model != null ? "Business" : "Project"} · ${project.status}</span></summary>
            <p class="small muted">${pillarNames.get(project.pillar_id)} · ${places.get(project.community_id)} · ${project.is_public ? "Public" : "Private"}</p>
            <p>${project.description}</p>
            ${project.business_model != null ? html`<dl class="dl dl--stack"><dt>Business model</dt><dd>${project.business_model}</dd>
              <dt>Sustainability goal</dt><dd>${project.sustainability_goal}</dd>
              <dt>Monthly revenue target</dt><dd>${project.currency_code} ${project.target_monthly_revenue}</dd></dl>` : ""}
            ${ctx.can("edit") ? html`<button type="button" class="btn btn--compact btn--outline" data-edit-project="${project.project_id}">Edit Project</button>` : ""}
          </details>`).join("");
          notice.textContent = projects.length ? "" : "No projects yet.";
          if (add) add.disabled = false;
        } catch (error) {
          notice.textContent = error.message;
        }
      }
      add?.addEventListener("click", () => projectDialog(null, options, refresh, false));
      container.addEventListener("click", event => {
        const button = event.target.closest("[data-edit-project]");
        if (!button) return;
        const project = options.projects.find(row => String(row.project_id) === button.dataset.editProject);
        projectDialog(project, options, refresh, ctx.role === "admin");
      });
      refresh();
    },
  });
})();
