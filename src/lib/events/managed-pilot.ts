import { type Division } from "./competition.ts";
import { divisionLiveAvailability } from "../tournaments/live-availability.ts";

export function managedPilotPublishIssues(divisions: readonly Division[]): string[] {
  if(!divisions.length)return ["Add a singles or doubles division before publishing the test event."];
  return divisions.flatMap(division=>{
    if(division.kind==="team")return [division.name+" · The team desk is not enabled for this test workspace. Rehearse the configuration without publishing it."];
    const availability=divisionLiveAvailability(division,{singlesLive:true,fee:0});
    return availability.status==="supported"?[]:[division.name+" · "+availability.reason];
  });
}
