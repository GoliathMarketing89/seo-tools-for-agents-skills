import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {queueRevision, recordOutcome, taskSkill} from "../skills/seo-tools-for-agents/scripts/work-queue.mjs";

test("a dated outcome preserves old evidence, adds its follow-up once, and rejects stale changes", () => {
  const jobs = [{status:"done",action:"Read report",evidence:"Original"}, {status:"open",action:"Verify event",evidence:"Observed"}];
  const input = {index:1, revision:queueRevision(jobs), finding:"Confirmed in a controlled run", status:"done", nextTask:"Review completions next week"};
  const updated = recordOutcome(jobs,input,"2026-12-08");
  assert.deepEqual(updated[0],jobs[0]);
  assert.equal(updated[1].evidence,"Observed");
  assert.deepEqual(updated[1].findings,[{at:"2026-12-08",text:input.finding}]);
  assert.equal(updated[2].action,input.nextTask);
  assert.equal(updated[2].status,"open");
  assert.throws(()=>recordOutcome(updated,input,"2026-12-09"),/queue changed/);
  assert.throws(()=>recordOutcome(jobs,{...input,finding:" "},"2026-12-09"),/finding/);
});

test("queued jobs route to an installed specialist and older jobs can use onboarding", () => {
  const catalog = JSON.parse(readFileSync(new URL("../catalog.json", import.meta.url), "utf8"));
  for (const {id} of catalog.skills.filter(skill => skill.id !== "seo-tools-for-agents")) {
    assert.equal(taskSkill({skill: id, query: "local business"}), id);
    assert.ok(readFileSync(new URL(`../skills/${id}/SKILL.md`, import.meta.url), "utf8").includes(`name: ${id}`));
  }
  assert.equal(taskSkill({check: "ga4-events"}), "seo-performance-report");
  assert.equal(taskSkill({query: "boiler repair"}), "seo-keyword-research");
  assert.equal(taskSkill({skill: "missing"}), "seo-tools-for-agents");
  assert.equal(taskSkill({}), "seo-tools-for-agents");
});
