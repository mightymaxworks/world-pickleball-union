import { queryD1 } from "../supporters-db.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { isEventId } from "../events/model.ts";
import { assignCourts, circleDraw, emptyRun, MAX_PAIRS, MIN_PAIRS, parseOutcome, publicRun, type Pair, type PublicRun, type RunState } from "./round-robin.ts";

const eligible=`r.kind IN ('doubles','mens-doubles','womens-doubles','mixed') AND r.fee_minor=0
  AND r.capacity BETWEEN ${MIN_PAIRS} AND ${MAX_PAIRS} AND json_extract(r.division_json,'$.format')='round-robin'`;
const fromRegistration="FROM wpu_event_registration r JOIN wpu_studio_events e ON e.id=r.event_id";
const scoped=`r.event_id=? AND e.published_json IS NOT NULL AND ${eligible} AND ${organiserPredicate("e.organisation_id")}`;
const activeOffers="EXISTS(SELECT 1 FROM wpu_event_entries t WHERE t.event_id=r.event_id AND t.division_id=r.division_id AND t.status='offered' AND t.hold_until>unixepoch())";

export async function tournamentRunReady() {
  const [row]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_tournament_runs','wpu_tournament_run_audit')");
  return row?.n===2;
}

export async function runChoices(account:string,event:string) {
  return (await queryD1(`SELECT r.division_id,r.division_name,coalesce(x.revision,0) AS revision,x.public_revision
    ${fromRegistration} LEFT JOIN wpu_tournament_runs x ON x.event_id=r.event_id AND x.division_id=r.division_id
    WHERE ${scoped} ORDER BY r.division_name,r.division_id`,[event,account])).map(r=>({
    id:String(r.division_id),name:String(r.division_name),started:Number(r.revision)>0,published:r.public_revision!=null,
  }));
}

export async function runWorkspace(account:string,event:string,division:string) {
  const [row]=await queryD1(`SELECT r.division_name,r.closes_at,r.event_date,r.time_zone,${activeOffers} AS offers,
    e.slug,x.revision,x.state_json,x.public_revision
    ${fromRegistration} LEFT JOIN wpu_tournament_runs x ON x.event_id=r.event_id AND x.division_id=r.division_id
    WHERE ${scoped} AND r.division_id=?`,[event,account,division]);
  if(!row)return null;
  const state=row.state_json?JSON.parse(String(row.state_json)) as RunState:emptyRun();
  const [confirmed,audit]=await Promise.all([
    state.pairs.length?Promise.resolve([]):queryD1(`SELECT t.id,l.display_name AS lead,p.display_name AS partner
      ${fromRegistration} JOIN wpu_event_entries t ON t.event_id=r.event_id AND t.division_id=r.division_id
      JOIN wpu_persons l ON l.id=t.lead_id JOIN wpu_persons p ON p.id=t.partner_id
      WHERE ${scoped} AND r.division_id=? AND t.status='confirmed'
      ORDER BY t.created_at,t.id LIMIT ${MAX_PAIRS+1}`,[event,account,division]),
    row.revision?queryD1(`SELECT a.revision,a.detail_json,a.recorded_at
      ${fromRegistration} JOIN wpu_tournament_run_audit a ON a.event_id=r.event_id AND a.division_id=r.division_id
      WHERE ${scoped} AND r.division_id=? AND a.action='correct' ORDER BY a.revision DESC LIMIT 10`,
      [event,account,division]):Promise.resolve([]),
  ]);
  return {divisionId:division,name:String(row.division_name),eventDate:String(row.event_date),timezone:String(row.time_zone),slug:String(row.slug),
    closesAt:Number(row.closes_at),registrationClosed:Number(row.closes_at)<=Math.floor(Date.now()/1000),activeOffers:row.offers===1,
    revision:Number(row.revision??0),publishedRevision:row.public_revision==null?null:Number(row.public_revision),state,
    candidates:confirmed.map((p):Pair=>({id:String(p.id),label:String(p.lead)+" / "+String(p.partner)})),
    corrections:audit.map(r=>({revision:Number(r.revision),at:String(r.recorded_at),...JSON.parse(String(r.detail_json)) as {match:string;reason:string}})),
  };
}

