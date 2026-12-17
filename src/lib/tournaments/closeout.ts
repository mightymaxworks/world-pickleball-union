import { matchReference } from "./match-reference.ts";
import { outcomeText, outcomeWinner, type Outcome, type PublicRun } from "./round-robin.ts";
import type { AwardEdition } from "./sporting-record.ts";

export type CloseoutCorrection={revision:number;recordedAt:string;match:string;reason:string;previous:Outcome;outcome:Outcome};
export type CloseoutPublication={revision:number;recordedAt:string;replaces:number|null;provisional?:AwardEdition};
export type DivisionCloseout={
  schemaVersion:1;
  division:string;
  divisionId?:string;
  eventSlug:string;
  eventDate:string;
  timezone:string;
  entrantKind:"singles"|"doubles";
  liveRevision:number;
  verifiedRevision:number;
  verifiedResults:PublicRun;
  corrections:CloseoutCorrection[];
  publications:CloseoutPublication[];
};

function cell(value:string|number){
  const text=String(value);
  const leading=text.normalize("NFKC").replace(/^[\s\p{Cf}\p{Cc}]+/u,"");
  const safe=/^[=+@-]/u.test(leading)||/^[\p{Cf}\p{Cc}]/u.test(text)?"Text: "+text:text;
  return '"'+safe.replaceAll('"','""')+'"';
}

export function verifiedMatchesCsv(closeout:DivisionCloseout){
  const {division,divisionId,eventSlug,eventDate,timezone,verifiedRevision,verifiedResults}=closeout;
  const includesStartingScores=verifiedResults.matches.some(match=>match.gameRules);
  const rows=verifiedResults.matches.map(match=>[
    division,verifiedRevision,match.id,(match.placement?"Third-place playoff":match.bracketPhase)??(match.stage==="knockout"?"Knockout":match.pool!==undefined?"Pool":"Round robin"),
    match.pool===undefined?"":match.pool+1,match.round,match.date??eventDate,match.time??"",timezone,match.court??"",
    match.startedAt??"",verifiedResults.pairs[match.a]??"",verifiedResults.pairs[match.b]??"",
    match.outcome?outcomeText(match.outcome):"",match.outcome?verifiedResults.pairs[match[outcomeWinner(match.outcome)]]??"":"",
    ...(divisionId?[matchReference(eventSlug,divisionId,match.id)]:[]),
    ...(includesStartingScores?[match.gameRules?.start[0]??"",match.gameRules?.start[1]??"",match.gameRules?.target??""]:[]),
  ]);
  const header="Division,Verified revision,Match,Stage,Pool number,Round,Schedule date,Schedule time,Time zone,Court,Recorded start (UTC),Side A,Side B,Outcome,Winner"+(divisionId?",Match code":"")+(includesStartingScores?",Side A starting score,Side B starting score,Game target":"");
  return "\uFEFF"+[header,...rows.map(row=>row.map(cell).join(","))].join("\r\n")+"\r\n";
}
