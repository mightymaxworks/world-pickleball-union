import {createHash} from "node:crypto";
import {isSourceMarker} from "../scheduling/participant-overlap.ts";
import type {RotationSchedulePlayer} from "./rotation-court-preview.ts";

const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=100&&v.trim()===v&&!isSourceMarker(v);
// Only persisted organiser entries, one player each. Linked identities share
// the same identity namespace as organiser keys, even across different entries.
// No names, DOB, gender, email or Passport codes leave this private adapter.
export function parseRotationRoster(raw:unknown,capacity:unknown) {
 if(typeof raw!=="string"||raw.length>750000||typeof capacity!=="number"||!Number.isInteger(capacity)||capacity<4||capacity>48)return;
 let entries:unknown;
 try{entries=JSON.parse(raw);}catch{return;}
 if(!Array.isArray(entries)||entries.length<4||entries.length>capacity)return;
 const allKeys=new Set<string>(),entryIds=new Set<string>(),players:RotationSchedulePlayer[]=[];
 for(const entry of entries){
  if(!object(entry)||!id(entry.id)||entryIds.has(entry.id)||!Array.isArray(entry.players)||entry.players.length!==1)return;
  entryIds.add(entry.id);
  const p=entry.players[0];
  if(!object(p)||!id(p.key)||p.fromPassport!==undefined&&p.fromPassport!==true)return;
  let person:string|undefined;
  if(p.passport!==undefined){
   if(!object(p.passport)||!id(p.passport.person))return;
   person=p.passport.person;
  }
  if(p.fromPassport&&!person)return;
  const keys=new Set([p.key,...(person?[person]:[])]);
  if([...keys].some(k=>allKeys.has(k)))return;
  keys.forEach(k=>allKeys.add(k));
  players.push({id:p.key,source:"organiser",key:p.key,...(person?{person}:{})});
 }
 // Stable fixture generation regardless of locale or insertion order.
 players.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {players,digest:createHash("sha256").update(raw).digest("hex")};
}
