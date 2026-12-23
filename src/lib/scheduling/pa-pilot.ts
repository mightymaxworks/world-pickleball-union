import {initialRehearsal,rehearsalReview,type RehearsalState} from "./court-call-rehearsal.ts";
import {callVoices,nextCourtCall,type CallRow,type CallVoice} from "./court-calls.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";

export const leaseMs=90_000;
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export const paDeviceId=(value:unknown):value is string=>typeof value==="string"&&uuid.test(value);
export type PaMode="natural"|"visual";
// Only production-verified providers may be armed. Mandarin visual delivery
// is independent of speech provider availability.
export const paNaturalVoiceAvailable=(voice:CallVoice)=>voice==="en";
export type PaReceipt={key:string;row:CallRow;at:number;status:"spoken"|"visual-only"|"interrupted"|"retry-approved"|"confirmed-by-operator"};
export type PaLease={token:string;device:string;row:CallRow;expires:number;stage:"preparing"|"playing";requested:WaypointLocale[]};
export type PaState={clock:RehearsalState;armed:boolean;voice:CallVoice;mode:PaMode;history:PaReceipt[];lease?:PaLease};
export type PaAction=
  | {action:"arm";voice:CallVoice;mode:PaMode}
  | {action:"pause"|"advance"|"finish"|"reset"}
  | {action:"claim";device:string}
  | {action:"audio";device:string;token:string;locale:WaypointLocale}
  | {action:"begin";device:string;token:string}
  | {action:"ack";device:string;token:string;outcome:"spoken"|"visual-only"|"interrupted"}
  | {action:"resolve";key:string;retry:boolean};
export const initialPaState=():PaState=>({clock:{...initialRehearsal},armed:false,voice:"en",mode:"natural",history:[]});
export function normalizePaState(state:PaState,now:number):PaState{
  if(!state.lease||state.lease.expires>now)return state;
  return stopLease(state,now);
}
function stopLease(state:PaState,now:number):PaState{
  const lease=state.lease;
  return {...state,armed:false,lease:undefined,history:lease?[...state.history,{row:lease.row,key:lease.row.key,status:"interrupted",at:now}]:state.history};
}
const latestReceipts=(history:PaReceipt[])=>[...new Map(history.map(h=>[h.key,h])).values()];
export const paUnresolved=(history:PaReceipt[])=>latestReceipts(history).filter(h=>h.status==="interrupted");
const validVoice=(v:unknown):v is CallVoice=>v==="en"||v==="zh-Hans"||v==="both";
const validMode=(m:unknown):m is PaMode=>m==="natural"||m==="visual";
export function parsePaAction(body:Record<string,unknown>):PaAction|null{
  switch(body.action){
    case "arm":return validVoice(body.voice)&&validMode(body.mode)?{action:"arm",voice:body.voice,mode:body.mode}:null;
    case "pause":case "advance":case "finish":case "reset":return {action:body.action};
    case "claim":return paDeviceId(body.device)?{action:"claim",device:body.device}:null;
    case "audio":case "begin":case "ack":{
      if(!paDeviceId(body.device)||!paDeviceId(body.token))return null;
      if(body.action==="begin")return {action:"begin",device:body.device,token:body.token};
      if(body.action==="audio")return body.locale==="en"||body.locale==="zh-Hans"?{action:"audio",device:body.device,token:body.token,locale:body.locale}:null;
      return body.outcome==="spoken"||body.outcome==="visual-only"||body.outcome==="interrupted"?{action:"ack",device:body.device,token:body.token,outcome:body.outcome}:null;
    }
    case "resolve":return typeof body.key==="string"&&body.key.length<=350&&typeof body.retry==="boolean"?{action:"resolve",key:body.key,retry:body.retry}:null;
    default:return null;
  }
}
export type PaTransition={state:PaState;claim?:{token:string;row:CallRow};audio?:{row:CallRow;locale:WaypointLocale};error?: "busy"|"stale"|"blocked"|"review"|"limit"};
/** Pure state machine. Callers must commit the returned state with a D1 revision
 * compare-and-swap BEFORE returning a token, synthesising or playing audio. */
