// Offline interoperability contract rehearsal only. Not an MCP endpoint or credential.
import {createHash} from "node:crypto";
export const SOURCE=Object.freeze({application:"wpu",environment:"development",instanceId:"waypoint-standalone-fictional"});
export const CONTRACT=Object.freeze({id:"wpu-public-events",version:1});
const extra=(value,keys)=>!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k));
const hash=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const fail=()=>{throw Error("Invalid fictional public schedule contract");};
function isoDay(x){if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;try{return new Date(x).toISOString().slice(0,10)===x;}catch{return false;}}
function isoTime(x){if(typeof x!=="string")return false;try{return new Date(x).toISOString()===x;}catch{return false;}}
function zone(x){if(typeof x!=="string"||x.length>80)return false;try{new Intl.DateTimeFormat("en",{timeZone:x});return true;}catch{return false;}}
export function makeScheduleEnvelope(fixture){
 // The fake fixture namespace intentionally cannot be a real event UUID or slug.
 if(extra(fixture,fixture?.published===true?["eventRef","revision","published","date","timezone","matchCount","occurredAt"]:["eventRef","revision","published","occurredAt"]))fail();
 const {eventRef,revision,published,occurredAt}=fixture;
 if(typeof eventRef!=="string"||!/^fixture-[a-z0-9]{8,32}$/.test(eventRef)||!Number.isSafeInteger(revision)||revision<1||typeof published!=="boolean"||!isoTime(occurredAt))fail();
 if(published&&(!isoDay(fixture.date)||!zone(fixture.timezone)||!Number.isSafeInteger(fixture.matchCount)||fixture.matchCount<0||fixture.matchCount>10000))fail();
 const data=published?{eventRef,revision,published,date:fixture.date,timezone:fixture.timezone,matchCount:fixture.matchCount}:{eventRef,revision,published};
 const id=hash([SOURCE,CONTRACT,"tournament.schedule.updated",eventRef,revision]);
 const core={id,type:"tournament.schedule.updated",version:1,source:SOURCE,contract:CONTRACT,occurredAt,data};
 return {...core,digest:hash(core)};
}
function validEnvelope(envelope){
 if(extra(envelope,["id","type","version","source","contract","occurredAt","data","digest"]))fail();
 if(extra(envelope.source,Object.keys(SOURCE))||Object.keys(SOURCE).some(k=>envelope.source[k]!==SOURCE[k]))fail();
 if(extra(envelope.contract,Object.keys(CONTRACT))||Object.keys(CONTRACT).some(k=>envelope.contract[k]!==CONTRACT[k]))fail();
 const d=envelope.data;if(!d)fail();
 const recreated=makeScheduleEnvelope({...d,occurredAt:envelope.occurredAt});
 if(envelope.id!==recreated.id||envelope.type!==recreated.type||envelope.version!==recreated.version||envelope.digest!==recreated.digest)fail();
 return recreated;
}
export function createFixtureReceiver(){
 const receipts=new Map(),current=new Map();
 // This simulated contract grant is not a credential or real entitlement.
 const allowed=(grant,scope)=>grant?.active===true&&grant.application==="wpu"&&grant.environment==="development"&&grant.instanceId===SOURCE.instanceId&&grant.contract===CONTRACT.id&&Array.isArray(grant.scopes)&&grant.scopes.includes(scope);
 return Object.freeze({
 accept(envelope,grant){
  if(!allowed(grant,"events:publish"))return {status:"denied"};
  const e=validEnvelope(envelope),data=e.data,prior=receipts.get(e.id),last=current.get(data.eventRef);
  if(prior)return {status:prior===e.digest?"duplicate":"conflict"};
  if(last&&data.revision<=last.data.revision)return {status:"stale"};
  receipts.set(e.id,e.digest);current.set(data.eventRef,e);return {status:"accepted"};
 },
 read(eventRef,grant){
  if(!allowed(grant,"events:read"))return null;
  const item=current.get(eventRef);
  return item?.data.published?structuredClone(item):null;
 }
 });
}
