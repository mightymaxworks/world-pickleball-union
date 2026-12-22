import {withAcceptanceDisplayCopy} from "./display-copy.ts";
import {teamProgrammeSummary} from "./acceptance-consistency.ts";
import { communityReady } from "./community-service.ts";
import { managedPilotPublishIssues } from "./managed-pilot.ts";
import {isFirstEndToEndAcceptanceEvent,isAcceptanceEvent,isManagedPilotEvent,pilotEventId,pilotOrganiserPrefix} from "./tournament-test-event.ts";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { queryD1 } from "../supporters-db.ts";
import { eventSlug, isEventSlug, parseDraft, publicProgramme, publishIssues, hasMixedRotationDivisions, type EventDraft, type EventRecord, type Organisation, type PublicEvent, type PublishRecovery } from "./model.ts";

import { organiserPredicate as eligible } from "./organiser-scope.ts";
import { checkPrivateRosters, externalRosterReceiptSQL } from "../entries/external-roster.ts";
import { LOCAL_SANCTION_POLICY } from "./sanction.ts";
import {mixedRotationProgrammeReady} from "../tournaments/rotation-division-publication.ts";
import { publishedSanctions } from "./sanction-service.ts";
import { checkVenueSelection } from "../venues/service.ts";
import { preserveSchedulePolicySQL, withStagedSchedule } from "../scheduling/publication-policy.ts";

export async function eventStudioReady() {
  const [row] = await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_studio_events','wpu_studio_event_audit')");
  return row?.n===2;
}

export async function listOrganisations(account: string): Promise<Organisation[]> {
  return (await queryD1(`SELECT o.id,o.name FROM wpu_organisations o WHERE ${eligible("o.id")} ORDER BY o.name,o.id`,[account]))
    .map(row=>({id:String(row.id),name:String(row.name)}));
}

function toRecord(row: Record<string,unknown>): EventRecord {
  const draft = parseDraft(JSON.parse(String(row.draft_json)));
  if (!draft) throw new Error("Invalid stored event draft");
  return { id:String(row.id), organisation:{id:String(row.organisation_id),name:String(row.organiser)},
    slug:String(row.slug), revision:Number(row.revision), publishedRevision:row.published_revision===null ? null : Number(row.published_revision),
    draft, updatedAt:String(row.updated_at),...(row.archived===1?{archived:true}:{}) };
}

const eventFields = `SELECT e.id,e.organisation_id,o.name AS organiser,e.slug,e.revision,
 e.draft_json,e.published_revision,e.updated_at FROM wpu_studio_events e
 JOIN wpu_organisations o ON o.id=e.organisation_id`;

export async function eventArchiveReady() {
  const [row]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='wpu_studio_event_archives'");
  return row?.n===1;
}

export async function listEvents(account: string) {
  // Empty result is also the response for accounts which lost their scope.
  const fields=await eventArchiveReady()
    ? eventFields.replace("FROM wpu_studio_events",",EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id) AS archived FROM wpu_studio_events")
    : eventFields;
  return (await queryD1(`${fields} WHERE ${eligible("e.organisation_id")}
    ORDER BY ${fields===eventFields?"":"archived,"}e.updated_at DESC,e.id LIMIT 100`,[account])).map(toRecord);
}

export async function getEvent(account: string, id: string) {
  const available=await eventArchiveReady();
  const [row] = await queryD1(`${eventFields} WHERE e.id=? AND ${eligible("e.organisation_id")}
    ${available?"AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)":""}`,[id,account]);
  return row ? toRecord(row) : null;
}

export async function createEvent(account: string, organisation: string, draft: EventDraft, stageSchedule=false) {
  if(draft.community&&!await communityReady())return null;
  if(!await checkVenueSelection(account,organisation,draft))return null;
  const uuid=randomUUID(),id=organisation.startsWith(pilotOrganiserPrefix)?pilotEventId(uuid):uuid;
  const rows=await queryD1(`INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id)
    SELECT ?,o.id,?,?,? FROM wpu_organisations o WHERE o.id=? AND ${eligible("o.id")}
    RETURNING id`,[id,eventSlug(draft.title,id),JSON.stringify(stageSchedule&&!isManagedPilotEvent(id)?withStagedSchedule(draft):draft),account,organisation,account]);
  return rows.length ? getEvent(account,id) : null;
}