const fail=(status:number,error:string)=>({ok:false as const,status,error});
export async function changeRun(account:string,event:string,division:string,command:Record<string,unknown>) {
  const run=await runWorkspace(account,event,division);
  if(!run)return fail(404,"This division is not available in Run tournament.");
  if(command.revision!==run.revision)return fail(409,"This division changed. Reload before saving.");
  const state=run.state;
  const nextRevision=run.revision+1;
  let action=command.action;
  let detail:Record<string,unknown>={}, publish:string|null=null, lockIds:string[]|null=null;
  if(action==="check-in"){
    if(state.pairs.length)return fail(409,"The roster is already locked.");
    const ids=command.ids;
    if(!Array.isArray(ids)||ids.length>MAX_PAIRS||new Set(ids).size!==ids.length||
      !ids.every(id=>isEventId(id)&&run.candidates.some(p=>p.id===id)))return fail(422,"Choose pairs from the confirmed entries.");
    state.checkedIn=ids;
    detail={checkedIn:ids};
  }else if(action==="lock"){
    if(state.pairs.length)return fail(409,"The roster is already locked.");
    if(!run.registrationClosed||run.activeOffers)return fail(409,"Wait for the entry deadline and any active waitlist offers before locking the roster.");
    const pairs=run.candidates.filter(p=>state.checkedIn.includes(p.id));
    if(pairs.length!==state.checkedIn.length)return fail(409,"A checked-in pair is no longer confirmed. Review check-in before locking.");
    if(pairs.length<MIN_PAIRS||pairs.length>MAX_PAIRS)return fail(422,"Check in between 3 and 16 confirmed pairs.");
    state.pairs=pairs;
    state.matches=circleDraw(pairs.length);
    lockIds=pairs.map(p=>p.id);
    detail={pairs:lockIds,matches:state.matches.length};
  }else if(action==="schedule"){
    const matches=assignCourts(state.matches,command.start,command.minutes,command.courts);
    if(!matches)return fail(422,"Choose distinct courts and valid match slots that fit on the event day. Scheduling is locked once a result is recorded.");
    state.matches=matches;
    detail={start:command.start,minutes:command.minutes,courts:command.courts};
  }else if(action==="score"){
    const match=state.matches.find(m=>m.id===command.match);
    const outcome=parseOutcome(command.outcome);
    if(!match?.court||!outcome)return fail(422,"Choose a scheduled match and enter a valid completed score or walkover.");
    if(JSON.stringify(match.outcome)===JSON.stringify(outcome))return {ok:true as const,run};
    const previous=match.outcome;
    if(previous){
      const reason=typeof command.reason==="string"?command.reason.trim():"";
      if(!reason||reason.length>300)return fail(422,"Give a correction reason of up to 300 characters.");
      action="correct";
      detail={match:match.id,previous,outcome,reason};
    }else detail={match:match.id,outcome};
    match.outcome=outcome;
  }else if(action==="publish"){
    if(!state.matches.length||state.matches.some(m=>!m.court||!m.outcome))return fail(422,"Record an outcome for every scheduled match before publishing.");
    if(run.revision===run.publishedRevision)return {ok:true as const,run};
    if(command.confirmed!==true)return fail(422,"Confirm that the organiser has verified the results.");
    publish=JSON.stringify(publicRun(state));
    detail={matches:state.matches.length,replaces:run.publishedRevision};
  }else return fail(400,"Unknown tournament action.");

  const rows=await queryD1(`INSERT INTO wpu_tournament_runs(event_id,division_id,revision,state_json,public_json,public_revision,actor_account_id,action,detail_json)
    SELECT r.event_id,r.division_id,?,?,?,?,?,?,? ${fromRegistration}
    WHERE ${scoped} AND r.division_id=? AND
      (? IS NULL OR (r.closes_at<=unixepoch() AND NOT ${activeOffers} AND
        (SELECT count(*) FROM wpu_event_entries t WHERE t.event_id=r.event_id AND t.division_id=r.division_id
          AND t.status='confirmed' AND t.partner_id IS NOT NULL AND t.id IN (SELECT value FROM json_each(?)))=?))
    ON CONFLICT(event_id,division_id) DO UPDATE SET revision=excluded.revision,state_json=excluded.state_json,
      public_json=coalesce(excluded.public_json,wpu_tournament_runs.public_json),
      public_revision=coalesce(excluded.public_revision,wpu_tournament_runs.public_revision),
      actor_account_id=excluded.actor_account_id,action=excluded.action,detail_json=excluded.detail_json
    WHERE wpu_tournament_runs.revision=? RETURNING revision`,
    [nextRevision,JSON.stringify(state),publish,publish?nextRevision:null,account,action,JSON.stringify(detail),event,account,division,
      lockIds?1:null,JSON.stringify(lockIds??[]),lockIds?.length??0,run.revision]);
  if(!rows.length)return fail(409,"The roster or workspace changed. Reload before saving.");
  return {ok:true as const,run:await runWorkspace(account,event,division)};
}

const publicScope="e.slug=? AND e.published_json IS NOT NULL AND o.status='verified' AND x.public_json IS NOT NULL";
const publicSource=`FROM wpu_tournament_runs x JOIN wpu_event_registration r ON r.event_id=x.event_id AND r.division_id=x.division_id
  JOIN wpu_studio_events e ON e.id=x.event_id JOIN wpu_organisations o ON o.id=e.organisation_id`;
export async function publicResultIds(slug:string) {
  if(!await tournamentRunReady())return [];
  return (await queryD1(`SELECT x.division_id ${publicSource} WHERE ${publicScope}`,[slug])).map(r=>String(r.division_id));
}
export async function publicResultFor(slug:string,division:string) {
  if(!await tournamentRunReady())return null;
  const [row]=await queryD1(`SELECT r.division_name,r.event_date,r.time_zone,x.public_json,x.public_revision,
    json_extract(e.published_json,'$.programme.title') AS title ${publicSource} WHERE ${publicScope} AND x.division_id=?`,[slug,division]);
  return row?{name:String(row.division_name),title:String(row.title),eventDate:String(row.event_date),timezone:String(row.time_zone),
    revision:Number(row.public_revision),result:JSON.parse(String(row.public_json)) as PublicRun}:null;
}
