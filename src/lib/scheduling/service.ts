import { queryD1 } from "../supporters-db.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { defaultPlan, parseScheduleBook, type ScheduleBook } from "./planner.ts";

const authorised=organiserPredicate("e.organisation_id");
export type ScheduleWorkspace={revision:number;book:ScheduleBook;eventRevision:number};

export async function scheduleReady() {
  const [row]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='wpu_event_schedule_drafts'");
  return row?.ready===1;
}

export async function loadSchedule(account:string,eventId:string):Promise<ScheduleWorkspace|null> {
  const [row]=await queryD1(`SELECT p.revision,p.plan_json,e.revision AS event_revision,json_extract(e.draft_json,'$.date') AS date
    FROM wpu_studio_events e LEFT JOIN wpu_event_schedule_drafts p ON p.event_id=e.id
    WHERE e.id=? AND ${authorised}`,[eventId,account]);
  if(!row)return null;
  if(row.revision===null)return {revision:0,eventRevision:Number(row.event_revision),book:{plans:[defaultPlan(String(row.date??""))]}};
  const book=parseScheduleBook(JSON.parse(String(row.plan_json)));
  if(!book)throw new Error("Invalid saved schedule");
  return {revision:Number(row.revision),eventRevision:Number(row.event_revision),book};
}

export async function saveSchedule(account:string,eventId:string,revision:number,book:ScheduleBook,eventRevision:number|null=null) {
  const [row]=await queryD1(`INSERT INTO wpu_event_schedule_drafts(event_id,revision,plan_json,actor_account_id)
    SELECT e.id,1,?,? FROM wpu_studio_events e WHERE e.id=? AND ${authorised} AND (? IS NULL OR e.revision=?)
      AND (?=0 OR EXISTS(SELECT 1 FROM wpu_event_schedule_drafts WHERE event_id=e.id))
    ON CONFLICT(event_id) DO UPDATE SET revision=wpu_event_schedule_drafts.revision+1,
      plan_json=excluded.plan_json,actor_account_id=excluded.actor_account_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE wpu_event_schedule_drafts.revision=? RETURNING revision`,[JSON.stringify(book),account,eventId,account,eventRevision,eventRevision,revision,revision]);
  if(row)return {status:"ok",revision:Number(row.revision)} as const;
  const [scope]=await queryD1(`SELECT 1 FROM wpu_studio_events e WHERE e.id=? AND ${authorised}`,[eventId,account]);
  return {status:scope?"stale":"missing"} as const;
}
