import { queryD1 } from "../supporters-db.ts";
import type { PrivateRun } from "../team-events/private-run.ts";
import { entryParticipantIds } from "../tournaments/entrant.ts";
import type { RunState } from "../tournaments/round-robin.ts";
import { loadSchedule, scheduleReady } from "./service.ts";
import { divisionBookings, teamBookings } from "./shared-courts.ts";

export function sharedCourtsEnabled(){
  const context=(globalThis as unknown as Record<symbol,{env?:Record<string,string>}|undefined>)[Symbol.for("__cloudflare-context__")];
  const enabled=(key:string)=>(context?.env?.[key]??process.env[key])==="true";
  return enabled("WPU_SHARED_COURTS_ENABLED")&&enabled("WPU_PRIVATE_TEAM_PILOT_ENABLED");
}

export const liveCourtRevisionGuard=(event:string)=>`(SELECT json_group_array(json_array(division_id,revision)) FROM
  (SELECT division_id,revision FROM wpu_tournament_runs WHERE event_id=${event} ORDER BY division_id))`;
export const teamCourtRevisionGuard=(event:string)=>`COALESCE((SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=${event}),0)`;

export async function liveBookingsForTeams(account:string,event:string){
  const [rows,entries,workspace]=await Promise.all([
    queryD1(`SELECT x.division_id,x.revision,x.state_json,r.event_date,r.division_name,r.time_zone FROM wpu_tournament_runs x
      JOIN wpu_event_registration r ON r.event_id=x.event_id AND r.division_id=x.division_id
      WHERE x.event_id=? ORDER BY x.division_id`,[event]),
    queryD1("SELECT id,lead_id,partner_id FROM wpu_event_entries WHERE event_id=?",[event]),
    scheduleReady().then(ready=>ready?loadSchedule(account,event):null),
  ]);
  const players=new Map(entries.map(r=>[String(r.id),entryParticipantIds(r.lead_id,r.partner_id)]));
  for(const row of rows)for(const pair of (JSON.parse(String(row.state_json)) as RunState).pairs)
    if(pair.externalPlayers)players.set(pair.id,pair.externalPlayers);
  const bookings=rows.flatMap(r=>divisionBookings(String(r.division_id),String(r.event_date),JSON.parse(String(r.state_json)) as RunState,
    players,workspace?.revision?workspace.book.plans[0]:undefined));
  return {bookings,rows,players,guard:JSON.stringify(rows.map(r=>[r.division_id,r.revision])),workspace,
    peerGuard:(division:string)=>JSON.stringify(rows.filter(r=>r.division_id!==division).map(r=>[r.division_id,r.revision]))};
}

export async function teamBookingsForLive(event:string){
  const [row]=await queryD1("SELECT revision,state_json FROM wpu_private_team_editions WHERE event_id=? ORDER BY revision DESC LIMIT 1",[event]);
  return {revision:Number(row?.revision??0),bookings:row?teamBookings(JSON.parse(String(row.state_json)) as PrivateRun):[]};
}

export async function divisionBookingPlayers(event:string,state:RunState){
  const ids=state.pairs.map(p=>p.id);
  if(!ids.length)return new Map<string,string[]>();
  const rows=await queryD1(`SELECT id,lead_id,partner_id FROM wpu_event_entries
    WHERE event_id=? AND id IN (SELECT value FROM json_each(?))`,[event,JSON.stringify(ids)]);
  const players=new Map(rows.map(r=>[String(r.id),entryParticipantIds(r.lead_id,r.partner_id)]));
  for(const pair of state.pairs)if(pair.externalPlayers)players.set(pair.id,pair.externalPlayers);
  return players;
}
