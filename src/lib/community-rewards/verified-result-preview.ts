import {createHash} from "node:crypto";
import {isEventId} from "../events/model.ts";
import {isAcceptanceEvent} from "../events/tournament-test-event.ts";
import type {EventCloseout} from "../tournaments/event-closeout.ts";
import {outcomeGames,gamesWon,type PublicRun} from "../tournaments/round-robin.ts";
import {competitionLevels,parseCommunityPolicy,type CompetitionLevel,type CommunityPolicy} from "./policy.ts";
import {previewCommunityCompetition} from "./preview.ts";

// This is a pure internal read-only adapter, not an HTTP handler, authentication
// boundary or issuance service. All inputs must eventually be assembled server-side
// from the same authorised D1 snapshot: assignment, closeout, locked roster,
// current published results and verified Passport identity links.
type Identity={personId:string;activeVerified:boolean};
type Source={
  event:{id:string;organisationId:string;publication:number;excluded:boolean};
  assignment:{eventId:string;organisationId:string;policyVersion:number;policyDigest:string;level:CompetitionLevel};
  closeout:EventCloseout;
  closeoutSnapshot:{eventId:string;publication:number};
  division:{id:string;liveRevision:number;verifiedRevision:number;result:PublicRun;
    lockedEntries:{entryId:string;players:Identity[]}[]};
  policy:CommunityPolicy;
};
const protectedIds=new Set(["6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7","efe4f8c4-dbef-4cef-9dcb-8b04e924d732"]);
const validId=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9:_-]{1,128}$/.test(x);
const blocked=(reason:string)=>({status:"blocked" as const,reason,releaseEligible:false as const});
const singleKinds=new Set(["singles","mens-singles","womens-singles"]);
const doubleKinds=new Set(["doubles","mens-doubles","womens-doubles","mixed"]);

