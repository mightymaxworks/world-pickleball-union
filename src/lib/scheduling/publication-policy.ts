import type {SchedulePublication} from "./planner.ts";

export const stagedScheduleKey="_scheduleVisibility";
export const stagedScheduleValue="staged-v1";
/** A server-owned creation marker, never returned in EventDraft or public programme.
 * Missing means legacy; never infer a new private policy for historic events. */
export function stagedScheduleSQL(draft:string){
  return `json_extract(${draft},'$._scheduleVisibility')='staged-v1'`;
}
export function scheduleStageSQL(draft:string,plan?:string){
  const fallback=`CASE WHEN ${stagedScheduleSQL(draft)} THEN 'private' ELSE 'fixtures' END`;
  return plan?`coalesce(json_extract(${plan},'$.publication.stage'),${fallback})`:fallback;
}
export function effectivePublication(previous:SchedulePublication|undefined,staged:boolean):SchedulePublication|undefined {
  return previous??(staged?{stage:"private",windows:[]}:undefined);
}
export function withStagedSchedule<T extends object>(draft:T){
  return {...draft,[stagedScheduleKey]:stagedScheduleValue};
}
/** Preserve the server marker while replacing the editable draft; API parsing
 * strips unknown properties, so callers cannot add/remove the marker. */
export const preserveSchedulePolicySQL=`json_patch(?, CASE WHEN ${stagedScheduleSQL("draft_json")}
  THEN '{"_scheduleVisibility":"staged-v1"}' ELSE '{}' END)`;
