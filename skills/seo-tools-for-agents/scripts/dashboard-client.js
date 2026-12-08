const filter = document.querySelector("#filter");
document.querySelector('.focus a[href="#work"]')?.addEventListener("click", () => {
  filter.value = "all";
  filter.dispatchEvent(new Event("change"));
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

async function updateReport(button, file) {
  button.disabled = true;
  const status = document.querySelector("#feedback");
  status.textContent = file ? "Checking the report…" : "Reading your connected Google properties…";
  try {
    const response = await fetch(file ? "import" : "refresh", {
      method: "POST", headers: {"X-Workspace-Action":"analytics","Content-Type":"application/json"},
      body: file || undefined,
    });
    if (!response.ok) throw Error(await response.text());
    const next = new DOMParser().parseFromString(await response.text(), "text/html");
    const panel = document.querySelector("#analytics");
    const expanded = panel.querySelector("details").open;
    panel.replaceChildren(...next.querySelector("#analytics").childNodes);
    panel.querySelector("details").open = expanded;
    panel.querySelector("button").focus();
    document.querySelector("#feedback").textContent = file ? "Report imported." : "Analytics refreshed.";
  } catch (error) {
    status.textContent = "Couldn’t update analytics. " + error.message;
    button.disabled = false;
    const input = document.querySelector("#report");
    if (input) input.value = "";
  }
}
