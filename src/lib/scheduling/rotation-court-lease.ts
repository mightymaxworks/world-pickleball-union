import {queryD1} from "../supporters-db.ts";
import {isSourceMarker} from "./participant-overlap.ts";
import {sharedCourtIssue,officialBookingIssue,moveRecoveryIssue,startRecoveryIssue,type CourtBooking} from "./shared-courts.ts";

export type RotationCourtLease={enabled:boolean;guard:string;bookings:CourtBooking[]};
export const rotationCourtGuardSQL=(event:string)=>`(SELECT json_group_array(json_array(division_id,revision,active)) FROM
 (SELECT division_id,revision,active FROM wpu_rotation_active_allocations WHERE event_id=${event} ORDER BY division_id))`;
export const rotationCourtCondition=(lease:RotationCourtLease,event:string)=>lease.enabled?`AND ${rotationCourtGuardSQL(event)}=?`:"";
export const rotationCourtParameters=(lease:RotationCourtLease)=>lease.enabled?[lease.guard]:[];
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const text=(v:unknown,max=128):v is string=>typeof v==="string"&&v.length>0&&v.length<=max&&v.trim()===v;
const int=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>=min&&v<=max;
const day=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function parseRotationActiveBookings(raw:unknown,division:string):CourtBooking[]{
 if(typeof raw!=="string"||raw.length>750000)throw Error("Invalid rotation allocation");
 const items:unknown=JSON.parse(raw);
 if(!Array.isArray(items)||!items.length||items.length>768)throw Error("Invalid rotation allocation");
 const seen=new Set<string>();
 return items.map(x=>{
   if(!record(x)||x.division!==division||!text(x.id)||!/^R\d+-M\d+$/.test(x.id)||seen.has(x.id)||
     !day(x.date)||!text(x.court,40)||!text(x.courtId,48)||!int(x.start,0,1439)||!int(x.minutes,5,120)||x.start+x.minutes>1440||
     !int(x.rest,0,240)||!Array.isArray(x.players)||x.players.length<4||x.players.length>12||
     x.players.some(p=>!text(p))||new Set(x.players.filter(p=>!isSourceMarker(p))).size<4||
     !["scheduled","playing","complete"].includes(String(x.status)))throw Error("Invalid rotation fixture allocation");
   if(x.official!==undefined&&(!record(x.official)||!text(x.official.account)||!text(x.official.person)))throw Error("Invalid rotation official");
   if(x.finishedAt!==undefined&&(!text(x.finishedAt)||!Number.isFinite(Date.parse(x.finishedAt))))throw Error("Invalid rotation finish time");
   if(x.status==="complete"&&!x.finishedAt)throw Error("Missing rotation finish time");
   seen.add(x.id);
   return {id:x.id,division,date:x.date,court:x.court,courtId:x.courtId,start:x.start,minutes:x.minutes,rest:x.rest,
     players:x.players as string[],status:x.status as CourtBooking["status"],...(x.finishedAt?{finishedAt:x.finishedAt as string}:{}),
     ...(x.official?{official:x.official as CourtBooking["official"]}:{})};
 });
}
// Legacy schemas are intentionally a no-op. Once the additive table exists,
// even an empty event takes a lease so a concurrent first activation is seen.
export async function readRotationCourtLease(event:string):Promise<RotationCourtLease>{
 const [schema]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='wpu_rotation_active_allocations'");
 if(schema?.ready!==1)return {enabled:false,guard:"[]",bookings:[]};
 const rows=await queryD1("SELECT division_id,revision,active,booking_json FROM wpu_rotation_active_allocations WHERE event_id=? ORDER BY division_id",[event]);
 const bookings=rows.flatMap(r=>r.active===1?parseRotationActiveBookings(r.booking_json,String(r.division_id)):[]);
 return {enabled:true,guard:JSON.stringify(rows.map(r=>[r.division_id,r.revision,r.active])),bookings};
}
export function rotationCourtIssue(changed:CourtBooking[],lease:RotationCourtLease,timezone:string,starting=false,now?:string){
 if(!lease.bookings.length)return;
 if(starting&&now){const issue=changed.map(b=>startRecoveryIssue(b,lease.bookings,now)).find(Boolean);if(issue)return issue;}
 return sharedCourtIssue(changed,lease.bookings,false)??officialBookingIssue(changed,[...changed,...lease.bookings])??moveRecoveryIssue(changed,lease.bookings,timezone);
}
