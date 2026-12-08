import test from "node:test";
import assert from "node:assert/strict";
import {queueRevision, recordOutcome} from "../skills/seo-tools-for-agents/scripts/work-queue.mjs";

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
