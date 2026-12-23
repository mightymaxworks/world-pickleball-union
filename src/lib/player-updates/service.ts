import {isEventId,isEventSlug,parseDraft} from "../events/model.ts";
import {withAcceptanceDisplayCopy,localizedDivisionName,localizedEventField} from "../events/display-copy.ts";
import {isFirstEndToEndAcceptanceEvent} from "../events/tournament-test-event.ts";
import {entriesReady} from "../entries/service.ts";
import {playerCourtUpdates,playerMatchAssignments,publicResultLinks,tournamentRunReady} from "../tournaments/service.ts";
import {projectPlayerUpdates,type AssignedMatch,type EntrySnapshot,type PlayerUpdateFeed} from "./model.ts";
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
 return {version:1,generatedAt:new Date(now).toISOString(),updates:projectPlayerUpdates({entries,assignments:current,changes,results,nowSeconds:Math.floor(now/1000)})};
}
