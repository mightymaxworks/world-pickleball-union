import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {matchReference} from "../tournaments/match-reference.ts";
import type {RunState} from "../tournaments/round-robin.ts";
import {readCourtCallReview} from "./court-call-service.ts";
import {paDispatchFixtureAllowed,paEventProofScope,paEventProofSQL,readPaEventProof} from "./pa-event-proof.ts";
import type {CallRow} from "./court-calls.ts";

export type VisualCall={id:string;code:string;date:string;court:string;time:string;slug:string;acknowledged?:boolean;ackCount?:number};
type Candidate=CallRow & {division:string;fixture:string;recipients:string};
type Stored={id:string;event:string;issuer:string;slug:string;candidate:Candidate};
const scope=`e.id LIKE 'a2d2e9d7-7a58-8%' AND e.organisation_id LIKE 'organiser-pilot:%'
 AND EXISTS(SELECT 1 FROM wpu_player_inbox_scopes s WHERE s.event_id=e.id)
 AND EXISTS(SELECT 1 FROM wpu_organisations o WHERE o.id=e.organisation_id AND o.status='verified')
 AND e.published_json IS NOT NULL AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)`;
const activeAccount=(alias:string)=>`${alias}.status='active' AND EXISTS(SELECT 1 FROM wpu_auth_emails m WHERE m.account_id=${alias}.id AND m.verified_at IS NOT NULL)`;
async function available(){
 const [row]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_event_call_notices','wpu_event_call_acks','wpu_player_inbox_scopes')");
 return row?.n===3;
}
async function scoped(account:string,event:string){
 if(!paDispatchFixtureAllowed(event,event)||!await available())return null;
 const [r]=await queryD1(`SELECT e.slug FROM wpu_studio_events e WHERE e.id=? AND ${scope} AND ${organiserPredicate("e.organisation_id")}`,[event,account]);
 return typeof r?.slug==="string"?r.slug:null;
}
async function review(account:string,event:string,slug:string){
 const before=await readPaEventProof(account,event,event);
 if(!before)return null;
 const result=await readCourtCallReview(account,event,"en");
 if(result?.status!=="ready")return {proof:before,candidates:[] as Candidate[]};
 const rows=await queryD1("SELECT division_id,state_json FROM wpu_tournament_runs WHERE event_id=?",[event]);
 const entries=await queryD1("SELECT id,division_id,lead_id,partner_id FROM wpu_event_entries WHERE event_id=? AND status='confirmed'",[event]);
 const officials=await queryD1(`SELECT a.id FROM wpu_accounts a WHERE ${activeAccount("a")} AND a.id IN
 (SELECT json_extract(m.value,'$.official.account') FROM wpu_tournament_runs r,json_each(r.state_json,'$.matches') m WHERE r.event_id=?)`,[event]);
 const authorised=new Set(officials.map(r=>r.id)),candidates:Candidate[]=[];
 for(const row of rows){
  const division=String(row.division_id),state=JSON.parse(String(row.state_json)) as RunState;
  for(const m of state.matches){
   const call=result.ready.find(r=>r.code===matchReference(slug,division,m.id));
   if(!call||!m.official||!authorised.has(m.official.account))continue;
   const ids=[state.pairs[m.a]?.id,state.pairs[m.b]?.id];
   const native=ids.map(id=>entries.find(e=>e.id===id&&e.division_id===division));
   if(!native[0]||!native[1]||ids[0]===ids[1])continue;
   const people=native.flatMap(e=>[e?.lead_id,e?.partner_id]).filter((p):p is string=>typeof p==="string");
   if(people.length!==(state.entrantKind==="singles"?2:4)||new Set(people).size!==people.length)continue;
   candidates.push({...call,division,fixture:m.id,recipients:JSON.stringify(people.sort())});
  }
 }
 const after=await readPaEventProof(account,event,event);
 return before===after?{proof:after,candidates}:null;
}
const visible=(r:Stored):VisualCall=>({id:r.id,code:r.candidate.code,date:r.candidate.date,court:r.candidate.court,time:r.candidate.time,slug:r.slug});
const same=(a:Candidate,b:Candidate)=>a.key===b.key&&a.division===b.division&&a.fixture===b.fixture&&a.recipients===b.recipients;
async function stored(where:string,params:unknown[]):Promise<Stored[]>{
 if(!await available())return [];
 const rows=await queryD1(`SELECT c.*,e.slug FROM wpu_event_call_notices c JOIN wpu_studio_events e ON e.id=c.event_id
 WHERE c.expires_at>unixepoch() AND ${scope} AND ${organiserPredicate("e.organisation_id","c.issuer")} AND (${where}) ORDER BY c.issued_at DESC,c.id LIMIT 40`,params);
 return rows.filter(r=>paDispatchFixtureAllowed(String(r.event_id),String(r.event_id))).map(r=>{
  const code=String(r.code),date=String(r.day),court=String(r.court),time=String(r.scheduled_time);
  return {id:String(r.id),event:String(r.event_id),issuer:String(r.issuer),slug:String(r.slug),candidate:{code,date,court,time,key:JSON.stringify([code,date,court,time]),division:String(r.division_id),fixture:String(r.fixture_id),recipients:String(r.recipients)}};
 });
}
async function current(rows:Stored[]){
 const groups=new Map<string,Awaited<ReturnType<typeof review>>>(),valid:{row:Stored;proof:string}[]=[];
 for(const r of rows){
  const key=JSON.stringify([r.event,r.issuer]);
  if(!groups.has(key))groups.set(key,await review(r.issuer,r.event,r.slug));
  const snapshot=groups.get(key);
  if(snapshot?.candidates.some(c=>same(c,r.candidate)))valid.push({row:r,proof:snapshot.proof});
 }
 return valid;
}
export async function publicVisualCalls(slug:string){
 try{return (await current(await stored("e.slug=?",[slug]))).map(({row})=>visible(row));}
 catch{return [];}
}
export async function organiserVisualCalls(account:string,event:string){
 const slug=await scoped(account,event);
 if(!slug)return {enabled:false,ready:[],calls:[]};
 const snapshot=await review(account,event,slug);
 if(!snapshot)throw Error("unavailable");
 const issued=await queryD1("SELECT code,day,court,scheduled_time FROM wpu_event_call_notices WHERE event_id=?",[event]);
 const keys=new Set(issued.map(r=>JSON.stringify([r.code,r.day,r.court,r.scheduled_time])));
 const calls=await current(await stored("e.id=?",[event]));
 const counts=await queryD1("SELECT r.call_id,count(DISTINCT a.person_id) AS n FROM wpu_event_call_acks r JOIN wpu_accounts a ON a.id=r.account_id JOIN wpu_event_call_notices c ON c.id=r.call_id WHERE c.event_id=? GROUP BY r.call_id",[event]);
 return {enabled:true,ready:snapshot.candidates.filter(c=>!keys.has(c.key)).map(({code,date,court,time})=>({code,date,court,time})),calls:calls.map(({row})=>({...visible(row),ackCount:Number(counts.find(c=>c.call_id===row.id)?.n??0)}))};
}
export async function issueVisualCall(account:string,event:string,code?:string){
 const slug=await scoped(account,event);
 if(!slug)return {enabled:false,issued:false};
 const snapshot=await review(account,event,slug);
 if(!snapshot)throw Error("unavailable");
 const used=await queryD1("SELECT code,day,court,scheduled_time FROM wpu_event_call_notices WHERE event_id=?",[event]);
 const keys=new Set(used.map(r=>JSON.stringify([r.code,r.day,r.court,r.scheduled_time])));
 const c=snapshot.candidates.find(c=>(!code||c.code===code)&&!keys.has(c.key));
 if(!c)return {enabled:true,issued:false};
 const inserted=await queryD1(`INSERT INTO wpu_event_call_notices(event_id,division_id,fixture_id,code,day,court,scheduled_time,issuer,recipients)
 SELECT e.id,?,?,?,?,?,?,?,? FROM wpu_studio_events e WHERE e.id=? AND ${scope} AND ${paEventProofScope} AND ${paEventProofSQL}=?
 ON CONFLICT DO NOTHING RETURNING id`,[c.division,c.fixture,c.code,c.date,c.court,c.time,account,c.recipients,event,account,snapshot.proof]);
 return {enabled:true,issued:inserted.length===1};
}
const owned=`EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_player_profiles p ON p.person_id=a.person_id
 WHERE a.id=? AND ${activeAccount("a")} AND a.person_id IN (SELECT value FROM json_each(c.recipients)))`;
export async function playerVisualCalls(account:string){
 const rows=await current(await stored(owned,[account]));
 if(!rows.length)return [];
 const receipts=await queryD1("SELECT call_id FROM wpu_event_call_acks WHERE account_id=?",[account]);
 const read=new Set(receipts.map(r=>r.call_id));
 return rows.map(({row})=>({...visible(row),acknowledged:read.has(row.id)}));
}
export async function acknowledgeVisualCall(account:string,id:string){
 const [match]=await current(await stored("c.id=? AND "+owned,[id,account]));
 if(!match)return false;
 const rows=await queryD1(`INSERT INTO wpu_event_call_acks(call_id,account_id)
 SELECT c.id,? FROM wpu_event_call_notices c JOIN wpu_studio_events e ON e.id=c.event_id
 WHERE c.id=? AND c.expires_at>unixepoch() AND ${scope} AND ${owned}
 AND ${organiserPredicate("e.organisation_id","c.issuer")} AND ${paEventProofSQL}=?
 ON CONFLICT(call_id,account_id) DO UPDATE SET acknowledged_at=wpu_event_call_acks.acknowledged_at RETURNING call_id`,[account,id,account,match.proof]);
 return rows.length===1;
}
