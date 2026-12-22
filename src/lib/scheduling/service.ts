import {readRotationCourtLease,rotationCourtCondition,rotationCourtParameters} from "./rotation-court-lease.ts";
import { queryD1 } from "../supporters-db.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { defaultPlan, parseScheduleBook, type ScheduleBook } from "./planner.ts";
import { effectivePublication, stagedScheduleSQL } from "./publication-policy.ts";
import { getVenue, venuesReady } from "../venues/service.ts";

const authorised=organiserPredicate("e.organisation_id");
export type ScheduleWorkspace={revision:number;book:ScheduleBook;eventRevision:number;neverPublished?:boolean};

export async function scheduleReady() {
  const [row]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='wpu_event_schedule_drafts'");
  return row?.ready===1;
}

export async function loadSchedule(account:string,eventId:string):Promise<ScheduleWorkspace|null> {
  const [row]=await queryD1(`SELECT p.revision,p.plan_json,e.revision AS event_revision,e.organisation_id,e.draft_json,json_extract(e.draft_json,'$.date') AS date,
    (e.published_revision IS NULL AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_audit a WHERE a.event_id=e.id AND a.action IN ('published','unpublished'))) AS never_published, ${stagedScheduleSQL("e.draft_json")} AS staged_schedule
    FROM wpu_studio_events e LEFT JOIN wpu_event_schedule_drafts p ON p.event_id=e.id
    WHERE e.id=? AND ${authorised}`,[eventId,account]);
  if(!row)return null;
  if(row.revision===null){
    const plan=defaultPlan(String(row.date??""));
    const draft=(typeof row.draft_json==="string"?JSON.parse(row.draft_json):{}) as {venueId?:string;venueCourtIds?:string[]};
    // Only initialise an unsaved event plan. Never rewrite an existing event's
    // court identity, assignments, availability or publication.
    if(draft.venueId&&Array.isArray(draft.venueCourtIds)&&await venuesReady()){
      const venue=await getVenue(account,String(row.organisation_id),draft.venueId);
      if(venue){
        const courts=venue.courts.filter(c=>draft.venueCourtIds!.includes(c.id));
        if(courts.length===draft.venueCourtIds.length&&courts.length<=16){
          plan.courts=courts;
          plan.windows=plan.days.flatMap(date=>courts.map(c=>({date,court:c.id,start:540,end:1020})));
        }
      }
    }
    return {revision:0,eventRevision:Number(row.event_revision),book:{plans:[plan],...(row.staged_schedule===1?{publication:effectivePublication(undefined,true)}:{})},neverPublished:row.never_published===1};
  }
  const book=parseScheduleBook(JSON.parse(String(row.plan_json)));
  if(!book)throw new Error("Invalid saved schedule");
  return {revision:Number(row.revision),eventRevision:Number(row.event_revision),book:row.staged_schedule===1?{...book,publication:effectivePublication(book.publication,true)}:book};
}

export async function saveSchedule(account:string,eventId:string,revision:number,book:ScheduleBook,eventRevision:number|null=null,requireUnpublished=false) {
  const rotation=await readRotationCourtLease(eventId);
  if(rotation.bookings.length)return {status:"court-in-use"} as const;
  const [runTable]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='wpu_tournament_runs'");
  // Check live references inside the same statement as the plan write. An older
  // name-only booking must be attached to its ID before the court can be renamed.
  const liveReferences=`EXISTS (SELECT 1 FROM wpu_tournament_runs x
    JOIN json_each(x.state_json,'$.matches') m WHERE x.event_id=e.id AND json_extract(m.value,'$.time') IS NOT NULL AND
    ( (json_extract(m.value,'$.courtId') IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM json_each(?,'$.plans[0].courts') c WHERE json_extract(c.value,'$.id')=json_extract(m.value,'$.courtId')))
      OR (json_extract(m.value,'$.courtId') IS NULL AND EXISTS (
      SELECT 1 FROM wpu_event_schedule_drafts old JOIN json_each(old.plan_json,'$.plans[0].courts') c
      WHERE old.event_id=e.id AND lower(trim(json_extract(c.value,'$.name')))=lower(trim(json_extract(m.value,'$.court')))
      AND NOT EXISTS (SELECT 1 FROM json_each(?,'$.plans[0].courts') new
        WHERE json_extract(new.value,'$.id')=json_extract(c.value,'$.id')
        AND lower(trim(json_extract(new.value,'$.name')))=lower(trim(json_extract(c.value,'$.name')))))) ))`;
  const json=JSON.stringify(book);
  const [row]=await queryD1(`INSERT INTO wpu_event_schedule_drafts(event_id,revision,plan_json,actor_account_id)
    SELECT e.id,1,?,? FROM wpu_studio_events e WHERE e.id=? AND ${authorised} AND (? IS NULL OR e.revision=?)
      AND (?=0 OR EXISTS(SELECT 1 FROM wpu_event_schedule_drafts WHERE event_id=e.id))
      AND (?=0 OR e.published_json IS NULL AND e.published_revision IS NULL
        AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_audit a WHERE a.event_id=e.id AND a.action IN ('published','unpublished')))
    ${runTable?.ready===1?`AND NOT ${liveReferences}`:""} ${rotationCourtCondition(rotation,"e.id")}
    ON CONFLICT(event_id) DO UPDATE SET revision=wpu_event_schedule_drafts.revision+1,
      plan_json=excluded.plan_json,actor_account_id=excluded.actor_account_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE wpu_event_schedule_drafts.revision=? RETURNING revision`,[json,account,eventId,account,eventRevision,eventRevision,revision,requireUnpublished?1:0,...(runTable?.ready===1?[json,json]:[]),...rotationCourtParameters(rotation),revision]);
  if(row)return {status:"ok",revision:Number(row.revision)} as const;
  const [scope]=await queryD1(`SELECT 1 FROM wpu_studio_events e WHERE e.id=? AND ${authorised}`,[eventId,account]);
  if(scope&&runTable?.ready===1&&await queryD1(`SELECT e.id FROM wpu_studio_events e WHERE e.id=? AND ${authorised} AND ${liveReferences}`,
    [eventId,account,json,json]).then(rows=>rows.length))
    return {status:"court-in-use"} as const;
  return {status:scope?"stale":"missing"} as const;
}
