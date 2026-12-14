import { isSinglesKind, type Division } from "./competition.ts";

export function managedPilotPublishIssues(divisions: readonly Division[]): string[] {
  if (divisions.length !== 1) return ["Keep exactly one singles division for this pilot. Edit your divisions in Event settings."];
  const [division] = divisions;
  if (!isSinglesKind(division.kind)) return ["Choose Open, Women’s or Men’s Singles in Event settings. Doubles and teams aren’t part of this pilot."];
  if (division.format !== "round-robin") return ["Set the draw to Round robin. Knockouts aren’t part of this pilot."];
  return [];
}