export function transitionPa(input:PaState,command:PaAction,now:number,token:string):PaTransition{
  const state=normalizePaState(input,now),lease=state.lease;
  const reject=(error:NonNullable<PaTransition["error"]>):PaTransition=>({state,error});
  const change=(next:PaState):PaTransition=>({state:next});
  const own=(c:{device:string;token:string})=>!!lease&&lease.device===c.device&&lease.token===c.token&&lease.expires>now;
  switch(command.action){
    case "arm":
      if(command.mode==="natural"&&!paNaturalVoiceAvailable(command.voice))return reject("blocked");
      if(lease||state.armed)return reject("busy");
      if(paUnresolved(state.history).length>0)return reject("review");
      return change({...state,armed:true,voice:command.voice,mode:command.mode});
    case "pause":return change(stopLease(state,now));
    case "advance":return lease?reject("busy"):change({...state,clock:{...state.clock,minute:Math.min(640,state.clock.minute+10)}});
    case "finish":return lease?reject("busy"):state.clock.courtOneFinished!==undefined?reject("blocked"):change({...state,clock:{...state.clock,courtOneFinished:state.clock.minute}});
    case "reset":return state.armed||lease||paUnresolved(state.history).length>0?reject("review"):change(initialPaState());
    case "claim":{
      if(!state.armed||state.mode==="natural"&&!paNaturalVoiceAvailable(state.voice))return reject("blocked");
      if(lease)return reject("busy");
      const row=nextCourtCall(rehearsalReview(state.clock).ready,latestReceipts(state.history).filter(h=>h.status!=="retry-approved").map(h=>({key:h.key,status:"spoken"})));
      if(!row)return change(state);
      if(!paDeviceId(token))return reject("blocked");
      return {state:{...state,lease:{token,device:command.device,row,expires:now+leaseMs,stage:"preparing",requested:[]}},claim:{token,row}};
    }
    case "audio":{
      if(!own(command)||!lease||!state.armed||lease.stage!=="preparing")return reject("stale");
      if(state.mode!=="natural"||!paNaturalVoiceAvailable(state.voice)||!callVoices(state.voice).includes(command.locale)||lease.requested.includes(command.locale))return reject("blocked");
      return {state:{...state,lease:{...lease,requested:[...lease.requested,command.locale]}},audio:{row:lease.row,locale:command.locale}};
    }
    case "begin":
      if(!own(command)||!lease||lease.stage!=="preparing"||!state.armed)return reject("stale");
      if(state.mode==="natural"&&(!paNaturalVoiceAvailable(state.voice)||callVoices(state.voice).some(l=>!lease.requested.includes(l))))return reject("blocked");
      if(!rehearsalReview(state.clock).ready.some(r=>r.key===lease.row.key))return reject("blocked");
      return change({...state,lease:{...lease,stage:"playing"}});
    case "ack":{
      if(!own(command)||!lease)return reject("stale");
      if(command.outcome==="interrupted")return change(stopLease(state,now));
      if(lease.stage!=="playing"||command.outcome!==(state.mode==="natural"?"spoken":"visual-only"))return reject("blocked");
      return change({...state,lease:undefined,history:[...state.history,{key:lease.row.key,row:lease.row,status:command.outcome,at:now}]});
    }
    case "resolve":{
      const uncertain=paUnresolved(state.history).find(h=>h.key===command.key);
      if(lease||state.armed||!uncertain)return reject("review");
      if(command.retry&&state.history.filter(h=>h.key===command.key&&h.status==="retry-approved").length>=2)return reject("limit");
      // Append an explicit operator decision; preserve the interrupted attempt.
      return change({...state,history:[...state.history,{...uncertain,at:now,status:command.retry?"retry-approved":"confirmed-by-operator"}]});
    }
  }
}
export function paSnapshot(state:PaState,revision:number,now:number){
  const current=normalizePaState(state,now);
  const review=rehearsalReview(current.clock);
  const blocked=new Set(latestReceipts(current.history).filter(h=>h.status!=="retry-approved").map(h=>h.key));
  review.ready=review.ready.filter(r=>!blocked.has(r.key)&&r.key!==current.lease?.row.key);
  return {revision,clock:current.clock,armed:current.armed,voice:current.voice,mode:current.mode,history:current.history,
    pending:!!current.lease,leaseStage:current.lease?.stage,leaseExpires:current.lease?.expires,review};
}
export type PaSnapshot=ReturnType<typeof paSnapshot>;
