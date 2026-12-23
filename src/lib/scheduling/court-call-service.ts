import {getEvent,getPublicEvent} from "../events/service.ts";
import {approvedHostEvent} from "../events/host-onboarding.ts";
import {isManagedPilotEvent,isTeamAcceptanceEvent} from "../events/tournament-test-event.ts";
import {readLaunchReadiness} from "../events/launch-service.ts";
import {localizedEventField} from "../events/display-copy.ts";
import {queryD1} from "../supporters-db.ts";
import {readDisplayFeed} from "../public-events/display-feed-service.ts";
import {matchReference} from "../tournaments/match-reference.ts";
import {matchInPlay,type RunState} from "../tournaments/round-robin.ts";
import {resolveCourt} from "../tournaments/court-board.ts";
import {loadSchedule} from "./service.ts";
import {liveBookingsForTeams,teamBookingsForLive,liveCourtRevisionGuard,teamCourtRevisionGuard} from "./shared-court-service.ts";
import {rotationCourtCondition,rotationCourtParameters} from "./rotation-court-lease.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {venueMinute} from "./court-recommendations.ts";
import {emptyCallReview,reviewCourtCalls,type CallBooking,type CallReview} from "./court-calls.ts";
import {isSourceMarker,unknownImported,participantOverlap} from "./participant-overlap.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";

export type ReviewStatus="ready"|"notPublished"|"launch"|"incomplete"|"notDueDay"|"noSchedule";
export type LiveCallReview=CallReview & {title:string;status:ReviewStatus;checkedAt:string;timezone:string};

/** Only a read-only readiness review in this release. Every future real dispatch
 * must atomically recheck the same guards when acquiring its server-side lease. */
export async function readCourtCallReview(account:string,event:string,locale:WaypointLocale):Promise<LiveCallReview|null>{
  const record=await getEvent(account,event);
  if(!record)return null;
  const publicEvent=record.publishedRevision===null?null:await getPublicEvent(record.slug);
  const programme=publicEvent?.programme??record.draft;
  const now=new Date().toISOString();
  const base={title:localizedEventField(programme,"title",locale),timezone:programme.timezone,checkedAt:now};
  const result=(status:ReviewStatus,review=emptyCallReview()):LiveCallReview=>({...base,status,...review});
  if(!publicEvent||programme.community)return result("notPublished");
  if(!isManagedPilotEvent(event)&&!await approvedHostEvent(event))return result("incomplete");
  const [workspace,launch]=await Promise.all([loadSchedule(account,event),readLaunchReadiness(account,event)]);
  if(!workspace?.revision)return result("noSchedule");
  // New court calls deliberately require an explicit publication stage. Legacy
  // schedule visibility alone isn't enough to authorise a spoken announcement.
  if(workspace.book.publication?.stage!=="fixtures")return result("notPublished");
  if(!launch||!launch.active&&(!launch.confirmed||launch.blockers.length))return result("launch");
  const plan=workspace.book.plans[0], clock=venueMinute(now,programme.timezone);
  if(!clock||!plan.days.includes(clock.date))return result("notDueDay");
  const [live,feed]=await Promise.all([liveBookingsForTeams(account,event),readDisplayFeed(record.slug,"en")]);
  if(!feed||feed.timezone!==programme.timezone||!live.workspace||live.workspace.revision!==workspace.revision||
    live.workspace.eventRevision!==workspace.eventRevision||workspace.eventRevision!==record.revision)return result("incomplete");
  const teamDivision=programme.divisions.some(d=>d.kind==="team");
  const rotationDivision=programme.divisions.some(d=>d.format==="rotational-doubles");
  const [teamTable]=await queryD1("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='wpu_private_team_editions'");
  if(teamDivision&&(!teamTable?.ok||!isTeamAcceptanceEvent(event))||rotationDivision&&!live.rotation.enabled)return result("incomplete");
  const team=teamTable?.ok?await teamBookingsForLive(event):{bookings:[],revision:0,openLines:0};
  if(team.openLines>0||live.rows.some(r=>String(r.time_zone)!==programme.timezone||
    !programme.divisions.some(d=>d.id===r.division_id)))return result("incomplete");
  const ready=new Map<string,{code:string;ready:boolean}>();
  for(const row of live.rows){
    const division=String(row.division_id),state=JSON.parse(String(row.state_json)) as RunState;
    // Cannot know occupancy for a started fixture missing its booking.
    if(state.matches.some(m=>matchInPlay(m)&&(!m.court||!m.time||!resolveCourt(plan,m))))return result("incomplete");
    for(const m of state.matches){
      const a=state.pairs[m.a],b=state.pairs[m.b];
      const expected=state.entrantKind==="singles"?1:2;
      const entries=a&&b&&a.id!==b.id?[a,b]:[];
      const confirmed=entries.length===2&&!participantOverlap(live.players.get(entries[0].id)??[],live.players.get(entries[1].id)??[])&&entries.every(p=>{
        const keys=live.players.get(p.id)??[];
        return state.checkedIn.includes(p.id)&&!keys.includes(unknownImported)&&new Set(keys.filter(k=>!isSourceMarker(k))).size>=expected;
      });
      ready.set(JSON.stringify([division,m.id]),{code:matchReference(record.slug,division,m.id),ready:confirmed&&
        !m.officialFlag&&!m.officialReport&&!m.rally&&!m.finishedAt&&!m.outcome&&!matchInPlay(m)&&
        !(m.stage!=="knockout"&&state.pools?.knockout)});
    }
  }
  const bookings:CallBooking[]=[
    ...live.bookings.map(b=>({...b,...(ready.get(JSON.stringify([b.division,b.id]))??{ready:false})})),
    // Team and rotational fixtures are occupancy evidence only in v12a.
    ...team.bookings.map(b=>({...b,ready:false})),
    ...live.rotation.bookings.map(b=>({...b,ready:false})),
  ];
  if(bookings.some(b=>b.status==="playing"&&!resolveCourt(plan,b)))return result("incomplete");
  // A non-reconciled snapshot may never produce a recommendation. The identity
  // mapping was used solely inside the server and isn't part of the response.
  const [guard]=await queryD1(`SELECT 1 AS ok FROM wpu_studio_events e JOIN wpu_event_schedule_drafts p ON p.event_id=e.id
    WHERE e.id=? AND e.revision=? AND e.published_revision=? AND p.revision=? AND e.published_json IS NOT NULL
    AND ${organiserPredicate("e.organisation_id")} AND ${liveCourtRevisionGuard("e.id") }=?
    ${teamTable?.ok?"AND "+teamCourtRevisionGuard("e.id")+"=?":""} ${rotationCourtCondition(live.rotation,"e.id")}`,
    [event,record.revision,record.publishedRevision,workspace.revision,account,live.guard,...(teamTable?.ok?[team.revision]:[]),...rotationCourtParameters(live.rotation)]);
  const current=guard?await getEvent(account,event):null;
  if(!current||current.revision!==record.revision||current.publishedRevision!==record.publishedRevision)return result("incomplete");
  return result("ready",reviewCourtCalls({bookings,published:feed.matches.map(({code,date,time,court,status})=>({code,date,time,court,status})),plan,now,day:clock.date,minute:clock.minute}));
}
