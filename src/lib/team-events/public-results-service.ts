import { tournamentTestEventId } from "../events/tournament-test-event.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { queryD1 } from "../supporters-db.ts";
import type { TeamCorrection,TeamResultEdition } from "./publication.ts";

export async function publicTeamResult(slug:string,division?:string){
  const event=tournamentTestEventId();
  if(!event)return undefined;
  // Leave all other event result pages independent of the pilot storage, even
  // while the additive production schema is being installed.
  const [allowed]=await queryD1("SELECT id FROM wpu_studio_events WHERE id=? AND slug=? AND published_json IS NOT NULL",[event,slug]);
  if(!allowed)return undefined;
  const [row]=await queryD1(`SELECT json_extract(p.state_json,'$.publicTeamResult') AS result,
      json_extract(e.published_json,'$.programme.title') AS title
    FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
    JOIN wpu_private_team_editions p ON p.event_id=e.id AND p.action='publish-results'
    WHERE e.id=? AND e.slug=? AND e.published_json IS NOT NULL
    AND EXISTS (SELECT 1 FROM json_each(e.published_json,'$.programme.divisions') d
      WHERE json_extract(d.value,'$.kind')='team' AND json_extract(d.value,'$.id')=json_extract(p.state_json,'$.publicTeamResult.division'))
    ORDER BY p.revision DESC LIMIT 1`,[event,slug]);
  if(!row?.result)return undefined;
  const result=JSON.parse(String(row.result)) as TeamResultEdition;
  return !division||result.division===division?{title:String(row.title),result}:undefined;
}

export async function teamResultExport(account:string,event:string){
  if(event!==tournamentTestEventId())return undefined;
  const [current]=await queryD1(`SELECT e.slug, json_extract(p.state_json,'$.publicTeamResult') AS result,
      (SELECT json_extract(s.state_json,'$.teamCorrections') FROM wpu_private_team_editions s
        WHERE s.event_id=e.id ORDER BY s.revision DESC LIMIT 1) AS corrections,
      (SELECT MAX(revision) FROM wpu_private_team_editions s WHERE s.event_id=e.id) AS liveRevision
    FROM wpu_studio_events e JOIN wpu_private_team_editions p ON p.event_id=e.id AND p.action='publish-results'
    WHERE e.id=? AND ${organiserPredicate("e.organisation_id")} AND e.published_json IS NOT NULL
    ORDER BY p.revision DESC LIMIT 1`,[event,account]);
  if(!current?.result)return undefined;
  const history=await queryD1(`SELECT p.revision,p.recorded_at AS recordedAt,json_extract(p.state_json,'$.publicTeamResult.replaces') AS replaces
    FROM wpu_private_team_editions p JOIN wpu_studio_events e ON e.id=p.event_id
    WHERE p.event_id=? AND p.action='publish-results' AND p.revision<=? AND ${organiserPredicate("e.organisation_id")} ORDER BY p.revision`,
    [event,Number(current.liveRevision),account]);
  return {schemaVersion:1,slug:String(current.slug),liveRevision:Number(current.liveRevision),
    verifiedResults:JSON.parse(String(current.result)) as TeamResultEdition,
    corrections:current.corrections?JSON.parse(String(current.corrections)) as TeamCorrection[]:[],
    publications:history.map(row=>({revision:Number(row.revision),recordedAt:String(row.recordedAt),replaces:row.replaces==null?null:Number(row.replaces)}))};
}
