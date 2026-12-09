import { queryD1 } from "../supporters-db.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { getPublicEvent } from "../events/service.ts";
import { passportClaimsReady } from "../entries/passport-claims.ts";
import { publicRun,type PublicRun,type RunState } from "./round-robin.ts";
import { livePoolTables } from "./live-pools.ts";
import { projectMixedPoints,type PreviewEdition,type PreviewPlayer } from "./ranking-preview.ts";

const eligible=(alias:string)=>`json_extract(${alias}.division_json,'$.kind')='mixed'
  AND json_extract(${alias}.division_json,'$.format')='pools'
  AND json_extract(${alias}.division_json,'$.minimumAge') IS NULL`;
const divisionSource=`FROM wpu_event_registration r JOIN wpu_studio_events e ON e.id=r.event_id
    LEFT JOIN wpu_tournament_runs x ON x.event_id=r.event_id AND x.division_id=r.division_id`;
const fields=`e.id AS event_id,e.slug,r.division_id,r.division_name,r.event_date,x.public_json,x.public_revision,x.state_json,x.revision`;
type Row=Record<string,unknown>;
const id=(event:unknown,division:unknown)=>String(event)+"/"+String(division);
export async function privateRankingPreview(account:string,event:string,division:string){
  const [target]=await queryD1(`SELECT ${fields},e.organisation_id ${divisionSource}
    WHERE e.id=? AND r.division_id=? AND e.published_json IS NOT NULL AND ${organiserPredicate("e.organisation_id")}
      AND ${eligible("r")}`,[event,division,account]);
  if(!target)return null;
  const date=String(target.event_date);
  const year=date.slice(0,4);
  const seasonRows=await queryD1(`SELECT ${fields} ${divisionSource}
    WHERE e.organisation_id=? AND e.published_json IS NOT NULL AND ${organiserPredicate("e.organisation_id")}
      AND r.event_date>=? AND r.event_date<=? AND x.public_json IS NOT NULL AND ${eligible("r")}
    ORDER BY r.event_date,r.event_id,r.division_id`,
    [target.organisation_id,account,year+"-01-01",year+"-12-31"]);
  const season=seasonRows.filter(row=>row.event_id!==event||row.division_id!==division);
  const rows=[target,...season];
  const pairPlayers=new Map<string,PreviewPlayer[][]>();
  const allowed=JSON.stringify(rows.map(row=>[row.event_id,row.division_id]));
  // Only return known names and calculation status to the caller. The permanent IDs
  // are used privately to connect results for Best 10.
  const haveClaims=await passportClaimsReady();
  const identities=await queryD1(`WITH selected AS (
      SELECT json_extract(value,'$[0]') event_id,json_extract(value,'$[1]') division_id FROM json_each(?)
    ), pairs AS (
      SELECT x.event_id,x.division_id,pos.key AS position,json_extract(pos.value,'$.id') AS entry_id
      FROM selected s JOIN wpu_tournament_runs x ON x.event_id=s.event_id AND x.division_id=s.division_id
      JOIN json_each(x.state_json,'$.pairs') pos
    ), names AS (
      SELECT p.event_id,p.division_id,p.position,0 AS side,person.display_name AS name,person.id AS person_id
      FROM pairs p JOIN wpu_event_entries t ON t.event_id=p.event_id AND t.division_id=p.division_id AND t.id=p.entry_id
      JOIN wpu_persons person ON person.id=t.lead_id
      UNION ALL
      SELECT p.event_id,p.division_id,p.position,1,person.display_name,person.id
      FROM pairs p JOIN wpu_event_entries t ON t.event_id=p.event_id AND t.division_id=p.division_id AND t.id=p.entry_id
      JOIN wpu_persons person ON person.id=t.partner_id
      ${haveClaims?`UNION ALL
      SELECT p.event_id,p.division_id,p.position,player.key,json_extract(player.value,'$.name'),c.person_id
      FROM pairs p JOIN wpu_event_external_rosters roster ON roster.event_id=p.event_id AND roster.division_id=p.division_id
      JOIN json_each(roster.entries_json) entry ON json_extract(entry.value,'$.id')=p.entry_id
      JOIN json_each(entry.value,'$.players') player
      LEFT JOIN wpu_event_passport_claims c ON c.event_id=p.event_id AND c.player_key=json_extract(player.value,'$.key') AND c.action='claim'`:""}
    )
    SELECT n.event_id,n.division_id,n.position,n.name,CASE WHEN EXISTS(
      SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails m ON m.account_id=a.id AND m.verified_at IS NOT NULL
      WHERE a.person_id=n.person_id AND a.status='active'
    ) THEN n.person_id END AS linked FROM names n ORDER BY n.event_id,n.division_id,n.position,n.side`,[allowed]);
  for(const row of identities){
    const key=id(row.event_id,row.division_id), pairs=pairPlayers.get(key)??[];
    (pairs[Number(row.position)]??=[]).push({name:String(row.name),...(row.linked?{person:String(row.linked)}:{})});
    pairPlayers.set(key,pairs);
  }
  const snapshots=new Map(rows.map(row=>[String(row.slug),undefined as undefined|Awaited<ReturnType<typeof getPublicEvent>>]));
  for(const slug of snapshots.keys())snapshots.set(slug,await getPublicEvent(slug));
  function edition(row:Row,result:PublicRun,revision:number):PreviewEdition|undefined {
    const snapshot=snapshots.get(String(row.slug)),tier=snapshot?.tiers?.[String(row.division_id)];
    if(!tier||!snapshot)return;
    return {eventSlug:String(row.slug),event:snapshot.programme.title,divisionId:String(row.division_id),
      division:String(row.division_name),date:String(row.event_date),tier,result,revision,
      players:pairPlayers.get(id(row.event_id,row.division_id))??[]};
  }
  const current=target.public_json?edition(target,JSON.parse(String(target.public_json)) as PublicRun,Number(target.public_revision)):undefined;
  const verified=season.flatMap(row=>{
    const e=edition(row,JSON.parse(String(row.public_json)) as PublicRun,Number(row.public_revision));
    return e?[e]:[];
  });
  const state=target.state_json?JSON.parse(String(target.state_json)) as RunState:null;
  const complete=state?.pools?.knockout&&state.matches.length&&state.matches.every(m=>m.court&&m.outcome);
  const draft=complete&&state&&target.revision!==target.public_revision?edition(target,publicRun(state,
    livePoolTables(state).map(table=>({name:table.name,advances:table.advances,rows:table.rows.map(({entry,...r})=>({pair:entry.pair,...r}))}))),Number(target.revision)):undefined;
  return {eligible:!!snapshots.get(String(target.slug))?.tiers?.[division],
    current:current?{revision:current.revision,...projectMixedPoints(verified,current)}:null,
    draft:draft?{revision:draft.revision,...projectMixedPoints(verified,draft)}:null};
}