export function previewVerifiedRoundRobin(source:Source){
  const {event,assignment,closeout,closeoutSnapshot,division,policy}=source;
  if(!isEventId(event.id)||event.id!==event.id.toLowerCase()||protectedIds.has(event.id)||isAcceptanceEvent(event.id)||event.excluded!==false)
    return blocked("Protected or acceptance event; no community award preview.");
  if(!validId(event.organisationId)||assignment.eventId!==event.id||assignment.organisationId!==event.organisationId||
     !Number.isSafeInteger(event.publication)||event.publication<1)
    return blocked("No matching programme event assignment.");
  const rules=parseCommunityPolicy(policy);
  if(!rules||assignment.policyVersion!==rules.version||assignment.policyDigest!==createHash("sha256").update(JSON.stringify(rules)).digest("hex")||!competitionLevels.includes(assignment.level)||
     rules.levels[assignment.level].maxScoredWins===null)
    return blocked("Attach the unchanged rules edition and resolve its win cap.");
  const d=closeout.divisions[0],receipt=closeout.receipt,verified=receipt?.divisions[0];
  if(closeoutSnapshot.eventId!==event.id||closeoutSnapshot.publication!==event.publication||closeout.status!=="closed"||closeout.eventBlock!==null||!receipt||!Number.isSafeInteger(receipt.edition)||
     receipt.edition<1||closeout.divisions.length!==1||receipt.divisions.length!==1||!d||!verified||
     d.block!==null||d.locked!==1||d.registered!==1||d.missingScores!==0||d.missingCourts!==0||d.id!==division.id||verified.id!==division.id||
     d.liveRevision!==division.liveRevision||d.verifiedRevision!==division.verifiedRevision||
     verified.verifiedRevision!==division.verifiedRevision||division.liveRevision!==division.verifiedRevision||
     !Number.isSafeInteger(division.verifiedRevision)||division.verifiedRevision<1)
    return blocked("A current event sign-off and exact verified division revision are required.");
  const card=singleKinds.has(d.kind)?1:doubleKinds.has(d.kind)?2:0;
  const {result,lockedEntries}=division;
  if(!card||d.format!=="round-robin"||result.bracket||result.pools||result.final||result.format||
     (card===1)!==(result.entrantKind==="singles"))
    return blocked("Team, rotation, knockout and mixed-division policies need separate review.");
  if(!Array.isArray(lockedEntries)||lockedEntries.length!==result.pairs.length||lockedEntries.length<3||
     lockedEntries.length>16||result.matches.length!==d.total||
     result.matches.length!==lockedEntries.length*(lockedEntries.length-1)/2)
    return blocked("The locked roster and complete round-robin snapshot do not match.");
  const people=new Set<string>(),entries=new Set<string>();
  for(const e of lockedEntries){
    if(!validId(e.entryId)||entries.has(e.entryId)||!Array.isArray(e.players)||e.players.length!==card)
      return blocked("Locked entrant identity is incomplete.");
    entries.add(e.entryId);
    for(const p of e.players){
      if(!validId(p.personId)||p.activeVerified!==true||people.has(p.personId))
        return blocked("Every participant needs a distinct verified Passport identity.");
      people.add(p.personId);
    }
  }
  const matches:Parameters<typeof previewCommunityCompetition>[0]["matches"][number][]=[];
  const pairings=new Set<string>(),matchIds=new Set<string>();
  const wins=lockedEntries.map(()=>0),played=lockedEntries.map(()=>0);
  for(const m of result.matches){
    const key=[m.a,m.b].sort((a,b)=>a-b).join(":");
    if(!validId(m.id)||matchIds.has(m.id)||pairings.has(key)||m.a===m.b||!Number.isInteger(m.a)||!Number.isInteger(m.b)||
       !lockedEntries[m.a]||!lockedEntries[m.b]||m.stage||m.pool!==undefined||!m.outcome||m.outcome.kind==="walkover")
      return blocked("Missing, duplicated or walkover matches need review.");
    const games=outcomeGames(m.outcome);
    if(!games.length||games.some(g=>g.length!==2||g[0]===g[1]||g.some(x=>!Number.isInteger(x)||x<0||x>99)))
      return blocked("A verified match contains an unsupported score.");
    const [a,b]=gamesWon(games);
    if(a===b)return blocked("A verified match is tied.");
    matchIds.add(m.id);pairings.add(key);played[m.a]++;played[m.b]++;wins[a>b?m.a:m.b]++;
    matches.push({id:m.id,left:lockedEntries[m.a].players.map(p=>p.personId),right:lockedEntries[m.b].players.map(p=>p.personId),result:a>b?"left":"right"});
  }
  const placements=new Map<number,number>(),podium=new Set<number>();
  if(result.standings.length!==lockedEntries.length)return blocked("Verified standings are incomplete.");
  for(const row of result.standings){
    if(!Number.isInteger(row.pair)||!lockedEntries[row.pair]||placements.has(row.pair)||
       !Number.isInteger(row.place)||row.place<1||row.place>lockedEntries.length||
       row.wins!==wins[row.pair]||row.losses!==played[row.pair]-wins[row.pair])
      return blocked("Verified standings do not match the match results.");
    if(row.place<=3){
      if(podium.has(row.place))return blocked("A tied podium needs an approved award policy.");
      podium.add(row.place);
    }
    placements.set(row.pair,row.place);
  }
  if(podium.size!==3)return blocked("A complete, untied podium is required.");
  const players=lockedEntries.flatMap((e,i)=>e.players.map(p=>{
    const place=placements.get(i)!;
    return {id:p.personId,attended:true,...(place<=3?{placement:place as 1|2|3}:{})};
  }));
  const calculation=previewCommunityCompetition({mode:"fictional-preview",level:assignment.level,policy:rules,players,matches});
  if(calculation.status!=="preview")return blocked(calculation.reason);
  return {status:"preview" as const,releaseEligible:false as const,rows:calculation.rows,
    source:{eventId:event.id,publication:event.publication,divisionId:division.id,verifiedRevision:division.verifiedRevision,
      receiptEdition:receipt.edition,policyVersion:rules.version}};
}