// Registration snapshots define what existing entrants signed up for.
async function registeredPublishDraft(current:EventRecord){
  if(current.publishedRevision===null)return;
  const [table]=await queryD1("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='wpu_event_registration'");
  if(!table)return;
  const rows=await queryD1(`SELECT division_id,division_name,division_json,event_date,venue,time_zone
    FROM wpu_event_registration WHERE event_id=? ORDER BY division_id`,[current.id]);
  if(!rows.length)return;
  const [first]=rows;
  if(rows.some(r=>r.event_date!==first.event_date||r.venue!==first.venue||r.time_zone!==first.time_zone))return;
  const keep:string[]=[], d=current.draft;
  if(d.date!==first.event_date)keep.push("Event date · "+String(first.event_date));
  if(d.venue!==first.venue)keep.push("Venue · "+String(first.venue));
  if(d.timezone!==first.time_zone)keep.push("Time zone · "+String(first.time_zone));
  const published=publicProgramme(d).divisions;
  const locked=new Map(rows.map(r=>[String(r.division_id),JSON.parse(String(r.division_json))]));
  const divisions=d.divisions.map(x=>locked.get(x.id)??x);
  for(const row of rows){
    const original=published.find(x=>x.id===row.division_id);
    if(!original)divisions.push(locked.get(String(row.division_id)));
    if(!original||JSON.stringify(original)!==row.division_json)
      keep.push(String(row.division_name)+(original?" · registered division settings":" · keep this division"));
  }
  if(!keep.length)return;
  const draft=parseDraft({...d,date:first.event_date,venue:first.venue,timezone:first.time_zone,divisions,...(d.venue!==first.venue?{venueId:undefined,venueCourtIds:undefined}:{})});
  if(!draft||publishIssues(draft).length)return;
  const programme=publicProgramme(draft);
  if(programme.divisions.some(x=>locked.has(x.id)&&!isDeepStrictEqual(x,locked.get(x.id))))return;
  // Keep the original key order if an older public snapshot used a different order.
  programme.divisions=programme.divisions.map(x=>locked.get(x.id)??x);
  const token=createHash("sha256").update(JSON.stringify([current.id,current.revision,current.publishedRevision,rows])).digest("hex");
  return {draft,programme,recovery:{token,keep} satisfies PublishRecovery};
}

