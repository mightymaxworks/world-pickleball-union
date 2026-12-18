import type { LiveProgress } from "./workspace.ts";

export type AttentionDivision = { id: string; name: string; progress?: LiveProgress };
export type AttentionKind = "courts" | "knockout" | "scores" | "correction" | "publish";
export type AttentionTask = {
  id: string;
  divisionId: string;
  divisionName: string;
  kind: AttentionKind;
  count: number;
  priority: number;
};
export type AttentionSnapshot = { tasks: AttentionTask[]; unknownDivisionIds: string[] };

/** Derive tasks from current authoritative progress; never persist or mutate match data.
 * Unknown progress is explicit, not equivalent to a completed division.
 * This foundation covers only the signals supplied by LiveProgress.
 */
export function deriveAttention(divisions: readonly AttentionDivision[]): AttentionSnapshot {
  const tasks: AttentionTask[] = [];
  const unknownDivisionIds: string[] = [];
  for (const division of divisions) {
    const p = division.progress;
    if (!p) { unknownDivisionIds.push(division.id); continue; }
    const add = (kind: AttentionKind, count: number, priority: number) => {
      if (count > 0) tasks.push({ id: division.id + ":" + kind, divisionId: division.id,
        divisionName: division.name, kind, count, priority });
    };
    add("courts", Math.max(0, p.unscheduled ?? p.matches - p.scheduled), 10);
    if (p.awaitingKnockout) add("knockout", 1, 20);
    if (p.matches > 0) add("scores", Math.max(0, p.matches - p.scored), 30);
    if (p.correction) add("correction", 1, 15);
    if (!p.published && !p.correction && !p.awaitingKnockout && p.matches > 0 && p.scored === p.matches)
      add("publish", 1, 40);
  }
  tasks.sort((a, b) => a.priority - b.priority || a.divisionId.localeCompare(b.divisionId) || a.kind.localeCompare(b.kind));
  return { tasks, unknownDivisionIds };
}
