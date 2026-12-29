const filter = document.querySelector("#filter");
document.addEventListener("pointerdown", () => { document.body.dataset.input = "pointer"; });
document.addEventListener("keydown", () => { delete document.body.dataset.input; });
filter.addEventListener("change", () => {
  const items = [...document.querySelectorAll("#work .workitem")];
  for (const item of items) item.hidden = filter.value !== "all" && filter.value !== item.dataset.status;
  document.querySelector("#empty").hidden = items.some(item => !item.hidden);
});


function bindChart() {
  for (const line of document.querySelectorAll("[data-line]")) {
    const range=line.querySelector("input"), marks=line.querySelectorAll("i");
    function show() {
      const mark=marks[range.valueAsNumber];
      line.querySelector(".selected")?.classList.remove("selected");
      mark.classList.add("selected");
      range.setAttribute("aria-valuetext",mark.dataset.label);
      line.querySelector("output").textContent=mark.dataset.label;
    }
    range.oninput=show;
    range.onpointermove=e=>{
      if (e.pointerType==="mouse") {
        range.value=Math.round(e.offsetX/range.clientWidth*range.max);
        show();
      }
    };
    show();
  }
}
bindChart();

const one = s=>document.querySelector(s);
function route() {
  const target=document.getElementById(location.hash.slice(1));
  const active=target?.closest("[data-screen]") || one("#analytics");
  document.querySelectorAll("[data-screen]").forEach(el=>el.hidden=el!==active);
  document.querySelectorAll("nav a").forEach(a=>{
    const linked=document.getElementById(a.hash.slice(1));
    if (active.contains(linked)) a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  });
  if (target?.matches("#work .workitem")) {
    filter.value="all";
    filter.dispatchEvent(new Event("change"));
    target.scrollIntoView({block:"start"});
  } else window.scrollTo(0,0);
}
window.addEventListener("hashchange",route);
route();
window.addEventListener("load",()=>requestAnimationFrame(route));
const dialog=one("#editor");
function openEditor(index,defaults={}) {
  const ticket=[...document.querySelectorAll(".ticket")].find(t=>t.dataset.index===index);
  const form=dialog.querySelector("form"), fields=form.elements;
  form.reset();
  form.dataset.index=index??"";
  fields.action.value=ticket?.querySelector("[data-title]").textContent||defaults.add||"";
  fields.skill.value=ticket?.dataset.skill||defaults.skill||"seo-tools-for-agents";
  fields.due.value=ticket?.dataset.due||"";
  fields.status.value=defaults.stage||ticket?.dataset.stage||"open";
  fields.status.querySelector('[value="done"]').disabled=ticket?.dataset.stage!=="done";
  fields.evidence.closest("label").hidden=!!ticket;
  fields.evidence.value=defaults.notes||"";
  form.querySelector("[role=status]").textContent="";
  dialog.showModal();
  fields.action.focus();
}
document.addEventListener("click",async e=>{
  const b=e.target.closest("button,a");
  if (!b) return;
  if (b.matches("[data-close]")) dialog.close();
  if (b.matches("[data-edit],[data-add]")) openEditor(b.dataset.edit,b.dataset);
  if (b.dataset.tab) showReport(b.dataset.tab);
  if (b.dataset.slice) {
    document.querySelectorAll("[data-slice]").forEach(t=>t.setAttribute("aria-pressed",String(t===b)));
    for (const list of document.querySelectorAll("[data-rows]")) {
      const rows=[...list.querySelectorAll("[data-filters]")];
      rows.forEach(row=>row.hidden=!row.dataset.filters.split(" ").includes(b.dataset.slice));
      list.querySelector("p").hidden=rows.some(row=>!row.hidden);
    }
  }
  for (const [key,child] of [["series","line"],["list","rows"]]) {
    if (!b.dataset[key]) continue;
    const container=b.closest(".panel");
    container.querySelectorAll("[data-"+key+"]").forEach(t=>t.setAttribute("aria-pressed",String(t===b)));
    container.querySelectorAll("[data-"+child+"]").forEach(c=>c.hidden=c.dataset[child]!==b.dataset[key]);
  }
  if (b.id==="inspect") await save("inspect",{},b,b.closest("section").querySelector("[role=status]"));
});
for (const lane of document.querySelectorAll("[data-lane]")) {
  if (!dialog) break;
  lane.ondragstart=e=>{
    const card=e.target.closest(".ticket");
    if (card) e.dataTransfer.setData("application/x-task",card.dataset.index);
  };
  lane.ondragover=e=>{if(e.dataTransfer.types.includes("application/x-task")) e.preventDefault()};
  lane.ondrop=e=>{
    e.preventDefault();
    const index=e.dataTransfer.getData("application/x-task");
    if (!index) return;
    if (lane.dataset.lane==="done") {
      location.hash="task-"+index;
      const outcome=document.getElementById("task-"+index).querySelector(".outcome");
      if (outcome) {
        outcome.open=true;
        outcome.querySelector("select").value="done";
        outcome.querySelector("textarea").focus();
      }
    } else openEditor(index,{stage:lane.dataset.lane});
  };
}
async function save(api,data,button,status) {
  button.disabled=true;
  status.textContent=api==="inspect"?"Checking the focus page…":"Saving…";
  try {
    const res=await fetch(api,{method:"POST",headers:{"X-Workspace-Action":api,"Content-Type":"application/json"},body:JSON.stringify(data)});
    if (!res.ok) throw Error(await res.text());
    if (api==="plan" && location.hash!=="#timeline") location.hash="plan";
    if (api==="sources") location.hash="analytics";
    location.reload();
  } catch(err) {
    status.textContent=err.message;
    button.disabled=false;
  }
}
for (const form of document.querySelectorAll("[data-api]")) form.onsubmit=async e=>{
  e.preventDefault();
  const api=form.dataset.api, status=form.querySelector("[role=status]");
  let data=Object.fromEntries(new FormData(form));
  if (api==="plan") {
    data.index=form.dataset.index===""?null:Number(form.dataset.index);
    data.revision=form.dataset.revision;
  }
  if (api==="sources") data.reportDays=Number(data.reportDays);
  if (api==="provider") {
    try { data=JSON.parse(await data.file.text()); }
    catch { status.textContent="Choose a valid provider JSON report.";return; }
  }
  await save(api,data,form.querySelector("[type=submit]"),status);
};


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
    for (const [index,heading] of document.querySelectorAll("#sources .head span").entries())
      heading.textContent=next.querySelectorAll("#sources .head span")[index].textContent;
    if (task) {
      button.disabled = false;
      status.textContent = task.querySelector(".event-results").textContent.trim()
        ? "Events checked. Compare the names below with the action you want to measure."
        : "Your connector returned no event report. Open GA4 Events or copy the task for your agent.";
    } else panel.querySelector("button")?.focus();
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