export async function changeEvent(account: string, id: string, revision: number, action: "save" | "publish" | "unpublish", draft?: EventDraft, recoveryToken?:string) {
  const current=await getEvent(account,id);
  if (!current) return { status:"missing" as const };
  if(current.draft.community&&!await communityReady())return {status:"missing" as const};
  if (current.revision!==revision) return { status:"stale" as const };
  if (action==="save" && draft?.community?.kind!==current.draft.community?.kind)
    return { status:"invalid" as const, issues:["Create a new event to change the event type."] };
  if (action==="save" && !draft) return { status:"invalid" as const, issues:["Draft is missing."] };
  if(action==="save"&&draft&&!await checkVenueSelection(account,current.organisation.id,draft))return {status:"invalid" as const,issues:["Select an available venue and its courts, or enter a one-off event venue."]};
  const restored=action==="publish"?await registeredPublishDraft(current):undefined;
  if(action==="publish"&&restored&&!recoveryToken)
    return {status:"invalid" as const,issues:["Some settings are locked because players already registered. The public page hasn’t changed."],recovery:restored.recovery};
  if(recoveryToken&&restored?.recovery.token!==recoveryToken)
    return {status:"invalid" as const,issues:["The settings changed since you reviewed them. No changes were published. Close this review and reopen it to see the latest settings."]};
  const recover=!!(restored&&recoveryToken);
  let mixedRotation=false;
  let acceptanceTeamRevision:number|undefined;
  if (action==="publish") {
    const programme=recover?restored!.draft:current.draft;
    mixedRotation=hasMixedRotationDivisions(programme)&&await mixedRotationProgrammeReady();
    const issues=publishIssues(programme,mixedRotation);
    if(isManagedPilotEvent(id)&&!programme.community){
      issues.push(...managedPilotPublishIssues(programme.divisions,mixedRotation));
      const team=programme.divisions.find(d=>d.kind==="team");
      if(current.publishedRevision!==null||team){
        const [saved]=await queryD1(`SELECT e.published_json,
          (SELECT json_extract(x.state_json,'$.eventDate') FROM wpu_private_team_editions x
           WHERE x.event_id=e.id ORDER BY x.revision DESC LIMIT 1) AS team_date,
          (SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id) AS team_revision,
          (SELECT json_extract(x.state_json,'$.format') FROM wpu_private_team_editions x
           WHERE x.event_id=e.id ORDER BY x.revision DESC LIMIT 1) AS team_format,
          (SELECT json_array_length(x.state_json,'$.registration') FROM wpu_private_team_editions x
           WHERE x.event_id=e.id ORDER BY x.revision DESC LIMIT 1) AS team_count
          FROM wpu_studio_events e WHERE e.id=? AND ${eligible("e.organisation_id")}`,[id,account]);
        const prior=typeof saved?.published_json==="string"?parseDraft(JSON.parse(saved.published_json).programme):null;
        const priorTeam=prior?.divisions.find(d=>d.kind==="team");
        if(priorTeam&&(priorTeam.id!==team?.id||priorTeam.name!==team.name||
          prior?.date!==programme.date||prior?.timezone!==programme.timezone||prior?.venue!==programme.venue))
          issues.push("Keep the published team division, date, venue and time zone. Create a separate test event to try a different setup.");
        if(team&&saved?.team_date&&saved.team_date!==programme.date)issues.push("The event date must match the saved team setup.");
        // The dedicated first acceptance fixture must not advertise a different
        // format/field from its saved team desk. Do not retrospectively change
        // publication rules for existing managed or protected events.
        if(team&&isFirstEndToEndAcceptanceEvent(id)){
          const summary=teamProgrammeSummary(saved?.team_format,saved?.team_count);
          if(!summary||summary.format!==team.format||summary.capacity!==team.capacity||typeof saved?.team_revision!=="number")
            issues.push("Save the team desk rules and matching public division before publishing.");
          else acceptanceTeamRevision=saved.team_revision;
        }
      }
    }
    if (issues.length) return { status:"invalid" as const, issues };
    if (current.publishedRevision===current.revision) return { status:"ok" as const,event:current };
  }
  if (action==="unpublish" && current.publishedRevision===null) return { status:"ok" as const,event:current };
  const rosterCheck=action==="publish"?await checkPrivateRosters(account,id,(recover?restored!.draft:current.draft).divisions,(recover?restored!.draft:current.draft).date):undefined;
  if(rosterCheck?.issues.length)return {status:"invalid" as const,issues:rosterCheck.issues};
  const mutation=action==="save" ? `draft_json=${preserveSchedulePolicySQL}, revision=revision+1`
    : action==="publish" ? (recover?`draft_json=${preserveSchedulePolicySQL}, revision=revision+1, published_revision=revision+1, `:"published_revision=revision, ")+"published_json=?, published_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')"
    : "published_json=NULL, published_revision=NULL, published_at=NULL";
  const params=action==="save" ? [JSON.stringify(draft)] : action==="publish"
    ? [...(recover?[JSON.stringify(restored!.draft)]:[]),JSON.stringify({organiser:current.organisation.name,programme:recover?restored!.programme:publicProgramme(current.draft),sanctionPolicy:LOCAL_SANCTION_POLICY,...(mixedRotation?{mixedRotationProgrammeVersion:1}:{})})] : [];
  // Revision protects concurrent edits, and the public version comparison protects
  // publish/unpublish races. Scope is checked in the write statement itself.
  const result=await queryD1(`UPDATE wpu_studio_events SET ${mutation}, actor_account_id=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id=? AND revision=? AND published_revision IS ? AND ${eligible("wpu_studio_events.organisation_id")}
    ${rosterCheck?`AND ${externalRosterReceiptSQL("wpu_studio_events")}=?`:""}
    ${acceptanceTeamRevision!==undefined?`AND (SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=wpu_studio_events.id)=?`:""} RETURNING id`,
    [...params,account,id,revision,current.publishedRevision,account,...(rosterCheck?[rosterCheck.version]:[]),...(acceptanceTeamRevision!==undefined?[acceptanceTeamRevision]:[])]).catch((error:unknown)=>{
      if(error instanceof Error){
        if(error.message.includes("release private rotation courts first"))return {issue:action==="publish"&&mixedRotation?"Release unstarted rotation court reservations, publish the mixed programme, then reserve courts again. Started private rotations cannot be moved.":"Release the private rotation court reservations before changing event rules."};
        if(error.message.includes("mixed rotation programme changed"))return {issue:"The mixed programme changed. Review the saved event before publishing."};
        if(error.message.includes("community attendance locks published event settings"))
          return {issue:"Keep the registered event’s date, venue, time zone and entry mode, and retain enough places for current attendees."};
        if(error.message.includes("archived event cannot be published"))return {issue:"This event is archived. Restore the event from Deleted before publishing."};
        if(error.message.includes("imported roster locks published division rules"))return {issue:"This event has an imported roster. The existing public page was not changed."};
        if(error.message.includes("locks published division rules"))return {issue:action==="unpublish"?
          "The public page is still online. Pause new entries and resolve active entries before taking it offline.":
          "The previous page is still public. Registration locks the division rules, date, venue and time zone. Keep those fields unchanged and publish again."};
      }
      throw error;
    });
  if ("issue" in result) return {status:"invalid" as const,issues:[result.issue]};
  const event=await getEvent(account,id);
  if (!event) return { status:"missing" as const };
  return result.length ? {status:"ok" as const,event} : {status:"stale" as const};
}

