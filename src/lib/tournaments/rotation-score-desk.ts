import {rotationRunStandings,rotationRunIssue,type RotationRun} from "./rotation-run.ts";
import type {RotationMatchCommand} from "./rotation-live-transition.ts";
import type {CourtBooking} from "../scheduling/shared-courts.ts";

const invalid=(reason:string)=>({status:"invalid" as const,reason});
const statusOf=(status:string)=>status==="planned"?"scheduled":status==="started"?"playing":"complete";
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const points=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=999;
/** Strict HTTP input shape. A configured match's actual score rules are
 * validated again by the revisioned run engine; no caller timestamps. */
export function parseRotationScoreCommand(raw:unknown):RotationMatchCommand|undefined{
 if(!record(raw)||typeof raw.fixture!=="string"||!/^R[1-9]\d{0,2}-M[1-9]\d?$/.test(raw.fixture))return;
 if(raw.action==="start"&&Object.keys(raw).every(k=>["action","fixture"].includes(k)))return {action:"start",fixture:raw.fixture};
 if(raw.action!=="score"&&raw.action!=="correct")return;
 if(Object.keys(raw).some(k=>!["action","fixture","outcome",...(raw.action==="correct"?["reason"]:[])].includes(k)))return;
 const outcome=raw.outcome;
 if(!record(outcome))return;
 if(outcome.kind==="score"){
   if(Object.keys(outcome).some(k=>!["kind","a","b"].includes(k))||!points(outcome.a)||!points(outcome.b))return;
 }else if(outcome.kind==="series"){
   if(Object.keys(outcome).some(k=>!["kind","games"].includes(k))||!Array.isArray(outcome.games)||!outcome.games.length||outcome.games.length>5||
      outcome.games.some(g=>!Array.isArray(g)||g.length!==2||!g.every(points)))return;
 }else return;
 if(raw.action==="correct"){
   if(typeof raw.reason!=="string"||!raw.reason.trim()||raw.reason.trim().length>200)return;
   return {action:"correct",fixture:raw.fixture,outcome,reason:raw.reason.trim()};
 }
 return {action:"score",fixture:raw.fixture,outcome};
}
/** Deliberately private presentation: labels and sporting results only.
 * No roster IDs, DOB, contact details, Passport/person keys or audit actors. */
export function projectReservedRotationDesk(run:RotationRun,raw:string,division:string,bookings:CourtBooking[],allocationRevision:number){
 if(rotationRunIssue(run))return invalid("The rotation is invalid.");
 let entries:unknown;try{entries=JSON.parse(raw);}catch{return invalid("The player list is invalid.");}
 if(!Array.isArray(entries))return invalid("The player list is invalid.");
 const labels=new Map<string,string>();
 for(const e of entries){
   const player=e?.players?.[0];
   if(typeof player?.key!=="string"||labels.has(player.key))return invalid("The player list is invalid.");
   const name=typeof e.label==="string"&&e.label.trim()?e.label:typeof player.name==="string"&&player.name.trim()?player.name:"Player "+(labels.size+1);
   labels.set(player.key,name);
 }
 if(labels.size!==run.players.length||run.players.some(id=>!labels.has(id)))return invalid("The player list changed.");
 const fixtures=run.rounds.flatMap(r=>r.matches);
 const byId=new Map(bookings.map(b=>[b.id,b]));
 if(bookings.length!==fixtures.length||byId.size!==fixtures.length||fixtures.some(m=>{
   const b=byId.get(m.id);return !b||b.division!==division||b.status!==statusOf(m.status)|| (b.status==="complete"?!b.finishedAt:!!b.finishedAt);
 }))return invalid("The court reservations and scores differ.");
 const standings=rotationRunStandings(run);
 if(standings.status!=="ready")return standings;
 return {status:"ready" as const,runRevision:run.revision,allocationRevision,scoring:run.scoring,tieBreaks:run.tieBreaks,
   canRelease:fixtures.every(m=>m.status==="planned"),scoredMatches:standings.scoredMatches,totalMatches:standings.totalMatches,
   rounds:run.rounds.map(r=>({number:r.number,resting:r.resting.map(id=>labels.get(id)!),matches:r.matches.map(m=>{
     const b=byId.get(m.id)!;
     return {id:m.id,sideA:m.sideA.map(id=>labels.get(id)!),sideB:m.sideB.map(id=>labels.get(id)!),status:m.status,games:m.games,
       court:b.court,date:b.date,start:b.start};
   })})),
   standings:standings.standings.map(({player,...stats})=>({...stats,name:labels.get(player)!}))};
}
export type ReservedRotationDesk=Extract<ReturnType<typeof projectReservedRotationDesk>,{status:"ready"}>;
