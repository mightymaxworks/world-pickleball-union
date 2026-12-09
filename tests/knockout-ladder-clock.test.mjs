import assert from "node:assert/strict";
import { test } from "node:test";
import { ladderTiming } from "../src/lib/tournaments/ladder-clock.ts";

test("proposed times stay in venue wall time, actual start uses venue timezone and date rollover",()=>{
  const timing=ladderTiming({date:"2026-12-09",time:"23:50",court:"Centre Court",startedAt:"2026-12-09T16:03:00.000Z"},"Asia/Shanghai");
  assert.equal(timing.proposed.value,"2026-12-09T23:50");
  assert.match(timing.proposed.label,/9 Dec.*23:50/);
  assert.equal(timing.actual.value,"2026-12-09T16:03:00.000Z");
  assert.match(timing.actual.label,/10 Dec.*00:03/);
  assert.equal(timing.court,"Centre Court");
});

test("missing actual start is never inferred from the scheduled time, and unset slots remain unset",()=>{
  assert.equal(ladderTiming({date:"2026-12-09",time:"09:30",court:"Court 2"},"Asia/Shanghai").actual,undefined);
  assert.deepEqual(ladderTiming({date:"2026-12-09",startedAt:"invalid"},"Asia/Shanghai"),{court:undefined,proposed:undefined,actual:undefined});
});