export async function setEventArchived(account:string,id:string,revision:number,archive:boolean) {
  if(!await eventArchiveReady())return "unavailable";
  const params=[id,revision,account];
  if(!archive){
    const rows=await queryD1(`DELETE FROM wpu_studio_event_archives WHERE event_id IN (
      SELECT e.id FROM wpu_studio_events e WHERE e.id=? AND e.revision=? AND ${eligible("e.organisation_id")}
    ) RETURNING event_id`,params);
    return rows.length?"ok":"conflict";
  }
  try{
    const [rotation]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='wpu_rotation_active_allocations'");
    const rows=await queryD1(`INSERT INTO wpu_studio_event_archives(event_id,actor_account_id)
      SELECT e.id,? FROM wpu_studio_events e WHERE e.id=? AND e.revision=? AND ${eligible("e.organisation_id")}
      ${rotation?.ready===1?"AND NOT EXISTS(SELECT 1 FROM wpu_rotation_active_allocations a WHERE a.event_id=e.id AND a.active=1)":""}
      ON CONFLICT(event_id) DO NOTHING RETURNING event_id`,[account,...params]);
    return rows.length?"ok":"conflict";
  }catch(error){
    if(error instanceof Error&&error.message.includes("event has WPU entry history"))return "entries";
    throw error;
  }
}

export async function getPublicEvent(slug: string): Promise<PublicEvent | null> {
  if (!isEventSlug(slug)) return null;
  const [row]=await queryD1(`SELECT e.id,e.published_json FROM wpu_studio_events e
    JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
    WHERE e.slug=? AND e.published_json IS NOT NULL`,[slug]);
  if (!row) return null;
  const snapshot=JSON.parse(String(row.published_json));
  const programme=parseDraft(snapshot?.programme);
  if (!programme || typeof snapshot.organiser!=="string") return null;
  const tiers=snapshot.rotationVerifiedVersion!==1&&programme.divisions.length&&!isAcceptanceEvent(String(row.id)) ? await publishedSanctions(String(row.id),programme,snapshot.sanctionPolicy) : {};
  return { organiser:snapshot.organiser,programme:publicProgramme(withAcceptanceDisplayCopy(programme,isFirstEndToEndAcceptanceEvent(String(row.id)))),tiers,...(isAcceptanceEvent(String(row.id))?{testEvent:true}:{}) };
}



