export type DraftAction="setup"|"venue"|"entries"|"draw"|"courts"|"rehearse";
export type DraftFacts={issue?:string;dirty:boolean;venueSaved?:boolean;entriesStarted?:boolean};

// Only recommend private actions. Publication is a separate, deliberate decision.
export function draftPreparation(facts:DraftFacts):DraftAction {
  if(facts.issue||facts.dirty)return "setup";
  if(facts.venueSaved===false)return "venue";
  if(facts.entriesStarted===false)return "entries";
  // A failed or pending read is never interpreted as a completed step.
  return "courts";
}
