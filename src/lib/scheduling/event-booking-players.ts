import { queryD1 } from "../supporters-db.ts";
import { entryParticipantIds } from "../tournaments/entrant.ts";
import type { RunState } from "../tournaments/round-robin.ts";
import { passportSource,externalBookingPlayerKeys } from "./participant-overlap.ts";

export async function eventBookingPlayers(event:string,states:readonly RunState[]){
  const pairs=states.flatMap(s=>s.pairs);
  if(!pairs.length)return new Map<string,string[]>();
  const native=await queryD1("SELECT id,lead_id,partner_id FROM wpu_event_entries WHERE event_id=?",[event]);
  const players=new Map(native.map(r=>[String(r.id),[passportSource,...entryParticipantIds(r.lead_id,r.partner_id)]]));
  if(!pairs.some(p=>p.externalPlayers?.length))return players;
  // Roster entries cannot change after their draw is locked. Never put person IDs
  // in the RunState sent to the client or use mutable claim status for scheduling.
  const rows=await queryD1(`SELECT json_extract(entry.value,'$.id') AS entry_id,json_extract(p.value,'$.key') AS player_key,
    json_extract(p.value,'$.passport.person') AS person
    FROM wpu_event_external_rosters x,json_each(x.entries_json) entry,json_each(entry.value,'$.players') p
    WHERE x.event_id=?`,[event]);
  const byEntry=new Map<string,string>();
  for(const row of rows)if(typeof row.person==="string")
    byEntry.set(JSON.stringify([row.entry_id,row.player_key]),row.person);
  for(const p of pairs)if(p.externalPlayers?.length){
    const keys=p.externalPlayers.flatMap(key=>externalBookingPlayerKeys(key,byEntry.get(JSON.stringify([p.id,key]))));
    players.set(p.id,[...new Set(keys)]);
  }
  return players;
}

