(function () {
  "use strict";
  const { html, raw } = SRCA.ui;
  const api = SRCA.api;
  const base = "/api/admin/university";

  function option(value, selected) {
    return html`<option value="${value}" ${value === selected ? raw("selected") : ""}>${value}</option>`;
  }

  function input(label, name, value = "", attributes = "") {
    return html`<label class="field"><span class="field__label">${label}</span>
      <input class="input" name="${name}" value="${value}" ${raw(attributes)}>
    </label>`;
  }

  function area(label, name, value, limit, required = true) {
    return html`<label class="field"><span class="field__label">${label}</span>
      <textarea class="input" name="${name}" maxlength="${limit}" rows="4" ${required ? raw("required") : ""}>${value || ""}</textarea>
    </label>`;
  }

  function actions(text) {
    return html`<div><button class="btn btn--primary btn--compact" type="submit">${text}</button></div><p role="status"></p>`;
  }

  function problemForm(problem = {}) {
    return html`<form class="stack" data-path="/problems${problem.id ? "/" + problem.id : ""}" data-method="${problem.id ? "put" : "post"}">
      ${input("Project title", "title", problem.title, 'maxlength="150" required')}
      ${area("Project description", "description", problem.description, 3000)}
      <label class="field"><span class="field__label">Status</span><select class="select" name="status">
        ${["Draft", "Open", "Closed"].map(value => option(value, problem.status || "Draft"))}
      </select></label>
      ${actions(problem.id ? "Save project" : "Create project")}
    </form>`;
  }

  function milestoneForm(milestone, canEdit) {
    return html`<section class="card">
      <h4>${milestone.title}</h4>
      <p>Due ${milestone.due} · SBD ${milestone.amount_sbd}${milestone.released ? " · Released " + milestone.released : ""}</p>
      ${canEdit && !milestone.released ? html`<form class="stack" data-path="/milestones/${milestone.id}" data-method="put">
        ${area("Progress report", "report", milestone.progress_report, 3000)}
        ${Number(milestone.amount_sbd) > 0 ? input("Date funds were released (optional)", "released", "", 'type="date"') : ""}
        ${actions("Save progress")}
      </form>` : html`<p>${milestone.progress_report || "No progress report yet."}</p>`}
    </section>`;
  }

  function applicationCard(app, milestones, rubric, canEdit) {
    const total = app.scores?.reduce((sum, score) => sum + score, 0);
    return html`<details class="card" data-record="${app.id}">
      <summary><strong>${app.team}</strong> · ${app.university} · ${app.decision}${total ? " · " + total + "/25" : ""}</summary>
      <div class="stack">
        <p><a href="mailto:${encodeURIComponent(app.email).replace(/%40/g, "@")}">${app.email}</a></p>
        <p style="white-space:pre-wrap">${app.proposal}</p>
        ${canEdit ? html`<form class="stack" data-path="/applications/${app.id}" data-method="put" data-review>
          ${rubric.map((criterion, i) => input(criterion + " (1–5)", "score" + i, app.scores?.[i] || "", 'type="number" min="1" max="5" step="1" required'))}
          ${area("Review notes", "notes", app.review_notes, 2000, false)}
          <label class="field"><span class="field__label">Decision</span><select class="select" name="decision">
            ${["Pending", "Approved", "Declined"].map(value => option(value, app.decision))}
          </select></label>
          ${actions("Save review")}
        </form>` : html`<p>${app.review_notes || ""}</p>`}
        ${app.decision === "Approved" ? html`<h3>Milestones</h3>
          ${milestones.map(m => milestoneForm(m, canEdit))}
          ${canEdit ? html`<details><summary>Add milestone</summary>
            <form class="stack" data-path="/applications/${app.id}/milestones" data-method="post">
              ${input("Milestone title", "title", "", 'maxlength="150" required')}
              ${input("Due date", "due", "", 'type="date" required')}
              ${input("Funding (SBD)", "amount", "0", 'type="number" min="0" step="0.01" required')}
              ${actions("Add milestone")}
            </form></details>` : ""}
        ` : ""}
      </div>
    </details>`;
  }

  SRCA.admin.register("university", {
    title: "University Projects",
    render: () => html`<div class="page-head"><h1 class="page-title">University Projects</h1>
      <a class="btn btn--outline" href="/university-projects">View public board</a></div>
      <p data-board-status role="status">Loading projects…</p><div class="stack" data-board></div>`,
    mount(page, ctx) {
      const canEdit = ctx.can("edit");
      const canDelete = ctx.role === "admin";
      const board = page.querySelector("[data-board]");
      const status = page.querySelector("[data-board-status]");
      async function load(message = "") {
        try {
          const open = new Set([...board.querySelectorAll("details[open][data-record]")].map(el => el.dataset.record));
          const { problems, applications, milestones, rubric } = await api.get(base);
          board.innerHTML = html`
            ${canEdit ? html`<details class="card"><summary><strong>Add project</strong></summary>${problemForm()}</details>` : ""}
            ${problems.length ? "" : html`<div class="card empty"><p><b>No projects yet.</b> ${canEdit ? "Use Add project above to post the first one for university teams." : "Projects posted for university teams will show here."}</p></div>`}
            ${problems.map(problem => {
              const teams = applications.filter(app => app.problem_id === problem.id);
              return html`<details class="card" data-record="${problem.id}">
                <summary><strong>${problem.title}</strong> · ${problem.status} · ${teams.length} applications</summary>
                <div class="stack">
                  ${canEdit ? problemForm(problem) : html`<p>${problem.description}</p>`}
                  ${canDelete && (teams.length
                    ? html`<p class="small muted">Set the project to Closed to take it off the public board and keep its applications.</p>`
                    : html`<div><button type="button" class="btn btn--compact btn--outline" data-delete-project="${problem.id}">Delete project</button></div>`)}
                  <h3>Applications</h3>
                  ${teams.length ? teams.map(app => applicationCard(app, milestones.filter(m => m.application_id === app.id), rubric, canEdit)) : html`<p>No applications yet.</p>`}
                </div>
              </details>`;
            })}`;
          board.querySelectorAll("details[data-record]").forEach(el => { el.open = open.has(el.dataset.record); });
          status.textContent = message;
        } catch (error) {
          status.textContent = error.message;
        }
      }
      board.addEventListener("click", async event => {
        const button = event.target.closest("[data-delete-project]");
        if (!canDelete || !button || !window.confirm("Permanently delete this university project?")) return;
        button.disabled = true;
        try {
          await api.del(base + "/problems/" + button.dataset.deleteProject);
          await load("Project deleted.");
        } catch (error) {
          status.textContent = error.message;
          button.disabled = false;
        }
      });
      board.addEventListener("submit", async event => {
        const form = event.target;
        if (!canEdit || !form.matches("form[data-path]")) return;
        event.preventDefault();
        const button = form.querySelector("button");
        button.disabled = true;
        const values = Object.fromEntries(new FormData(form));
        const body = form.hasAttribute("data-review")
          ? { decision: values.decision, notes: values.notes, scores: [0, 1, 2, 3, 4].map(i => Number(values["score" + i])) }
          : values;
        try {
          await api[form.dataset.method](base + form.dataset.path, body);
          await load("Changes saved.");
        } catch (error) {
          form.querySelector("[role=status]").textContent = error.message;
        } finally {
          button.disabled = false;
        }
      });
      load();
    },
  });
})();
