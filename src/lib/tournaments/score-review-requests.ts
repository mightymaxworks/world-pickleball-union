import {createHash,randomUUID} from "node:crypto";
import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {matchBestOf,parseOutcome,type Outcome,type RunState} from "./round-robin.ts";
import {reviewScoreCorrection} from "./score-correction.ts";

type Evidence={previous:Outcome;proposed:Outcome;reason:string;impact:string;affected:string[];affectedLabels:string[];names:[string,string]};
export type ScoreReviewRequest=Evidence&{id:string;match:string;revision:number;publicRevision:number|null;submittedAt:string};
const unavailable=()=>({ok:false as const,status:503,error:"Score review request storage is not ready. Copy the details for the tournament desk."});
const scope="JOIN wpu_studio_events e ON e.id=q.event_id";
const authority=organiserPredicate("e.organisation_id");
const asRequest=(r:Record<string,unknown>):ScoreReviewRequest=>({
  ...(JSON.parse(String(r.detail_json)) as Evidence),id:String(r.id),match:String(r.match_id),
  revision:Number(r.source_revision),publicRevision:r.public_revision==null?null:Number(r.public_revision),submittedAt:String(r.submitted_at)
});

// Only the organizer workspace calls this. Recheck authority at the SQL boundary.
export async function readScoreReviewRequests(account:string,event:string,division:string):Promise<ScoreReviewRequest[]|undefined>{
  const [ready]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE name='wpu_score_review_requests' AND type='table'");
  if(Number(ready?.n)!==1)return undefined;
  return (await queryD1(`SELECT q.id,q.match_id,q.source_revision,q.public_revision,q.detail_json,q.submitted_at
    FROM wpu_score_review_requests q ${scope}
    WHERE q.event_id=? AND q.division_id=? AND ${authority}
    ORDER BY q.submitted_at DESC,q.id DESC LIMIT 100`,[event,division,account])).map(asRequest);
}
export async function submitScoreReviewRequest(account:string,event:string,division:string,revision:number,publicRevision:number|null,state:RunState,command:Record<string,unknown>){
  const [ready]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE name='wpu_score_review_requests' AND type='table'");
  if(Number(ready?.n)!==1)return unavailable();
  const match=state.matches.find(m=>m.id===command.match);
  const reason=typeof command.reason==="string"?command.reason.trim():"";
  if(!match?.outcome||!state.pairs[match.a]||!state.pairs[match.b]||!reason||reason.length>300||command.scoreException!==undefined)
    return {ok:false as const,status:422,error:"Choose a recorded match, enter the proposed score under its current rules and add a reason."};
  const proposed=parseOutcome(command.outcome,matchBestOf(state,match),match.gameRules);
  if(!proposed||JSON.stringify(proposed)===JSON.stringify(match.outcome))
    return {ok:false as const,status:422,error:"Enter a different complete result under the match rules."};
  const impact=reviewScoreCorrection(state,match.id,proposed);
  if(impact.ok)return {ok:false as const,status:422,error:"This correction can be saved through the normal score correction controls."};
  const evidence:Evidence={previous:match.outcome,proposed,reason,impact:impact.message,affected:impact.affected,
    affectedLabels:impact.affectedLabels??[],names:[state.pairs[match.a].label,state.pairs[match.b].label]};
  const digest=createHash("sha256").update(JSON.stringify([proposed,reason])).digest("hex");
  // Atomic insert from the current run: authorization and revision must still be valid.
  // No UPDATE or DELETE against any sporting, ranking, schedule or publication table.
  const [saved]=await queryD1(`INSERT INTO wpu_score_review_requests
    (id,event_id,division_id,match_id,source_revision,public_revision,actor_account_id,proposal_digest,detail_json)
    SELECT ?,x.event_id,x.division_id,?,x.revision,x.public_revision,?,?,?
    FROM wpu_tournament_runs x JOIN wpu_studio_events e ON e.id=x.event_id
    WHERE x.event_id=? AND x.division_id=? AND x.revision=? AND x.public_revision IS ? AND e.published_json IS NOT NULL AND ${authority}
    ON CONFLICT(event_id,division_id,match_id,source_revision,proposal_digest) DO NOTHING
    RETURNING id`,[randomUUID(),match.id,account,digest,JSON.stringify(evidence),event,division,revision,publicRevision,account]);
  if(saved)return {ok:true as const};
  // Identical retries return the original request only while the actor still has access.
  const [existing]=await queryD1(`SELECT q.id FROM wpu_score_review_requests q ${scope}
    WHERE q.event_id=? AND q.division_id=? AND q.match_id=? AND q.source_revision=? AND q.proposal_digest=? AND ${authority}`,
    [event,division,match.id,revision,digest,account]);
  return existing?{ok:true as const}:{ok:false as const,status:409,error:"The division or your access changed. Reload the match before requesting review."};
}
