(function () {
  "use strict";
  const { html } = SRCA.ui;
  const api = SRCA.api;
  const A = SRCA.admin;

  A.register("donor-updates", {
    title: "Newsletter",
    render(ctx) {
      return html`
        <div class="page-head"><div>
          <h1 class="page-title">Newsletter</h1>
          <p class="page-sub">Draft an impact update for people who signed up through the inquiry form.</p>
        </div></div>
        ${ctx.can("edit") ? html`
          <section class="card du-controls">
            <div>
              <strong data-subscriber-count>Loading audience…</strong>
              <p class="small muted">Use an email marketing service to manage unsubscribes for recurring newsletters.</p>
            </div>
            ${ctx.can("export") ? html`<a class="btn btn--compact btn--outline" data-export-audience hidden href="/api/admin/newsletter/subscribers.csv">Export subscriber CSV</a>` : ""}
          </section>
          <section class="card newsletter">
            <h2>Draft newsletter</h2>
            <details data-newsletter-sources hidden>
              <summary>Figures in the draft and the field reports behind them</summary>
              <p class="small muted">Each figure is added up from approved field reports. Open a report to check it before this update goes out.</p>
              <ul></ul>
            </details>
            <p class="small muted" data-newsletter-status role="status"></p>
            <div class="btn-row"><button type="button" class="btn btn--primary btn--compact" data-generate-newsletter disabled>Draft newsletter with AI</button></div>
            <div data-newsletter-fields hidden>
              <label class="field"><span class="field__label">Subject</span><input class="input" name="subject" maxlength="200"></label>
              <label class="field"><span class="field__label">Message</span><textarea class="input" name="body" rows="12" maxlength="3000"></textarea></label>
              <div class="btn-row">
                ${ctx.can("export") ? html`<button type="button" class="btn btn--compact btn--primary" data-open-email>Open in email</button>` : ""}
                <button type="button" class="btn btn--compact btn--outline" data-download-draft>Download draft</button>
              </div>
            </div>
          </section>` : html`<p class="card">Newsletter drafting is available to Admins and Editors.</p>`}`;
    },
    async mount(page, ctx) {
      if (!ctx.can("edit")) return;
      const generate = page.querySelector("[data-generate-newsletter]");
      const audience = page.querySelector("[data-subscriber-count]");
      const status = page.querySelector("[data-newsletter-status]");
      const fields = page.querySelector("[data-newsletter-fields]");
      const subject = fields.querySelector("[name=subject]");
      const body = fields.querySelector("[name=body]");
      try {
        const data = await api.get("/api/admin/newsletter");
        audience.textContent = `${data.subscribers} opted-in subscriber${data.subscribers === 1 ? "" : "s"}`;
        const exportLink = page.querySelector("[data-export-audience]");
        if (exportLink) exportLink.hidden = data.subscribers === 0;
        const sources = page.querySelector("[data-newsletter-sources]");
        sources.hidden = data.facts.length === 0;
        // Brief: "Every figure in the draft links back to its source entry." Each figure lists
        // the approved reports it was added up from (newest first), linked to Field Review.
        // A long list is cut at 25 with a link to the rest, so the page stays light.
        const SHOW = 25;
        sources.querySelector("ul").innerHTML = data.facts.map(fact => {
          const list = fact.sources || [];
          const links = list.slice(0, SHOW).map(src =>
            html`<li><a href="#/field-review/${src.entryId}?tab=approved">${src.project}, ${SRCA.ui.date(src.date)}</a>: ${src.value.toLocaleString()}</li>`).join("");
          const more = list.length > SHOW
            ? html`<li><a href="#/field-review?tab=approved">and ${list.length - SHOW} more approved reports</a></li>` : "";
          return html`<li><b>${fact.value.toLocaleString()} ${fact.label}</b> as of ${fact.dateLabel}
            <span class="small muted">(${list.length} source report${list.length === 1 ? "" : "s"})</span>
            ${list.length ? SRCA.ui.raw(`<ul class="du-sources">${links}${more}</ul>`) : ""}</li>`;
        }).join("");
        generate.disabled = !data.draftEnabled;
        if (!data.draftEnabled) status.textContent = "Drafting requires Gemini and public impact figures.";
      } catch (error) {
        audience.textContent = "Audience unavailable";
        status.textContent = error.message;
      }

      generate.addEventListener("click", async () => {
        generate.disabled = true;
        status.textContent = "Generating a draft…";
        try {
          const draft = await api.post("/api/admin/newsletter/draft", {});
          subject.value = draft.subject;
          body.value = draft.body;
          fields.hidden = false;
          status.textContent = "Review the subject, message and figures before sending.";
          // Open the source list so every figure in the draft can be checked against its reports.
          page.querySelector("[data-newsletter-sources]").open = true;
          generate.hidden = true;
          subject.focus();
        } catch (error) {
          status.textContent = error.message;
        } finally {
          generate.disabled = false;
        }
      });

      const openEmail = fields.querySelector("[data-open-email]");
      openEmail?.addEventListener("click", async () => {
        const emailSubject = subject.value.trim().replace(/[\r\n]+/g, " ");
        const emailBody = body.value.trim();
        if (!emailSubject || !emailBody) {
          status.textContent = "Enter a subject and message before opening email.";
          return;
        }
        openEmail.disabled = true;
        try {
          const { recipients } = await api.get("/api/admin/newsletter/recipients");
          if (!recipients.length) {
            status.textContent = "No subscribers have opted in yet.";
            return;
          }
          // Addresses that use delimiters can be split by mail clients after URL decoding.
          if (recipients.some(email => !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email))) {
            status.textContent = "A subscriber address needs review. Export the subscriber CSV to check the list.";
            return;
          }
          const bcc = recipients.map(encodeURIComponent).join(",");
          const link = `mailto:?bcc=${bcc}&subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody.replace(/\r?\n/g, "\r\n"))}`;
          // Some mail clients truncate long links. Keep every recipient in the CSV fallback.
          if (link.length > 8000) {
            status.textContent = "This draft is too large to open by link. Download the draft and export the subscriber CSV.";
            return;
          }
          status.textContent = "Check that your email app placed every subscriber in BCC before sending.";
          window.location.href = link;
        } catch (error) {
          status.textContent = error.message;
        } finally {
          openEmail.disabled = false;
        }
      });

      fields.querySelector("[data-download-draft]").addEventListener("click", () => {
        if (!subject.value.trim() || !body.value.trim()) {
          status.textContent = "Enter a subject and message before downloading.";
          return;
        }
        const file = new Blob([`Subject: ${subject.value.trim()}\n\n${body.value.trim()}\n`], { type: "text/plain;charset=utf-8" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = "srca-newsletter.txt";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      });
    },
  });
})();
