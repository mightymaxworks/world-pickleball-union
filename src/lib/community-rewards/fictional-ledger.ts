import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {parseCommunityPolicy} from "./policy.ts";
import {reconcileFictionalAwards,type PreviewReceipt} from "./award-reconciliation.ts";
import type {previewCommunityCompetition} from "./preview.ts";

type Evidence=Omit<Parameters<typeof previewCommunityCompetition>[0],"policy">;
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
const fictional=(v:unknown):v is string=>id(v)&&v.startsWith("fictional:")&&v.length>10;
const digest=(v:unknown)=>v===null||typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const predicate=organiserPredicate("p.organisation_id");
const unavailable={status:"unavailable" as const,reason:"The fictional ledger or organiser access is unavailable.",releaseEligible:false as const};
const invalid={status:"invalid" as const,reason:"Use a fictional event and fictional player identifiers.",releaseEligible:false as const};
const conflict={status:"conflict" as const,reason:"The current receipt changed. Reload before recording.",releaseEligible:false as const};
async function ready(){
 const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE (type='table' AND name='wpu_community_reward_fictional_receipts') OR (type='trigger' AND name IN ('wpu_reward_fictional_receipt_chain','wpu_reward_fictional_receipt_immutable','wpu_reward_fictional_receipt_no_delete'))");
 return r?.n===4;
}
async function source(account:string,season:string,event:string){
 const [row]=await queryD1(`SELECT s.programme_id,s.policy_version,v.policy_json,
  (SELECT r.receipt_json FROM wpu_community_reward_fictional_receipts r
    WHERE r.season_id=s.id AND r.event_key=? ORDER BY r.edition DESC LIMIT 1) AS previous
 FROM wpu_community_reward_season_drafts s JOIN wpu_community_reward_programmes p ON p.id=s.programme_id
 JOIN wpu_community_reward_policy_editions v ON v.programme_id=s.programme_id AND v.version=s.policy_version
 WHERE s.id=? AND ${predicate}`,[event,season,account]);
 if(!row)return;
 const policy=parseCommunityPolicy(JSON.parse(String(row.policy_json)));
 if(!policy||policy.version!==row.policy_version)return;
 return {scope:{programme:String(row.programme_id),season,event},policy,previous:row.previous?JSON.parse(String(row.previous)) as PreviewReceipt:null};
}
// Internal synthetic-only service. Caller cannot supply the policy or previous receipt.
// Never use a real event ID, Passport identifier, production wallet, or ranking.
export async function recordFictionalAwards(account:string,season:string,event:string,evidence:Evidence,expectedDigest:string|null,reason=""){
 if(!id(account)||!id(season)||!fictional(event)||!digest(expectedDigest)||!evidence||evidence.mode!=="fictional-preview"||
  !Array.isArray(evidence.players)||!evidence.players.every(p=>p&&fictional(p.id)))return invalid;
 if(!await ready())return unavailable;
 const current=await source(account,season,event);
 if(!current)return unavailable;
 const {scope,policy,previous}=current;
 const input={mode:evidence.mode,level:evidence.level,players:evidence.players,matches:evidence.matches,policy};
 // An exact retry after a lost response returns the existing receipt. A stale
 // different source cannot advance the chain.
 if(expectedDigest!==(previous?.digest??null)){
   if(previous&&expectedDigest===previous.previousDigest){
     const replay=reconcileFictionalAwards(scope,input,previous,previous.digest,reason);
     if(replay.status==="unchanged")return replay;
   }
   return conflict;
 }
 const proposal=reconcileFictionalAwards(scope,input,previous,expectedDigest,reason);
 if(proposal.status!=="preview")return proposal;
 const r=proposal.receipt;
 const receipt=JSON.stringify(r);
 if(new TextEncoder().encode(receipt).length>500000)return invalid;
 // Recheck organiser scope, pinned rules and exact current digest inside the write.
 // The chain trigger independently rejects a stale or fabricated edition number.
 try{
  const [saved]=await queryD1(`INSERT INTO wpu_community_reward_fictional_receipts
   (season_id,event_key,edition,policy_version,digest,previous_digest,receipt_json,actor_account_id)
  SELECT s.id,?,?,?,?,?,?,? FROM wpu_community_reward_season_drafts s
  JOIN wpu_community_reward_programmes p ON p.id=s.programme_id
  WHERE s.id=? AND s.policy_version=? AND ${predicate}
   AND (SELECT r.digest FROM wpu_community_reward_fictional_receipts r WHERE r.season_id=s.id AND r.event_key=? ORDER BY r.edition DESC LIMIT 1) IS ?
  RETURNING digest`,[event,r.edition,r.policyVersion,r.digest,r.previousDigest,receipt,account,season,r.policyVersion,account,event,expectedDigest]);
  if(saved)return proposal;
 }catch(error){
  if(!(error instanceof Error)||!/(invalid fictional award chain|UNIQUE constraint failed)/i.test(error.message))throw error;
 }
 const latest=await source(account,season,event);
 if(!latest)return unavailable;
 if(latest.previous?.digest===r.digest)return {status:"unchanged" as const,receipt:latest.previous};
 return conflict;
}
export async function fictionalSeasonStandings(account:string,season:string){
 if(!id(account)||!id(season)||!await ready())return undefined;
 const [scope]=await queryD1(`SELECT s.id FROM wpu_community_reward_season_drafts s JOIN wpu_community_reward_programmes p ON p.id=s.programme_id WHERE s.id=? AND ${predicate}`,[season,account]);
 if(!scope)return;
 const rows=await queryD1(`SELECT json_extract(a.value,'$.playerId') playerId,
  sum(json_extract(a.value,'$.seasonPoints')) seasonPoints,sum(json_extract(a.value,'$.walletPoints')) walletPoints
  FROM wpu_community_reward_fictional_receipts r JOIN wpu_community_reward_season_drafts s ON s.id=r.season_id
  JOIN wpu_community_reward_programmes p ON p.id=s.programme_id, json_each(r.receipt_json,'$.awards') a
  WHERE s.id=? AND ${predicate} AND NOT EXISTS(SELECT 1 FROM wpu_community_reward_fictional_receipts newer
   WHERE newer.season_id=r.season_id AND newer.event_key=r.event_key AND newer.edition>r.edition)
  GROUP BY playerId ORDER BY seasonPoints DESC,playerId`,[season,account]);
 return {rows,releaseEligible:false as const};
}
