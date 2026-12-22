import { type Division } from "./competition.ts";
import { divisionLiveAvailability } from "../tournaments/live-availability.ts";

export function managedPilotPublishIssues(divisions: readonly Division[],mixedRotationAvailable=false): string[] {
  if(!divisions.length)return ["Add a singles, doubles or team division before publishing the test event."];
  const teams=divisions.filter(d=>d.kind==="team");
  if(teams.length>1)return ["Keep one team division per event. Configure the team format and field in the team desk."];
  return divisions.flatMap(division=>{
    if(division.kind==="rotational-doubles"&&mixedRotationAvailable&&divisions.some(d=>d.kind!=="rotational-doubles"))return [];
    if(division.kind==="team")return division.format==="double-elimination"?
      [division.name+" · Double elimination is rehearsal-only. Choose another format in the team desk."]:[];
    const availability=divisionLiveAvailability(division,{singlesLive:true,fee:0,standalone:true});
    return availability.status==="supported"?[]:[division.name+" · "+availability.reason];
  });
}

