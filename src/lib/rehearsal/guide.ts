import type { Conflict, Schedule } from "./schedule.ts";
import type { IssueTarget } from "./session.ts";

export function guideIssueKey(issue:IssueTarget):string {
  if("unplaced" in issue)return `slot:${issue.unplaced.id}`;
  const {a,b,kind,player,rest}=issue.conflict;
  return JSON.stringify([kind,player,...[a.id,b.id].sort(),rest]);
}

// Skipping is a navigation choice. It never changes the schedule or its counts.
export function nextGuideIssue(hard:Conflict[], slots:Schedule["unplaced"], possible:Conflict[], skipped:ReadonlySet<string>):IssueTarget|undefined {
  for(const conflict of hard){
    const issue={conflict};
    if(!skipped.has(guideIssueKey(issue)))return issue;
  }
  for(const unplaced of slots){
    const issue={unplaced};
    if(!skipped.has(guideIssueKey(issue)))return issue;
  }
  for(const conflict of possible){
    const issue={conflict};
    if(!skipped.has(guideIssueKey(issue)))return issue;
  }
}
