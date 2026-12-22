import {isTeamAcceptanceEvent} from "../events/tournament-test-event.ts";
import { queryD1 } from "../supporters-db.ts";
import type { PrivateRun } from "../team-events/private-run.ts";
import { eventBookingPlayers } from "./event-booking-players.ts";
import type { RunState } from "../tournaments/round-robin.ts";
import { loadSchedule, scheduleReady } from "./service.ts";
import {readRotationCourtLease} from "./rotation-court-lease.ts";
import { divisionBookings, teamBookings } from "./shared-courts.ts";

export function sharedCourtsEnabled(event?:string){
  if(isTeamAcceptanceEvent(event))return true;
  const context=(globalThis as unknown as Record<symbol,{env?:Record<string,string>}|undefined>)[Symbol.for("__cloudflare-context__")];
  const enabled=(key:string)=>(context?.env?.[key]??process.env[key])==="true";
  return enabled("WPU_SHARED_COURTS_ENABLED")&&enabled("WPU_PRIVATE_TEAM_PILOT_ENABLED");
}

export const liveCourtRevisionGuard=(event:string)=>`(SELECT json_group_array(json_array(division_id,revision)) FROM
  (SELECT division_id,revision FROM wpu_tournament_runs WHERE event_id=${event} ORDER BY division_id))`;
export const teamCourtRevisionGuard=(event:string)=>`COALESCE((SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=${event}),0)`;

export async function bookingOfficialPeople(states:readonly RunState[]=[],teams:readonly PrivateRun[]=[]){
  const accounts=[...new Set([
    ...states.flatMap(s=>s.matches.flatMap(m=>m.official?[m.official.account]:[])),
    ...teams.flatMap(run=>run.tournament?.fixtures.flatMap(f=>Object.values(f.state.officiating??{}).flatMap(line=>line.assigned?[line.assigned.account]:[]))??[]),
  ])];
  if(!accounts.length)return new Map<string,string>();
  const rows=await queryD1("SELECT id,person_id FROM wpu_accounts WHERE id IN (SELECT value FROM json_each(?))",[JSON.stringify(accounts)]);
  return new Map(rows.filter(r=>typeof r.person_id==="string").map(r=>[String(r.id),String(r.person_id)]));
}

export async function liveBookingsForTeams(account:string,event:string){
  const [rows,workspace,rotation]=await Promise.all([
    queryD1(`SELECT x.division_id,x.revision,x.state_json,r.event_date,r.division_name,r.time_zone FROM wpu_tournament_runs x
      JOIN wpu_event_registration r ON r.event_id=x.event_id AND r.division_id=x.division_id
      WHERE x.event_id=? ORDER BY x.division_id`,[event]),
    scheduleReady().then(ready=>ready?loadSchedule(account,event):null),readRotationCourtLease(event),
  ]);
  const states=rows.map(r=>JSON.parse(String(r.state_json)) as RunState);
  const [players,officials]=await Promise.all([eventBookingPlayers(event,states),bookingOfficialPeople(states)]);
  const bookings=rows.flatMap((r,i)=>divisionBookings(String(r.division_id),String(r.event_date),states[i],
    players,workspace?.revision?workspace.book.plans[0]:undefined,officials));
  return {bookings,rotation,rows,players,officials,guard:JSON.stringify(rows.map(r=>[r.division_id,r.revision])),workspace,
    peerGuard:(division:string)=>JSON.stringify(rows.filter(r=>r.division_id!==division).map(r=>[r.division_id,r.revision]))};
}

export async function teamBookingsForLive(event:string){
  const [row]=await queryD1("SELECT revision,state_json FROM wpu_private_team_editions WHERE event_id=? ORDER BY revision DESC LIMIT 1",[event]);
  const state=row?JSON.parse(String(row.state_json)) as PrivateRun:undefined;
  const openLines=state?.tournament?.fixtures.flatMap(fixture=>fixture.state.rules.slots.filter(line=>
    !fixture.state.courts[line.id]&&!fixture.state.scores[line.id]&&!fixture.state.verified)).length??0;
  return {revision:Number(row?.revision??0),bookings:state?teamBookings(state,await bookingOfficialPeople([],[state])):[],openLines};
}

export async function divisionBookingPlayers(event:string,state:RunState){
  return eventBookingPlayers(event,[state]);
}

