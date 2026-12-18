import assert from "node:assert/strict";
import test from "node:test";
import { deriveAttention } from "../src/lib/events/attention.ts";

const baseline = { checked: 8, pairs: 8, pools: 2, scheduled: 8, matches: 8, scored: 8, qualifiers: 0, published: false, correction: false };
test("prioritises tasks across divisions and exposes missing progress", () => {
  const result = deriveAttention([
    { id: "a", name: "Singles", progress: baseline },
    { id: "b", name: "Doubles", progress: { ...baseline, scheduled: 5, scored: 3 } },
    { id: "c", name: "Teams" },
  ]);
  assert.deepEqual(result.tasks.map(t => [t.id, t.count]), [["b:courts", 3], ["b:scores", 5], ["a:publish", 1]]);
  assert.deepEqual(result.unknownDivisionIds, ["c"]);
});
test("does not offer publication when knockout or correction is pending", () => {
  for (const flag of ["awaitingKnockout", "correction"]) {
    const { tasks } = deriveAttention([{ id: "a", name: "Singles", progress: { ...baseline, [flag]: true } }]);
    assert.equal(tasks.some(t => t.kind === "publish"), false);
  }
});
test("published completed division needs no action and explicit court count wins", () => {
  assert.deepEqual(deriveAttention([{ id: "a", name: "Singles", progress: { ...baseline, published: true } }]).tasks, []);
  assert.equal(deriveAttention([{ id: "a", name: "Singles", progress: { ...baseline, scheduled: 8, unscheduled: 2 } }]).tasks[0].count, 2);
});
