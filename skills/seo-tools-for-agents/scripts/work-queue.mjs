import { createHash } from "node:crypto";

const specialists = new Set([
  "seo-technical-audit", "seo-keyword-research", "seo-content-planning",
  "seo-performance-report", "seo-ai-visibility",
]);

export function taskSkill(job) {
  if (specialists.has(job.skill)) return job.skill;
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
  if (!["open","needs approval","done"].includes(status)) throw Error("Choose a task status.");
  if (typeof finding !== "string" || !finding.trim() || finding.length > 2000) throw Error("Enter a finding of up to 2,000 characters.");
  if (typeof nextTask !== "string" || nextTask.trim().length > 240) throw Error("Keep the follow-up task under 241 characters.");
  const updated = jobs.slice();
  const job = jobs[index];
  updated[index] = {...job, status, findings:[...(job.findings || []), {at, text:finding.trim()}]};
  if (nextTask.trim()) updated.push({status:"open",action:nextTask.trim(),evidence:finding.trim()});
  return updated;
}
