const filter = document.querySelector("#filter");
document.addEventListener("pointerdown", () => { document.body.dataset.input = "pointer"; });
document.addEventListener("keydown", () => { delete document.body.dataset.input; });
document.querySelector("[data-start]")?.addEventListener("click", event => {
  filter.value = "all";
  filter.dispatchEvent(new Event("change"));
  const task = document.querySelector(event.currentTarget.hash);
  const run = task?.querySelector("[data-events]");
  if (run) run.click();
  else task?.querySelector("[data-copy]")?.focus({preventScroll:true});
});
filter.addEventListener("change", () => {
  const items = [...document.querySelectorAll(".workitem")];
  for (const item of items) item.hidden = filter.value !== "all" && filter.value !== item.dataset.status;
  document.querySelector("#empty").hidden = items.some(item => !item.hidden);
});

document.querySelector("#analytics").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  if (button.id === "import-report") {
    document.querySelector("#report").click();
  } else {
    updateReport(button);
  }
});
document.querySelector("#analytics").addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (file) updateReport(document.querySelector("#import-report"), file);
});

document.addEventListener("click", async event => {
  const run = event.target.closest("[data-events]");
  if (run) return updateReport(run);
  const copy = event.target.closest("[data-copy]");
  if (!copy) return;
  const text = copy.parentElement.querySelector("textarea");
  const message = copy.parentElement.querySelector('[role="status"]');
  try {
    await navigator.clipboard.writeText(text.value);
    message.textContent = "Copied. Paste into Codex in this SEO project.";
  } catch {
    text.hidden = false;
    text.focus();
    text.select();
    message.textContent = "Copy the selected task and paste it into Codex.";
  }
});

async function updateReport(button, file) {
  if (button.disabled) return;
  button.disabled = true;
  const task = button.closest(".workitem");
  const status = task?.querySelector(".task-feedback") || document.querySelector("#feedback");
  status.textContent = task ? "Checking GA4 events…" : file ? "Checking the report…" : "Reading your connected Google properties…";
  try {
    const response = await fetch(file ? "import" : "refresh", {
      method: "POST", headers: {"X-Workspace-Action":"analytics","Content-Type":"application/json"},
      body: file || undefined,
    });
    if (!response.ok) throw Error(await response.text());
    const next = new DOMParser().parseFromString(await response.text(), "text/html");
    const panel = document.querySelector("#analytics");
    panel.replaceChildren(...next.querySelector("#analytics").childNodes);
    for (const result of document.querySelectorAll(".event-results")) {
      const refreshed = next.getElementById(result.closest("article").id)?.querySelector(".event-results");
      if (refreshed) result.replaceChildren(...refreshed.childNodes);
    }
    if (task) {
      button.disabled = false;
      status.textContent = task.querySelector(".event-results").textContent.trim()
        ? "Events checked. Compare the names below with the action you want to measure."
        : "Your connector returned no event report. Open GA4 Events or copy the task for Codex.";
    } else panel.querySelector("button").focus();
    document.querySelector("#feedback").textContent = file ? "Report imported." : "Analytics refreshed.";
  } catch (error) {
    status.textContent = "Couldn’t update analytics. " + error.message;
    button.disabled = false;
    const input = document.querySelector("#report");
    if (input) input.value = "";
  }
}

document.querySelector("#schedule").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector("button");
  if (button.disabled) return;
  const panel = document.querySelector("#schedule");
  button.disabled = true;
  panel.querySelector("#schedule-feedback").textContent = "Saving schedule…";
  try {
    const response = await fetch("schedule", {
      method: "POST", headers: {"X-Workspace-Action":"schedule","Content-Type":"application/json"},
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    if (!response.ok) throw Error(await response.text());
    const next = new DOMParser().parseFromString(await response.text(), "text/html");
    panel.replaceChildren(...next.querySelector("#schedule").childNodes);
    panel.querySelector("summary").focus();
    panel.querySelector("#schedule-feedback").textContent = "Weekly schedule updated.";
  } catch (error) {
    button.disabled = false;
    panel.querySelector("#schedule-feedback").textContent = error.message;
  }
});

document.querySelector("#work").addEventListener("submit", async event => {
  const form = event.target;
  event.preventDefault();
  const button = form.querySelector("button");
  if (button.disabled) return;
  const feedback = form.querySelector('[role="status"]');
  button.disabled = true;
  try {
    const input = Object.fromEntries(new FormData(form));
    input.index = Number(form.dataset.index);
    input.revision = form.dataset.revision;
    const response = await fetch("outcome", {
      method:"POST", headers:{"X-Workspace-Action":"outcome","Content-Type":"application/json"},
      body:JSON.stringify(input),
    });
    if (!response.ok) throw Error(await response.text());
    location.hash = "work";
    location.reload();
  } catch (error) {
    feedback.textContent = error.message;
    button.disabled = false;
  }
});
