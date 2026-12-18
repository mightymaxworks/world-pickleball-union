import assert from "node:assert/strict";
import test from "node:test";
import { deriveAttention, deriveCloseoutAttention } from "../src/lib/events/attention.ts";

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

test("event-wide snapshot covers published divisions and leaves unsupported coverage explicit", () => {
  const base = { kind: "singles", total: 8, missingScores: 0, missingCourts: 0, locked: 1 };
  const result = deriveCloseoutAttention([
    { ...base, id: "a", name: "Singles", block: "publish" },
    { ...base, id: "b", name: "Doubles", block: "scores", missingScores: 3, missingCourts: 2 },
    { ...base, id: "c", name: "Teams", kind: "team", block: "unsupported" },
    { ...base, id: "d", name: "Mixed", block: "draw" },
  ]);
  assert.deepEqual(result.tasks.map(t => [t.id, t.count]), [["b:courts", 2], ["d:knockout", 1], ["b:scores", 3], ["a:publish", 1]]);
  assert.deepEqual(result.unknownDivisionIds, ["c"]);
});
test("team fixture scores are counted but individual court counts are not inferred", () => {
  const result = deriveCloseoutAttention([{ id: "t", name: "Teams", kind: "team", total: 4, missingScores: 2, missingCourts: 1, locked: 1, block: "scores" }]);
  assert.deepEqual(result.tasks.map(t => t.kind), ["scores"]);
});
test("correction, unlocked draw and invalid counts cannot offer publication", () => {
  const base = { kind: "singles", total: 8, missingScores: 0, missingCourts: 0, locked: 1 };
  const result = deriveCloseoutAttention([
    { ...base, id: "a", name: "Correction", block: "correction" },
    { ...base, id: "b", name: "Unlocked", block: "roster", locked: 0 },
    { ...base, id: "c", name: "Invalid", block: "publish", missingScores: 9 },
  ]);
  assert.deepEqual(result.tasks.map(t => t.kind), ["correction"]);
  assert.deepEqual(result.unknownDivisionIds, ["b", "c"]);
});
