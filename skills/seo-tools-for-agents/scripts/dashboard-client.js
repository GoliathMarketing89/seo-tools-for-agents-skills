const filter = document.querySelector("#filter");
document.addEventListener("pointerdown", () => { document.body.dataset.input = "pointer"; });
document.addEventListener("keydown", () => { delete document.body.dataset.input; });
filter.addEventListener("change", () => {
  const items = [...document.querySelectorAll(".workitem")];
  for (const item of items) item.hidden = filter.value !== "all" && filter.value !== item.dataset.status;
  document.querySelector("#empty").hidden = items.some(item => !item.hidden);
});

document.querySelector("[data-jump]")?.addEventListener("click", () => {
  filter.value = "all";
  filter.dispatchEvent(new Event("change"));
});

function bindChart() {
  const chart = document.querySelector(".trend");
  if (!chart) return;
  const plot = chart.querySelector(".plot");
  const range = plot.querySelector("input");
  const bars = [...plot.querySelectorAll("i")];
  function highlight() {
    const bar = bars[range.valueAsNumber];
    plot.querySelector(".selected")?.classList.remove("selected");
    bar.classList.add("selected");
    range.setAttribute("aria-valuetext", bar.dataset.label);
    chart.querySelector("output").textContent = bar.dataset.label;
  }
  range.addEventListener("input",highlight);
  range.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || event.buttons) return;
    range.value = Math.floor(event.offsetX / range.clientWidth * bars.length);
    highlight();
  });
  for (const button of chart.querySelectorAll("[data-series]")) {
    button.addEventListener("click", () => {
      plot.dataset.active = button.dataset.series;
      for (const item of chart.querySelectorAll("[data-series]")) item.setAttribute("aria-pressed",String(item === button));
    });
  }
  highlight();
}
bindChart();

const request = document.querySelector("#request");
const instructions = document.querySelector("#customize .handoff textarea");
const intro = instructions.value;
function updateRequest() {
  instructions.value = intro + request.value.trim();
  instructions.hidden = true;
  instructions.parentElement.querySelector("button").disabled = !request.value.trim();
  instructions.parentElement.querySelector("[role=status]").textContent = "";
}
for (const button of document.querySelectorAll("[data-example]")) {
  button.addEventListener("click", () => {
    request.value = button.dataset.example;
    updateRequest();
    request.focus();
  });
}
request.addEventListener("input",updateRequest);
updateRequest();

document.querySelector("#analytics").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  if (button.id === "import-report") {
    document.querySelector("#report").click();
  } else if (button.id === "refresh") {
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
    message.textContent = "Copied. Paste into your agent in this SEO project.";
  } catch {
    text.hidden = false;
    text.focus();
    text.select();
    message.textContent = "Copy the selected text and paste it into your agent.";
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
    bindChart();
    replaceReports(next);
    for (const result of document.querySelectorAll(".workitem .event-results")) {
      const refreshed = next.getElementById(result.closest("article").id)?.querySelector(".event-results");
      if (refreshed) result.replaceChildren(...refreshed.childNodes);
    }
    if (task) {
      button.disabled = false;
      status.textContent = task.querySelector(".event-results").textContent.trim()
        ? "Events checked. Compare the names below with the action you want to measure."
        : "Your connector returned no event report. Open GA4 Events or copy the task for your agent.";
    } else panel.querySelector("button").focus();
    document.querySelector("#feedback").textContent = file ? "Report imported." : "Analytics refreshed.";
  } catch (error) {
    status.textContent = "Couldn’t update analytics. " + error.message;
    button.disabled = false;
    const input = document.querySelector("#report");
    if (input) input.value = "";
  }
}

const reports = document.querySelector("#reports");
function showReport(id) {
  for (const tab of reports.querySelectorAll(".switch button")) tab.setAttribute("aria-pressed",String(tab.dataset.view===id));
  for (const panel of reports.querySelectorAll("[data-report]")) panel.hidden=panel.dataset.report!==id;
}
function replaceReports(next,reset="") {
  const id = reports.querySelector('[aria-pressed="true"]').dataset.view;
  const metric = reports.querySelector("select")?.value;
  const drafts = [...reports.querySelectorAll('form[data-tracking="watch"],form[data-tracking="log"]')]
    .filter(form=>form.dataset.tracking!==reset).map(form=>[form.dataset.tracking,new FormData(form)]);
  reports.replaceChildren(...next.querySelector("#reports").childNodes);
  if (metric && reports.querySelector("select")) {
    reports.querySelector("select").value=metric;
    reports.querySelector("select").dispatchEvent(new Event("change",{bubbles:true}));
  }
  for (const [name,data] of drafts) {
    const form=reports.querySelector('[data-tracking="'+name+'"]');
    for(const [field,value] of data) form.elements.namedItem(field).value=value;
  }
  showReport(id);
}
reports.addEventListener("change",event=>{
  if (!event.target.matches("select")) return;
  for (const board of reports.querySelectorAll("[data-board]")) board.hidden=board.dataset.board!==event.target.value;
});
reports.addEventListener("click",event=>{
  const tab = event.target.closest("[data-view]");
  if (tab) {
    showReport(tab.dataset.view);
    reports.querySelector(":scope > [role=status]").textContent="";
    if (!tab.closest(".switch")) reports.querySelector('[aria-pressed="true"]').focus();
  }
});
reports.addEventListener("submit",async event=>{
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector("button");
  if (button.disabled) return;
  button.disabled = true;
  const action=form.dataset.tracking;
  const status = () => reports.querySelector(":scope > [role=status]");
  status().textContent="Saving…";
  try {
    const response=await fetch("tracking",{
      method:"POST", headers:{"X-Workspace-Action":"tracking","Content-Type":"application/json"},
      body:JSON.stringify({action,...Object.fromEntries(new FormData(form))}),
    });
    if (!response.ok) throw Error(await response.text());
    replaceReports(new DOMParser().parseFromString(await response.text(),"text/html"),action);
    status().textContent=({watch:"Keyword saved. Update analytics to get results.",unwatch:"Tracking stopped.",
      enable:"Page reports enabled. Update analytics to compare pages.",disable:"Page reports stopped.",
      log:"Published change saved.",remove:"Change removed."})[action];
    const next = reports.querySelector('[data-report]:not([hidden]) input:not([type=hidden])') || reports.querySelector('[aria-pressed=true]');
    next.focus({preventScroll:true});
  } catch(error) {
    status().textContent=error.message;
    button.disabled=false;
  }
});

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
