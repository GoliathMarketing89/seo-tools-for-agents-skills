import { createHash } from "node:crypto";

const specialists = new Set([
  "seo-technical-audit", "seo-keyword-research", "seo-content-planning",
  "seo-performance-report", "seo-ai-visibility",
]);

export function taskSkill(job) {
  if (job.skill==="seo-tools-for-agents" || specialists.has(job.skill)) return job.skill;
  if (job.check === "ga4-events") return "seo-performance-report";
  if (job.query) return "seo-keyword-research";
  return "seo-tools-for-agents";
}

export function queueRevision(jobs) {
  return createHash("sha256").update(JSON.stringify(jobs)).digest("hex");
}

export function recordOutcome(jobs, {revision, index, finding, status, nextTask = ""}, at) {
  if (revision !== queueRevision(jobs)) throw Error("The queue changed. Reload the dashboard before saving your finding.");
  if (!Number.isInteger(index) || !jobs[index] || jobs[index].status === "done") throw Error("Choose an active task.");
  if (!stages.includes(status)) throw Error("Choose a task status.");
  if (typeof finding !== "string" || !finding.trim() || finding.length > 2000) throw Error("Enter a finding of up to 2,000 characters.");
  if (typeof nextTask !== "string" || nextTask.trim().length > 240) throw Error("Keep the follow-up task under 241 characters.");
  const updated = jobs.slice();
  const job = jobs[index];
  updated[index] = {...job, status, findings:[...(job.findings || []), {at, text:finding.trim()}]};
  if (nextTask.trim()) updated.push({status:"open",action:nextTask.trim(),evidence:finding.trim()});
  return updated;
}

export const stages = ["open", "in progress", "needs approval", "done"];
export const localDate = () => new Intl.DateTimeFormat("sv-SE").format(new Date());
export function offsetDate(day, n) {
  return new Date(Date.parse(day) + n * 86400000).toISOString().slice(0,10);
}

export function starterPlan(site, start = localDate()) {
  return [
    [2, "Verify indexing and the canonical URL", "seo-technical-audit", "Check the focus page and record the Google inspection result."],
    [6, "Confirm the organic conversion baseline", "seo-performance-report", "Verify the event that represents the business goal and record the reporting dates.", "ga4-events"],
    [14, "Map high-impression searches to pages", "seo-keyword-research", "Compare relevant queries and choose a page to improve."],
    [26, "Prepare the first content update", "seo-content-planning", "Draft a change using search intent and internal links. Request approval before publishing."],
    [58, "Measure the first round of changes", "seo-performance-report", "Compare 28 complete days on each side of publication. Reschedule if data is incomplete."],
    [89, "Review organic outcomes and prioritize the next quarter", "seo-performance-report", "Review search clicks, organic sessions and key events against the baseline."]
  ].map(([day, action, skill, nextStep, check]) => ({
    action, skill, nextStep, ...(check && {check}), due:offsetDate(start,day),
    status:"open", evidence:"Proposed on " + start + " for " + site.page + " · " + site.goal,
  }));
}

export function planTask(jobs, input, at) {
  if (input.revision !== queueRevision(jobs)) throw Error("The plan changed. Reload before saving.");
  const {index, action, status, due, skill, evidence} = input;
  if (index !== null && (!Number.isInteger(index) || !jobs[index])) throw Error("Unknown task.");
  const job = jobs[index];
  if (!stages.includes(status) || status === "done" && job?.status !== "done")
    throw Error("Record a finding to complete a task.");
  if (due !== "" && (typeof due !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
    !Number.isFinite(Date.parse(due)) || offsetDate(due,0) !== due)) throw Error("Choose a valid date.");
  if (typeof action !== "string" || !action.trim() || action.length > 500) throw Error("Give the task a title.");
  if (skill !== "seo-tools-for-agents" && !specialists.has(skill)) throw Error("Choose an installed skill.");
  if (typeof evidence !== "string" || evidence.length > 2000) throw Error("Keep the notes under 2,001 characters.");
  const next = jobs.slice();
  const updated = {...job, action:action.trim(), status, skill, due:due || null,
    evidence:job?.evidence || evidence.trim() || "Planned on " + at.slice(0,10)};
  if (job) next[index] = updated;
  else next.push(updated);
  return next;
}
