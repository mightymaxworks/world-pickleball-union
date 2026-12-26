import {isEventId,isEventSlug,parseDraft} from "../events/model.ts";
import {withAcceptanceDisplayCopy,localizedDivisionName,localizedEventField} from "../events/display-copy.ts";
import {isFirstEndToEndAcceptanceEvent} from "../events/tournament-test-event.ts";
import {entriesReady} from "../entries/service.ts";
import {playerCourtUpdates,playerMatchAssignments,publicResultLinks,tournamentRunReady} from "../tournaments/service.ts";
import {getPublicEvent} from "../events/service.ts";
import {playerTeamSchedules} from "./team-source.ts";
import {teamPlayerUpdate} from "./team-model.ts";
import {combinePlayerUpdates,projectPlayerUpdates,type AssignedMatch,type EntrySnapshot,type PlayerUpdateFeed,type PlayerUpdate} from "./model.ts";
import {playerUpdateSource} from "./source.ts";

export async function readPlayerUpdates(account:string):Promise<PlayerUpdateFeed>{
 if(!await entriesReady())throw Error("entries unavailable");
 const rows=await playerUpdateSource(account),entries:EntrySnapshot[]=[];
 for(const row of rows){
  if(!isEventSlug(row.slug)||!isEventId(row.division_id))continue;
  const saved=parseDraft(JSON.parse(String(row.published_json))?.programme);
  if(!saved)throw Error("published event unavailable");
  const draft=withAcceptanceDisplayCopy(saved,isFirstEndToEndAcceptanceEvent(String(row.event_id)));
  const division=draft.divisions.find(d=>d.id===row.division_id);
  if(!division)continue;
  const name=division.name;
  entries.push({id:String(row.id),slug:row.slug,divisionId:row.division_id,
   event:{en:localizedEventField(draft,"title","en"),"zh-Hans":localizedEventField(draft,"title","zh-Hans")},
   division:{en:localizedDivisionName(name,"en",draft.displayCopy,division.id),"zh-Hans":localizedDivisionName(name,"zh-Hans",draft.displayCopy,division.id)},
   date:String(row.event_date),timezone:String(row.time_zone),status:String(row.status),
   holdUntil:row.hold_until===null?null:Number(row.hold_until),canPay:row.can_pay===1});
 }
 const confirmed=entries.filter(e=>e.status==="confirmed");
 if(confirmed.length&&!await tournamentRunReady())throw Error("fixtures unavailable");
 const ids=confirmed.map(e=>e.id);
 // Reuse publication- and ownership-fenced sources; do not return their
 // underlying run JSON, participant identities or unpublished match codes.
 const [assignments,changes,results]=await Promise.all([
  playerMatchAssignments(account,ids),playerCourtUpdates(account,ids),
  publicResultLinks(confirmed.map(e=>({eventSlug:e.slug,divisionId:e.divisionId})))
 ]);
 const current=new Map<string,AssignedMatch>();
 for(const [id,m] of assignments)if("time" in m)current.set(id,{date:m.day,time:m.time,court:m.court,timezone:m.timezone,active:m.status==="in-play"});
 const now=Date.now();
 const native=projectPlayerUpdates({entries,assignments:current,changes,results,nowSeconds:Math.floor(now/1000)});
 let team:PlayerUpdate[]=[],teamUnavailable: true|undefined;
 try{
  for(const schedule of await playerTeamSchedules(account)){
   const published=await getPublicEvent(schedule.slug);
   if(!published?.testEvent)continue;
   const programme=published.programme,divisions=programme.divisions.filter(d=>d.kind==="team");
   if(divisions.length!==1||programme.title!==schedule.title||programme.timezone!==schedule.timezone||schedule.rows.some(r=>r.division!==divisions[0].name))continue;
   const d=divisions[0];
   const card=teamPlayerUpdate({slug:schedule.slug,divisionId:d.id,timezone:schedule.timezone,
    event:{en:localizedEventField(programme,"title","en"),"zh-Hans":localizedEventField(programme,"title","zh-Hans")},
    division:{en:localizedDivisionName(d.name,"en",programme.displayCopy,d.id),"zh-Hans":localizedDivisionName(d.name,"zh-Hans",programme.displayCopy,d.id)},rows:schedule.rows},now);
   if(card)team.push(card);
  }
 }catch{team=[];teamUnavailable=true;}
 return {version:1,generatedAt:new Date(now).toISOString(),updates:combinePlayerUpdates(native,team),...(teamUnavailable?{teamUnavailable}:{})};
}
