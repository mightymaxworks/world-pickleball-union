import { isManagedPilotEvent } from "./tournament-test-event.ts";
import { approvedHostEvent } from "./host-onboarding.ts";
import { createHash } from "node:crypto";
import { queryD1 } from "../supporters-db.ts";
import { organiserPredicate } from "./organiser-scope.ts";
import { parseDraft } from "./model.ts";
import { divisionLiveAvailability } from "../tournaments/live-availability.ts";
import { singlesRunEnabled } from "../tournaments/entrant.ts";
import { externalSinglesInUse } from "../entries/external-roster.ts";
import { loadSchedule, scheduleReady } from "../scheduling/service.ts";
import { rehearsalSteps, type Readiness, type RehearsalStep } from "./launch-readiness.ts";

const digest=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const absent=(name:string)=>queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name=?",[name]).then(rows=>!rows.length);
type Match={id:string;a:number;b:number;court?:string;courtId?:string;time?:string;date?:string;outcome?:unknown;completedResult?:true;startedAt?:string};

export async function readLaunchReadiness(account:string,event:string):Promise<Readiness|null>{
  if(await absent("wpu_event_launch_readiness"))return null;
  const [row]=await queryD1(`SELECT e.draft_json,e.published_json,x.* FROM wpu_studio_events e
    LEFT JOIN wpu_event_launch_readiness x ON x.event_id=e.id WHERE e.id=? AND ${organiserPredicate("e.organisation_id")}`,[event,account]);
  if(!row)return null;
  const [runs,plan,registrations,singlesLive]=await Promise.all([
    queryD1("SELECT state_json,division_id FROM wpu_tournament_runs WHERE event_id=? ORDER BY division_id",[event]),
    scheduleReady().then(ready=>ready?loadSchedule(account,event):null),
    queryD1("SELECT division_id,fee_minor FROM wpu_event_registration WHERE event_id=?",[event]),
    singlesRunEnabled(event)||approvedHostEvent(event).then(enabled=>enabled||externalSinglesInUse(event)),
  ]);
  const saved=runs.map(r=>({id:String(r.division_id),state:JSON.parse(String(r.state_json)) as {matches:Match[];matchFormats?:unknown}}));
  const fixtures=saved.flatMap(r=>r.state.matches);
  const active=fixtures.some(m=>m.startedAt||m.outcome&&!m.completedResult);
  const draft=parseDraft(JSON.parse(String(row.draft_json)));
  if(!draft)throw Error("Invalid event draft");
  const divisions=draft.divisions.map(({name,...rules})=>rules);
  const formats=saved.flatMap(r=>r.state.matchFormats?[{id:r.id,formats:r.state.matchFormats}]:[]);
  const basis={
    draw:digest([draft.date,draft.timezone,divisions]),
    courts:digest([draft.date,draft.timezone,divisions.map(d=>[d.id,d.format,d.capacity]),plan?.book.plans[0]]),
    score:digest([divisions.map(d=>[d.id,d.kind,d.format]),formats]),
  };
  const checks={draw:row.draw_check===basis.draw,courts:row.courts_check===basis.courts,score:row.score_check===basis.score};
  const fees=new Map(registrations.map(r=>[String(r.division_id),Number(r.fee_minor)]));
  const desk=draft.divisions.map(d=>({name:d.name,availability:divisionLiveAvailability(d,{singlesLive,fee:fees.get(d.id),standalone:isManagedPilotEvent(event)})}));
  const openingMatch=fixtures.some(m=>m.court&&m.time&&m.a>=0&&m.b>=0&&!m.completedResult);
  const blockers=[
    ...(!row.published_json?["Publish the event page before opening live play."]:[]),
    ...(!openingMatch?(desk.length&&!desk.some(d=>d.availability.status==="supported")?
      desk.map(d=>d.name+" · "+d.availability.reason):
      ["Check in players, lock the draw and assign a court and start time to an opening match in Live."]):[]),
  ];
  const launchBasis=digest([basis,saved.map(({id,state})=>[id,state.matches.map(m=>[m.id,m.a,m.b,m.date,m.courtId??m.court,m.time])])]);
  return {basis,launchBasis,checks,active,confirmed:row.confirmed_basis===launchBasis,blockers};
}

export async function saveLaunchReadiness(account:string,event:string,command:Record<string,unknown>){
  const readiness=await readLaunchReadiness(account,event);
  if(!readiness)return {status:503,error:"Launch readiness is not available yet."} as const;
  if(readiness.active)return {readiness};
  const received=command.basis as Partial<Readiness["basis"]>|null|undefined;
  if(rehearsalSteps.some(k=>received?.[k]!==readiness.basis[k]))return {status:409,error:"The event changed. Reload launch review and recheck the changed items."} as const;
  const confirm=command.action==="confirm-launch";
  const checks=Array.isArray(command.steps)?command.steps:[];
  if(confirm&&command.launchBasis!==readiness.launchBasis)
    return {status:409,error:"The real draw or schedule changed. Review Go Live again."} as const;
  if(confirm&&(!rehearsalSteps.every(k=>readiness.checks[k])||readiness.blockers.length||command.confirmed!==true))
    return {status:409,error:"Complete rehearsal and resolve the launch blockers before confirming."} as const;
  if(!confirm&&(command.action!=="save-rehearsal"||!checks.length||checks.some(k=>!rehearsalSteps.includes(k))))
    return {status:422,error:"Choose the rehearsal checks you completed."} as const;
  const stamp=(step:RehearsalStep)=>readiness.checks[step]||checks.includes(step)?readiness.basis[step]:null;
  await queryD1(`INSERT INTO wpu_event_launch_readiness(event_id,actor_account_id,draw_check,courts_check,score_check,confirmed_basis,confirmed_at)
    SELECT e.id,?,?,?,?,?,? FROM wpu_studio_events e WHERE e.id=? AND ${organiserPredicate("e.organisation_id")}
    ON CONFLICT(event_id) DO UPDATE SET actor_account_id=excluded.actor_account_id,
      draw_check=excluded.draw_check,courts_check=excluded.courts_check,score_check=excluded.score_check,
      confirmed_basis=excluded.confirmed_basis,confirmed_at=excluded.confirmed_at`,
    [account,stamp("draw"),stamp("courts"),stamp("score"),confirm?readiness.launchBasis:null,confirm?new Date().toISOString():null,event,account]);
  return {readiness:await readLaunchReadiness(account,event)};
}
