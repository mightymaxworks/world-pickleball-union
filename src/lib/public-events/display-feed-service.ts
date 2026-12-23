import {eventStudioReady,getPublicEvent} from "../events/service.ts";
import {isEventSlug} from "../events/model.ts";
import {localizedDivisionName,localizedEventField} from "../events/display-copy.ts";
import {publicHostSchedule} from "../events/host-onboarding.ts";
import {matchDay} from "../tournaments/match-day.ts";
import {publicCourtName,publicMatchDetail} from "../waypoint/public-messages.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";
import {projectDisplayMatches,type DisplayFeed} from "./display-feed.ts";

// The same public event and schedule scope used by the spectator page.
// Neither a guessed match code nor possession of an organiser cookie bypasses
// a private programme, unpublished fixtures, or the pilot/host restrictions.
export async function readDisplayFeed(slug:string,locale:WaypointLocale):Promise<DisplayFeed|null>{
 if(!isEventSlug(slug))return null;
 if(!await eventStudioReady())throw Error("Event schema unavailable");
 const event=await getPublicEvent(slug);
 if(!event||event.programme.community)return null;
 const host=await publicHostSchedule(slug);
 if(!event.testEvent&&!host)return null;
 const schedule=await matchDay({slug,host,hasTeam:event.programme.divisions.some(d=>d.kind==="team")});
 if(!schedule)throw Error("Public schedule unavailable");
 const {programme}=event;
 return {version:1,slug,locale,title:localizedEventField(programme,"title",locale),date:programme.date,timezone:schedule.timezone,generatedAt:new Date().toISOString(),
  matches:projectDisplayMatches(schedule.rows,{
   court:name=>publicCourtName(locale,name),
   division:name=>localizedDivisionName(name,locale,programme.displayCopy,programme.divisions.find(d=>d.name===name)?.id),
   detail:name=>publicMatchDetail(locale,name)
  })};
}