const googlePanel=one("#google-connect");
if (googlePanel) {
  const start=one("#google-signin"), choose=one("#google-choose");
  const state=one("#google-state"), message=one("#google-feedback");
  const linked=googlePanel.dataset.linked==="true";
  let ticket;
  async function call(action,input={}) {
    const path="google-"+action;
    const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json","X-Workspace-Action":path},body:JSON.stringify(input)});
    if (!response.ok) throw Error(await response.text());
    return response.json();
  }
  function bind(element,event,work) {
    if (!element) return;
    element.addEventListener(event,async e=>{
      e.preventDefault();
      const button=element.matches("form")?element.querySelector("button"):element;
      if (button.disabled) return;
      button.disabled=true;
      message.textContent="";
      try { await work(); }
      catch(err) { message.textContent=err.message; }
      finally { button.disabled=false; }
    });
  }
  function reload(hash="sources") { location.hash=hash; location.reload(); }
  bind(one("#google-start"),"click",async()=>{
    if (!one("#google-agent-consent").checked) {
      one("#google-agent-consent").focus();
      throw Error("Confirm agent access before signing in. You can also use manual import.");
    }
    const file=one("#google-file").files[0];
    let client;
    if (file) {
      if (file.size>32000) throw Error("Choose a Google Desktop app JSON under 32 KB.");
      try {client=JSON.parse(await file.text());} catch {throw Error("Choose a valid Google Desktop app JSON.");}
      if (!client?.installed?.client_id) throw Error("Only Google Desktop OAuth client files are supported.");
      client={installed:{client_id:client.installed.client_id,client_secret:client.installed.client_secret}};
    }
    const result=await call("start",{client,allowAgentReports:true});
    if (new URL(result.url).origin!=="https://accounts.google.com") throw Error("Unexpected sign-in address.");
    location.assign(result.url);
  });
  bind(choose,"submit",async()=>{
    message.textContent="Checking both properties and fetching two reporting periods…";
    const values=Object.fromEntries(new FormData(choose));
    await call("select",{...values,reportDays:Number(values.reportDays),ticket});
    reload("analytics");
  });
  bind(one("#google-cancel"),"click",async()=>{await call("cancel");reload();});
  bind(one("#google-disconnect"),"click",async()=>{
    if (!confirm("Remove the local connection for this workspace? Google authorization and saved reports will remain.")) return;
    await call("disconnect");reload();
  });
  bind(one("#google-revoke"),"click",async()=>{
    if (!confirm("Revoke this Google account’s access grant for the entire app project? Other clients and workspaces using it may also disconnect. Saved reports will remain.")) return;
    await call("disconnect",{revoke:true});reload();
  });
  bind(one("#google-window"),"submit",async()=>{
    await call("period",{reportDays:Number(one("#google-window select").value)});
    message.textContent="Period saved. Refresh via MCP to load the selected window.";
  });
  bind(one("#google-test"),"click",async()=>{
    message.textContent="Refreshing both properties through the local MCP server…";
    const result=await fetch("refresh",{method:"POST",headers:{"X-Workspace-Action":"analytics"}});
    if (!result.ok) throw Error(await result.text());
    reload("analytics");
  });
  call("status").then(info=>{
    const ready=linked && info.linked;
    state.textContent=ready?"Linked · Read-only":linked?"Reconnect required":"Not connected";
    state.classList.toggle("done",ready);
    if (info.choices) {
      state.textContent="Choose properties";
      ticket=info.choices.ticket;
      const search=choose.elements.searchConsoleProperty, analytics=choose.elements.ga4Property;
      search.add(new Option("Select a matching site",""));
      analytics.add(new Option("Select the GA4 property",""));
      for (const name of info.choices.search) search.add(new Option(name,name));
      if (info.choices.search.length===1) search.selectedIndex=1;
      for (const p of info.choices.analytics) analytics.add(new Option(p.label,p.id));
      choose.hidden=false;
      return;
    }
    start.hidden=false;
    if (!info.configured && !info.linked) one("#google-desktop").open=true;
  }).catch(error=>{state.textContent="Setup unavailable";message.textContent=error.message;});
}
