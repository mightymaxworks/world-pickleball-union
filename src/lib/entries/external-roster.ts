import { createHash,randomUUID } from "node:crypto";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { type Division } from "../events/competition.ts";
import { type EventRecord } from "../events/model.ts";
import { queryD1 } from "../supporters-db.ts";
import { externalRosterEnabled, type Entrant } from "../tournaments/entrant.ts";
import { MIN_PAIRS, MAX_PAIRS } from "../tournaments/round-robin.ts";
import { MIN_POOL_PAIRS, MAX_POOL_PAIRS } from "../tournaments/live-pools.ts";
import { canRegisterDivision } from "./model.ts";
import { parseExternalCsv } from "./external-csv.ts";

export type ExternalEntrant=Entrant&{players:{key:string;name:string}[]};
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const bad=(status:number,error:string)=>({ok:false as const,status,error});
export async function externalRosterReady(event:string) {
  if(!externalRosterEnabled(event))return false;
  const [schema]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE name IN ('wpu_event_external_rosters','wpu_external_roster_attach','wpu_external_roster_no_mixed_registration','wpu_external_roster_keep_published')");
  return schema?.n===4;
}
export async function prepareExternalRoster(account:string,event:EventRecord){
  if(!await externalRosterReady(event.id))return bad(404,"External roster import is not enabled here.");
  if(event.publishedRevision!==event.revision)return bad(409,"Publish the current division setup before switching to imported entries.");
  if(!event.draft.divisions.some(canImportExternalDivision))return bad(422,"Set up an eligible Open Singles or Open Doubles division first.");
  const rows=await queryD1(`DELETE FROM wpu_event_registration AS r WHERE r.event_id=? AND r.closes_at>0
    AND EXISTS(SELECT 1 FROM wpu_studio_events e WHERE e.id=r.event_id AND e.revision=? AND e.published_revision=e.revision AND ${organiserPredicate("e.organisation_id")})
    AND NOT EXISTS(SELECT 1 FROM wpu_event_entries t WHERE t.event_id=r.event_id)
    AND NOT EXISTS(SELECT 1 FROM wpu_tournament_runs x WHERE x.event_id=r.event_id)
    RETURNING division_id`,[event.id,event.revision,account]);
  if(!rows.length)return bad(409,"No unused WPU registration could be removed. An event with entry history or a saved live draw cannot switch to imported entries.");
  return {ok:true as const,removed:rows.length};
}
export async function externalSinglesInUse(event:string) {
  const [row]=await queryD1("SELECT 1 AS enabled FROM wpu_event_registration WHERE event_id=? AND kind='singles' AND closes_at=0 LIMIT 1",[event]);
  return !!row;
}
export async function readExternalRoster(account:string,event:string,division?:string){
  const rows=await queryD1(`SELECT x.division_id,x.receipt,x.entries_json FROM wpu_event_external_rosters x JOIN wpu_studio_events e ON e.id=x.event_id
    WHERE e.id=? AND ${organiserPredicate("e.organisation_id")} ${division?"AND x.division_id=?":""} ORDER BY x.division_id`,[event,account,...(division?[division]:[])]);
  return rows.map(r=>({divisionId:String(r.division_id),receipt:String(r.receipt),entries:JSON.parse(String(r.entries_json)) as ExternalEntrant[]}));
}
export function canImportExternalDivision(division:Division){
  return (division.kind==="singles"||division.kind==="doubles")&&!division.minimumAge&&canRegisterDivision(division)&&
    (division.format==="pools"||division.format==="round-robin")&&!!division.capacity;
}
export async function importExternalRoster(account:string,event:EventRecord,divisionId:string,csv:unknown,receipt:unknown,preview:boolean){
  if(!await externalRosterReady(event.id))return bad(404,"External roster import is not enabled here.");
  if(event.publishedRevision===null||event.publishedRevision!==event.revision)return bad(409,"Publish the current division setup before importing. This does not open WPU registration.");
  const division=event.draft.divisions.find(d=>d.id===divisionId);
  if(!division||!canImportExternalDivision(division)||(division.kind!=="singles"&&division.kind!=="doubles")||!division.capacity)
    return bad(422,"Use Open Singles or Open Doubles, without eligibility restrictions, in Round Robin or Pools + Knockout.");
  const max=division.format==="pools"?MAX_POOL_PAIRS:MAX_PAIRS;
  const min=division.format==="pools"?MIN_POOL_PAIRS:MIN_PAIRS;
  if(division.capacity<min||division.capacity>max)return bad(422,"Set the division capacity between "+min+" and "+max+" before publishing.");
  const parsed=parseExternalCsv(csv,division.kind,division.capacity,min);
  if("error" in parsed)return bad(422,parsed.error);
  const token=hash([event.id,event.revision,divisionId,parsed.groups]);
  if(!preview&&receipt!==token)return bad(409,"Preview this roster again before importing it.");
  const other=await readExternalRoster(account,event.id);
  const existing=other.find(r=>r.divisionId===divisionId);
  if(existing){
    if(existing.receipt!==token)return bad(409,"This division already has an imported roster. This pilot does not replace imported entries.");
    if(!preview)return {ok:true as const,imported:existing.entries.length,duplicate:true};
  }
  const entries=parsed.groups.map(({players})=>({id:randomUUID(),label:players.map(p=>p.name).join(" / "),
    players:players.map(p=>({key:"external:"+hash([event.id,p.reference]),name:p.name}))}));
  const conflicts=new Map(other.flatMap(r=>r.entries.flatMap(x=>x.players.map(p=>[p.key,p.name] as const))));
  if(entries.some(x=>x.players.some(p=>conflicts.has(p.key)&&conflicts.get(p.key)!==p.name)))
    return bad(422,"A player ID has a different name in another imported division. Correct the names or IDs in your CSV.");
  const [ordinary]=await queryD1(`SELECT 1 AS found FROM wpu_event_registration r JOIN wpu_studio_events e ON e.id=r.event_id
    WHERE r.event_id=? AND r.closes_at>0 AND ${organiserPredicate("e.organisation_id")} LIMIT 1`,[event.id,account]);
  if(ordinary)return bad(409,"Use a dedicated event. This pilot cannot mix imported and WPU registrations.");
  if(preview)return {ok:true as const,receipt:token,preview:entries.map(e=>e.label)};
  const rows=await queryD1(`
    INSERT INTO wpu_event_external_rosters(event_id,division_id,event_revision,receipt,entries_json,actor_account_id)
    SELECT e.id,?,e.revision,?,?,? FROM wpu_studio_events e
    WHERE e.id=? AND e.revision=? AND e.revision=e.published_revision AND ${organiserPredicate("e.organisation_id")}
      AND NOT EXISTS(SELECT 1 FROM wpu_event_registration r WHERE r.event_id=e.id AND r.closes_at>0)
      AND NOT EXISTS(SELECT 1 FROM wpu_tournament_runs x WHERE x.event_id=e.id AND x.division_id=?)
      AND NOT EXISTS(SELECT 1 FROM wpu_event_external_rosters x, json_each(x.entries_json) a, json_each(a.value,'$.players') b,
        json_each(?) c, json_each(c.value,'$.players') d WHERE x.event_id=e.id
        AND json_extract(b.value,'$.key')=json_extract(d.value,'$.key') AND json_extract(b.value,'$.name')<>json_extract(d.value,'$.name'))
    ON CONFLICT(event_id,division_id) DO NOTHING RETURNING division_id`,
    [divisionId,token,JSON.stringify(entries),account,event.id,event.revision,account,divisionId,JSON.stringify(entries)]);
  if(rows.length===1)return {ok:true as const,imported:entries.length,duplicate:false};
  const retry=(await readExternalRoster(account,event.id,divisionId))[0];
  return retry?.receipt===token?{ok:true as const,imported:retry.entries.length,duplicate:true}:bad(409,"The event or roster changed. Reload and preview again.");
}
