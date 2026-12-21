import { scheduleStageSQL } from "../scheduling/publication-policy.ts";
import { scheduleEntryCapacity } from "./schedule-entry-capacity.ts";
import { matchReference, poolEntryLabels } from "./match-reference.ts";
import { defaultGameSettings, gameRuleLabel, liveStartingScores, pairKind, usesStartingScoreRules } from "../events/starting-score.ts";
import { approvedHostEvent } from "../events/host-onboarding.ts";
import { rallyPilotEnabled } from "./rally-pilot.ts";
import { changeRallyLog } from "./rally-command.ts";
import { readRallyEvent } from "./rally-score.ts";
import { currentStage } from "../team-events/tournament.ts";
import { deserializePrivateRun } from "../team-events/private-run.ts";
import { slotName } from "../team-events/fixture.ts";
import {isManagedPilotEvent,isTeamAcceptanceEvent,isAcceptanceEvent,acceptanceEventIds,pilotEventSQL} from "../events/tournament-test-event.ts";
import {retainWalkoverTime,walkoverTooEarly} from "./court-recovery.ts";
import { recommendOnTimeline,recommendOpenCourt,venueMinute,type AdvisoryMatch } from "../scheduling/court-recommendations.ts";
import { eventBookingPlayers } from "../scheduling/event-booking-players.ts";
import { isSourceMarker,participantOverlap } from "../scheduling/participant-overlap.ts";
import type { DivisionCloseout } from "./closeout.ts";
import { createHash } from "node:crypto";
import { readEventCourtMoves, type EventCourtChange } from "./event-court-plan.ts";
import { timeMinutes, timeText, parseScheduleBook, type Plan } from "../scheduling/planner.ts";
import { bookingOfficialPeople, divisionBookingPlayers, liveCourtRevisionGuard, liveBookingsForTeams, sharedCourtsEnabled, teamBookingsForLive, teamCourtRevisionGuard } from "../scheduling/shared-court-service.ts";
import {readRotationCourtLease,rotationCourtIssue,rotationCourtCondition,rotationCourtParameters} from "../scheduling/rotation-court-lease.ts";
import { officialBookingIssue, officialRoleOverlap, changedBookings, divisionBookings, moveRecoveryIssue, organiserCourtBoard, sharedCourtIssue, startRecoveryIssue, teamBookings } from "../scheduling/shared-courts.ts";
import { isStandaloneFormat, parseMatchFormats, parseScoreFormat } from "../events/competition.ts";
import { reviewScoreCorrection } from "./score-correction.ts";
import {readScoreReviewRequests,submitScoreReviewRequest} from "./score-review-requests.ts";
import { knockoutMatches, reservableKnockout, checkLiveKnockout, reviewLiveKnockoutAdjustment, groupScoresLocked, livePoolCounts, livePoolTables, MAX_POOL_PAIRS, MIN_POOL_PAIRS, moveLivePool, poolMatches, reviseLiveGroups, startLivePools } from "./live-pools.ts";
import { poolLabel } from "../rehearsal/pool-draw.ts";
import { readGroupEdit, sameGroups } from "./group-edits.ts";
import { parseLeagueScoring } from "./league.ts";
import { readCourtProposal, validateCourtProposal } from "./court-proposal.ts";
import { MAX_COURT_BATCH, resolveCourt, sameScheduledCourt, courtMinutes, courtMatchLocked, checkCourtBatch, checkCourtEdit, checkGeneratedCourtSchedule, readCourtBatch, readCourtEdit, type CourtRehearsalSnapshot } from "./court-board.ts";
import { loadSchedule, scheduleReady } from "../scheduling/service.ts";
import { queryD1 } from "../supporters-db.ts";
import { readExternalRoster } from "../entries/external-roster.ts";
import { claimedSportingResults } from "../entries/passport-claims.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { isEventId } from "../events/model.ts";
import { getPublicEvent } from "../events/service.ts";
import { calculateProvisionalAwards, markBestTen, pilotDiscipline, PROVISIONAL_POLICY, verifiedPlacements, type AwardEdition, type RankingPolicyInput, type SportingRecord, type SportingResult } from "./sporting-record.ts";
import { projectRoundPoints } from "./round-ranking-preview.ts";
import { nextPlayerMatch, type PlayerMatch } from "./player-match.ts";
import { liveDeskFormats } from "./live-availability.ts";
import { externalRosterEnabled, registeredEntrant, singlesRunEnabled, type EntrantKind } from "./entrant.ts";
import { createStandaloneKnockout, MAX_KNOCKOUT_ENTRANTS, MIN_KNOCKOUT_ENTRANTS } from "./standalone-knockout.ts";
import { canUpdateMatchRules, fixtureScoringRules, fixtureUsesScoringRules, matchBestOf, seriesLabel, knockoutRuleKey, knockoutRuleLabels, assignCourts, circleDraw, emptyRun, lockedKnockout, MAX_PAIRS, MIN_PAIRS, matchInPlay, officialFlagLabel, officialFlags, type OfficialFlag, parseOutcome, publicRun, type Outcome, type PublicPool, type PublicRun, type RunState } from "./round-robin.ts";

const poolFormat="json_extract(r.division_json,'$.format')='pools'";
const rosterType=(kind:EntrantKind)=>kind==="singles"?"r.kind='singles'":"r.kind IN ('doubles','mens-doubles','womens-doubles','mixed')";
const entryShape=(kind:EntrantKind)=>kind==="singles"?"t.partner_id IS NULL":"t.partner_id IS NOT NULL";
const eligible=(kind:EntrantKind,standalone=false)=>standalone?
  `${rosterType(kind)} AND r.fee_minor=0 AND r.capacity BETWEEN ${MIN_KNOCKOUT_ENTRANTS} AND ${MAX_KNOCKOUT_ENTRANTS} AND (json_extract(r.division_json,'$.format')='single-elimination' OR
    (${pilotEventSQL("e.id")} AND json_extract(r.division_json,'$.format')='double-elimination'))` :
  `${rosterType(kind)} AND (${Object.entries(liveDeskFormats).map(([format,rule])=>
    `(${rule.freeOnly?"r.fee_minor=0 AND ":""}r.capacity BETWEEN ${rule.min} AND ${rule.max} AND json_extract(r.division_json,'$.format')='${format}')`).join(" OR ")})`;
const fromRegistration="FROM wpu_event_registration r JOIN wpu_studio_events e ON e.id=r.event_id";
const runScope=(kind:EntrantKind,standalone=false)=>`r.event_id=? AND e.published_json IS NOT NULL AND ${eligible(kind,standalone)} AND ${organiserPredicate("e.organisation_id")}`;
const activeOffers="EXISTS(SELECT 1 FROM wpu_event_entries t WHERE t.event_id=r.event_id AND t.division_id=r.division_id AND t.status='offered' AND t.hold_until>unixepoch())";

export async function tournamentRunReady() {
  const [row]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_tournament_runs','wpu_tournament_run_audit')");
  return row?.n===2;
}

export async function runChoices(account:string,event:string,entrantKind:EntrantKind="doubles",standalone=false) {
  const scoped=runScope(entrantKind,standalone);
  return (await queryD1(`SELECT r.division_id,r.division_name,json_extract(r.division_json,'$.format') AS format,coalesce(x.revision,0) AS revision,x.public_revision
    ${fromRegistration} LEFT JOIN wpu_tournament_runs x ON x.event_id=r.event_id AND x.division_id=r.division_id
    WHERE ${scoped} ORDER BY r.division_name,r.division_id`,[event,account])).map(r=>({
    id:String(r.division_id),name:String(r.division_name),started:Number(r.revision)>0,published:r.public_revision!=null,...(standalone&&isStandaloneFormat(r.format)?{format:r.format}:{}),
  }));
}

export async function eventRunChoices(account:string,event:string,includeSingles:boolean) {
  const standalone=isManagedPilotEvent(event);
  const [doubles,singles,knockoutDoubles,knockoutSingles]=await Promise.all([
    runChoices(account,event),includeSingles?runChoices(account,event,"singles"):[],
    standalone?runChoices(account,event,"doubles",true):[],standalone&&includeSingles?runChoices(account,event,"singles",true):[],
  ]);
  return [
    ...doubles.map(d=>({...d,entrantKind:"doubles" as const})),
    ...singles.map(d=>({...d,entrantKind:"singles" as const})),
    ...knockoutDoubles.map(d=>({...d,entrantKind:"doubles" as const})),
    ...knockoutSingles.map(d=>({...d,entrantKind:"singles" as const})),
  ].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}

const eventCourtEligibility=(includeSingles:boolean,standalone:boolean)=>`(${[
  eligible("doubles"),...(includeSingles?[eligible("singles")]:[]),
  ...(standalone?[eligible("doubles",true),...(includeSingles?[eligible("singles",true)]:[])]:[]),
].join(" OR ")})`;
const matchTitle=(state:RunState,a:number,b:number)=>(state.pairs[a]?.label??"Earlier match winner")+" vs "+(state.pairs[b]?.label??"Earlier match winner");
async function eventCourtRows(account:string,event:string,includeSingles:boolean){
  return queryD1(`SELECT r.division_id,r.division_name,r.event_date,r.time_zone,x.state_json,x.revision,e.slug,e.revision AS event_revision
    ${fromRegistration} JOIN wpu_tournament_runs x ON x.event_id=r.event_id AND x.division_id=r.division_id
    WHERE r.event_id=? AND e.published_json IS NOT NULL AND ${eventCourtEligibility(includeSingles,isManagedPilotEvent(event))}
    AND ${organiserPredicate("e.organisation_id")} ORDER BY r.event_date,r.division_id`,[event,account]);
}
const courtDigest=(parts:unknown[])=>createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const courtPlanBasis=(account:string,event:string,eventRevision:number,planRevision:number,rows:{[key:string]:unknown}[])=>
  courtDigest([account,event,eventRevision,planRevision,rows.map(r=>[String(r.division_id),Number(r.revision)]).sort(([a],[b])=>String(a).localeCompare(String(b)))]);

type TeamCourtSource={fixture:string;match:string;canDelay:boolean};
export async function eventScheduleBoard(account:string,event:string,includeSingles:boolean,includeTeams=false){
  const [rows,workspace]=await Promise.all([eventCourtRows(account,event,includeSingles),scheduleReady().then(ready=>ready?loadSchedule(account,event):null)]);
  const rotation=workspace||rows.length?await readRotationCourtLease(event):{enabled:false,guard:"[]",bookings:[]};
  const plan=workspace?.revision?workspace.book.plans[0]:undefined;
  const states=rows.map(row=>JSON.parse(String(row.state_json)) as RunState);
  const identity=isManagedPilotEvent(event)||externalRosterEnabled(event)?await eventBookingPlayers(event,states):new Map<string,string[]>();
  const divisionsByPlayer=new Map<string,Set<string>>();
  states.forEach((state,i)=>{
    for(const entry of state.pairs)for(const person of identity.get(entry.id)??[]){
      if(isSourceMarker(person))continue;
      const names=divisionsByPlayer.get(person)??new Set<string>();
      names.add(String(rows[i].division_name));
      divisionsByPlayer.set(person,names);
    }
  });
  const matches=rows.flatMap((row,i)=>{
    const state=states[i];
    const labels=poolEntryLabels(state.pools?.groups);
    const pinned=new Set(plan?.placements.filter(item=>item.pinned).map(item=>item.match)??[]);
    const reserved=state.matches.some(match=>match.stage==="knockout"&&(match.a<0||match.b<0));
    const mode=state.knockoutSeeding??"random";
    const forecast=reserved&&!state.pools?.knockout&&mode!=="seeded"?checkLiveKnockout(state,mode).draw:undefined;
    const projected=forecast?new Map(knockoutMatches({...state,pools:{...state.pools!,knockout:forecast}}).map(match=>[match.id,match])):undefined;
    return state.matches.map(m=>{
      const resource=resolveCourt(plan,m);
      const knockoutRound=knockoutRuleKey(state,m);
      const provisional=projected?.get(m.id);
      const lockReason=m.outcome?"Result recorded":m.finishedAt?"Match finished":m.startedAt?"Match in play":
        m.officialReport?"Score awaiting verification":pinned.has(m.id)||pinned.has(String(row.division_id)+":"+m.id)?"Booking pinned":
        m.stage!=="knockout"&&state.pools?.knockout?"Pool play is locked":undefined;
      return {
        stageLabel:knockoutRound?knockoutRuleLabels[knockoutRound]:m.bracketPhase??(m.stage==="knockout"?"Round "+m.round:
          m.pool===undefined?"Round "+m.round:"Pool "+poolLabel(m.pool)+" · Round "+m.round),
        matchCode:matchReference(String(row.slug),String(row.division_id),m.id),
        poolMatchup:m.pool===undefined?"":(labels.get(m.a)??"")+" vs "+(labels.get(m.b)??""),
        scoringLabel:seriesLabel(matchBestOf(state,m))+" · "+gameRuleLabel(m.gameRules),
        id:String(row.division_id)+":"+m.id,division:String(row.division_id),divisionName:String(row.division_name),
        match:m.id,day:m.date??String(row.event_date),timezone:String(row.time_zone),court:resource?.name??m.court,
        courtId:m.courtId??resource?.id,time:m.time,minutes:courtMinutes(state,m),revision:Number(row.revision),
        startedAt:m.startedAt,finishedAt:m.finishedAt,estimatedFinishAt:m.estimatedFinishAt,
        team:undefined as TeamCourtSource|undefined,stream:undefined as {url:string;provider:string}|undefined,
        deskNote:m.officialFlag?officialFlagLabel[m.officialFlag.kind]:m.officialReport?"Score awaiting verification":undefined,
        officialReport:Boolean(m.officialReport),officialFlag:Boolean(m.officialFlag),
        title:provisional&&provisional.a>=0&&provisional.b>=0?matchTitle(state,provisional.a,provisional.b)+" · Provisional":m.stage==="knockout"&&(m.a<0||m.b<0)?"Awaiting "+(m.round===1?"pool qualifiers":"feeder results")+" · "+(knockoutRound?knockoutRuleLabels[knockoutRound]:"Round "+m.round):matchTitle(state,m.a,m.b),
        scoreQueueReady:m.a>=0&&m.b>=0&&!m.outcome&&!m.official&&!m.rally&&!m.officialReport&&!m.officialFlag&&
          !m.finishedAt&&!(m.stage!=="knockout"&&state.pools?.knockout),
        ready:m.a>=0&&m.b>=0,reservation:m.stage==="knockout"&&(m.a<0||m.b<0),
        entries:[m.a,m.b].flatMap(n=>{
          const entry=state.pairs[n];
          return entry?[{name:entry.label,divisions:[...new Set((identity.get(entry.id)??[]).flatMap(id=>[...divisionsByPlayer.get(id)??[]]))].sort()}]:[];
        }),movable:!lockReason,lockReason,
        state:m.outcome?"Finished" as const:m.finishedAt?"Awaiting score" as const:matchInPlay(m)?"In play" as const:"Upcoming" as const,
      };
    });
  });
  let harbourRole=false,teamRevision=0;
  if(includeTeams&&isTeamAcceptanceEvent(event)){
    const [team]=await queryD1(`SELECT e.slug,s.revision,s.state_json,json_extract(d.value,'$.id') division_id,
      json_extract(d.value,'$.name') division_name,json_extract(e.published_json,'$.programme.timezone') timezone
      FROM wpu_studio_events e JOIN json_each(e.published_json,'$.programme.divisions') d
      JOIN wpu_private_team_editions s ON s.event_id=e.id AND s.revision=(
        SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id)
      WHERE e.id=? AND json_extract(d.value,'$.kind')='team' AND ${organiserPredicate("e.organisation_id")}
      AND (SELECT COUNT(*) FROM json_each(e.published_json,'$.programme.divisions') WHERE json_extract(value,'$.kind')='team')=1`,[event,account]);
    if(team){
      teamRevision=Number(team.revision);
      const state=deserializePrivateRun(String(team.state_json)) as ReturnType<typeof deserializePrivateRun>&{harbourSeed?:string;harbourRole?:string};
      harbourRole=!!state.harbourSeed&&!state.harbourRole;
      const stage=state.tournament&&currentStage(state.tournament);
      const slots=new Map(state.tournament?.fixtures.flatMap(f=>f.state.rules.slots.map(slot=>[f.id+"/"+slot.id,{f,slot}] as const)));
      const streams=organiserCourtBoard(teamBookings(state),state.streams);
      for(const match of matches){
        const number=/^court ([1-9]\d*)$/i.exec(match.court??"")?.[1];
        if(number)match.stream=state.streams[number];
      }
      for(const b of streams){
        const source=slots.get(b.id);
        if(!source)continue;
        const {f,slot}=source, resource=resolveCourt(plan,b);
        const pool=f.pool;
        const group=pool?state.tournament?.groups[pool]:undefined;
        const teamPoolMatchup=group&&pool?[f.state.sides.a,f.state.sides.b].map(side=>pool+(group.findIndex(entry=>entry.name===side.name)+1)).join(" vs "):"";
        matches.push({
          id:"team:"+b.id,division:String(team.division_id),divisionName:String(team.division_name),
          match:slot.id,day:b.date,timezone:String(team.timezone??"UTC"),court:resource?.name??b.court,courtId:resource?.id,
          time:timeText(b.start),minutes:b.minutes??0,revision:Number(team.revision),
          finishedAt:b.finishedAt,startedAt:undefined,estimatedFinishAt:undefined,deskNote:undefined,
          officialReport:false,officialFlag:false,
          stageLabel:slotName(slot),scoringLabel:"", matchCode:matchReference(String(team.slug),String(team.division_id),b.id),poolMatchup:teamPoolMatchup,reservation:false,
          title:f.state.sides.a.name+" vs "+f.state.sides.b.name+" · "+slotName(slot),
          scoreQueueReady:f.stage===stage&&f.state.locked&&!f.state.verified&&!state.pending&&!f.state.scores[slot.id]&&
            !f.state.officiating?.[slot.id]&&!(state.substitutions?.[f.id]??[]).some(p=>p.match===slot.id&&p.status==="pending"),
          ready:true,entries:[],movable:false,lockReason:"Move from the team fixture",
          stream:b.stream,team:{fixture:f.id,match:slot.id,canDelay:b.status==="scheduled"&&f.stage===stage&&!f.state.verified},
          state:b.status==="complete"?"Finished":b.status==="playing"?"In play":"Upcoming",
        });
      }
    }
  }
  const current=plan&&workspace&&rows.every(r=>Number(r.event_revision)===workspace.eventRevision)?
    courtPlanBasis(account,event,workspace.eventRevision,workspace.revision,rows):undefined;
  const basis=rows.length?current:undefined;
  const publicationBasis=current?courtDigest([current,teamRevision,...(rotation.enabled?[rotation.guard]:[])]):undefined;
  return {matches,basis,publicationBasis,harbourRole,publication:workspace?.book.publication?.stage,courts:plan?.courts??[],windows:plan?.windows??[],reservations:[...(plan?.bookings.map(({id,date,court,start,minutes})=>({id,date,court,start,minutes}))??[]),...rotation.bookings.filter(b=>b.status!=="complete"&&b.courtId&&b.minutes).map(b=>({id:"rotation:"+b.division+":"+b.id,date:b.date,court:b.courtId!,start:b.start,minutes:b.minutes!}))],
    slotMinutes:plan?.timing?.minutes??20,days:[...new Set([...(plan?.days??[]),...matches.filter(m=>m.time).map(m=>m.day)])].sort()};
}

/** Organiser-only snapshot. Identity keys stay on the server and are used only for conflict checks. */
export async function eventCourtRecommendations(account:string,event:string,includeSingles:boolean,date:string,court:string|null, requested?:Parameters<typeof recommendOpenCourt>[2]){
  const [eligibleRows,snapshot,teamTable]=await Promise.all([
    eventCourtRows(account,event,includeSingles),liveBookingsForTeams(account,event),
    queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='wpu_private_team_editions'"),
  ]);
  const plan=snapshot.workspace?.revision?snapshot.workspace.book.plans[0]:undefined;
  if(!plan?.days.includes(date)||court!==null&&!plan.courts.some(c=>c.id===court)||!eligibleRows.length)return;
  const zones=new Set(snapshot.rows.map(r=>String(r.time_zone)));
  if(zones.size!==1)return;
  const zone=[...zones][0], clock=venueMinute(new Date().toISOString(),zone);
  if(!clock)return;
  const targets=new Set(eligibleRows.map(r=>String(r.division_id)));
  const pinned=new Set(plan.placements.filter(p=>p.pinned).map(p=>p.match));
  const matchList:AdvisoryMatch[]=snapshot.rows.flatMap(row=>{
    const division=String(row.division_id), name=String(row.division_name), day=String(row.event_date);
    const state=JSON.parse(String(row.state_json)) as RunState;
    const id=(m:{id:string})=>division+":"+m.id;
    return state.matches.map(m=>{
      const matchDay=m.date??day, entries=[state.pairs[m.a],state.pairs[m.b]].filter(Boolean);
      const actual=m.startedAt?venueMinute(m.startedAt,zone):undefined;
      const eta=m.estimatedFinishAt?venueMinute(m.estimatedFinishAt,zone):undefined;
      const finish=m.finishedAt?venueMinute(m.finishedAt,zone):undefined;
      const rule=plan.rules.find(r=>r.division===division), rest=rule?.rest??plan.timing?.rest??0;
      return {id:id(m),title:matchTitle(state,m.a,m.b),division,divisionName:name,day:matchDay,
        court:resolveCourt(plan,m)?.id,start:m.time?timeMinutes(m.time):undefined,minutes:courtMinutes(state,m),
        players:entries.flatMap(p=>snapshot.players.get(p.id)??[]),
        checked:entries.filter(p=>state.checkedIn.includes(p.id)).length,
        expected:entries.length===2?2:0,
        rosterSize:entries.length===2?(state.entrantKind==="singles"?2:4):0,
        fixed:!targets.has(division)||courtMatchLocked(state,m)||pinned.has(id(m))||pinned.has(m.id),
        state:m.outcome||m.finishedAt?"finished" as const:matchInPlay(m)?"playing" as const:"upcoming" as const,
        actualStart:actual?.date===matchDay?actual.minute:undefined,
        finished:finish?.date===matchDay?finish.minute:undefined,estimatedFinish:eta?.date===matchDay?eta.minute:undefined,rest,
        feeder:m.stage==="knockout"?state.matches.filter(n=>n.stage!=="knockout"||n.round<m.round).map(id):undefined};
    });
  });
  matchList.push(...snapshot.rotation.bookings.map(b=>{const finish=b.finishedAt?venueMinute(b.finishedAt,zone):undefined;return {id:"rotation:"+b.division+":"+b.id,title:"Rotation match",division:b.division,divisionName:"Rotational doubles",day:b.date,court:b.courtId,start:b.start,minutes:b.minutes,rest:b.rest,players:b.players,checked:0,expected:4,fixed:true,state:b.status==="complete"?"finished" as const:b.status==="playing"?"playing" as const:"upcoming" as const,finished:finish?.date===b.date?finish.minute:undefined};}));
  if(teamTable.length){
    const team=await teamBookingsForLive(event);
    matchList.push(...team.bookings.map(b=>{
      const finish=b.finishedAt?venueMinute(b.finishedAt,zone):undefined;
      return {id:"team:"+b.id,title:"Private team match",division:b.division,divisionName:"Team event",day:b.date,
        court:resolveCourt(plan,b)?.id,start:b.start,minutes:b.minutes,rest:b.rest,players:b.players,checked:0,
        expected:b.players.filter(p=>!isSourceMarker(p)).length, fixed:true, state:b.status==="complete"?"finished" as const:b.status==="playing"?"playing" as const:"upcoming" as const,
        finished:finish?.date===b.date?finish.minute:undefined};
    }));
  }
  const windows=plan.windows.filter(w=>w.date===date&&(court===null||w.court===court));
  if(date<clock.date||requested&&date!==clock.date||!windows.length)return;
  const now=date===clock.date?clock.minute:Math.min(...windows.map(w=>w.start));
  const board={date,now,plan,matches:matchList};
  const advice=court===null?recommendOnTimeline(board,[...new Set(windows.map(w=>w.court))]):recommendOpenCourt(board,court,requested);
  return advice?{...advice,live:date===clock.date}:undefined;
}

export async function eventCourtBoard(account:string,event:string,includeSingles:boolean) {
  const board=await eventScheduleBoard(account,event,includeSingles);
  // Preserve the shape consumed by earlier clients.
  return board.matches.flatMap(m=>m.time&&m.court?[{id:m.id,division:m.division,divisionName:m.divisionName,
    day:m.day,timezone:m.timezone,court:m.court,time:m.time,title:m.title,state:m.state}]:[]);
}

export async function placeEventMatch(account:string,event:string,command:Record<string,unknown>,includeSingles:boolean){
  const {division}=command;
  if(!isEventId(division)||typeof command.courtId!=="string"||typeof command.date!=="string")
    return fail(400,"Choose a division, an event day, and a court from the venue plan.");
  const row=(await eventCourtRows(account,event,includeSingles)).find(r=>r.division_id===division);
  if(!row)return fail(404,"This division isn’t on the shared schedule.");
  const state=JSON.parse(String(row.state_json)) as RunState;
  return changeRun(account,event,division,{...command,action:"match-court",sharedPlacement:true,shiftLater:false,court:"Venue court"},
    state.entrantKind??"doubles",isManagedPilotEvent(event)&&!!state.standaloneKnockout);
}

export async function runWorkspace(account:string,event:string,division:string,entrantKind:EntrantKind="doubles",standalone=false) {
  const scoped=runScope(entrantKind,standalone);
  const [row]=await queryD1(`SELECT r.division_name,r.closes_at,r.event_date,r.time_zone,e.revision AS event_revision,${activeOffers} AS offers,
    EXISTS(SELECT 1 FROM wpu_event_registration peer WHERE peer.event_id=r.event_id AND peer.closes_at=0) AS has_organiser_roster,
    json_array_length(e.published_json,\'$.programme.divisions\') AS event_division_count,e.slug,x.revision,x.state_json,x.public_revision,x.public_json, r.division_json,(SELECT d.value FROM json_each(e.published_json,'$.programme.divisions') d
      WHERE json_extract(d.value,'$.id')=r.division_id LIMIT 1) AS published_division,
    (SELECT json_extract(d.value,'$.matchFormats') FROM json_each(e.draft_json,'$.divisions') d
      WHERE json_extract(d.value,'$.id')=r.division_id LIMIT 1) AS draft_match_formats, (${poolFormat}) AS pools_format
    ${fromRegistration} LEFT JOIN wpu_tournament_runs x ON x.event_id=r.event_id AND x.division_id=r.division_id
    WHERE ${scoped} AND r.division_id=?`,[event,account,division]);
  if(!row)return null;
  const isExternal=Number(row.closes_at)===0;
  const state=row.state_json?JSON.parse(String(row.state_json)) as RunState:emptyRun();
  if(entrantKind==="singles")state.entrantKind="singles";
  const poolFormatEnabled=row.pools_format===1;
  const rules=JSON.parse(String(row.division_json));
  const draftMatchFormats=row.draft_match_formats?parseMatchFormats(JSON.parse(String(row.draft_match_formats))):undefined;
  if(!state.pairs.length){
    const publishedRules=row.published_division?JSON.parse(String(row.published_division)):rules;
    if(poolFormatEnabled){
      state.poolAdvance=publishedRules.poolAdvance===1?1:2;
      state.knockoutSeeding=publishedRules.knockoutSeeding==="seeded"||publishedRules.knockoutSeeding==="crossover"?publishedRules.knockoutSeeding:"random";
    }
    if(isManagedPilotEvent(event)&&usesStartingScoreRules(rules.startingScore)&&liveStartingScores(rules.startingScore))
      state.startingScore=rules.startingScore;
    state.scoring=parseLeagueScoring(rules.leagueScoring)??undefined;
    if(!state.matchFormatsOverride)state.matchFormats=draftMatchFormats??parseMatchFormats(publishedRules.matchFormats)??state.matchFormats;
    state.matchFormats??={pool:1,knockout:1};
  }
  const maxPairs=standalone?MAX_KNOCKOUT_ENTRANTS:poolFormatEnabled?MAX_POOL_PAIRS:MAX_PAIRS,
    minPairs=standalone?MIN_KNOCKOUT_ENTRANTS:poolFormatEnabled?MIN_POOL_PAIRS:MIN_PAIRS;
  const [confirmed,audit,priorLengths,awardAudit,external,rankingEvent,scoreReviewRequests]=await Promise.all([
    state.pairs.length||isExternal?Promise.resolve([]):queryD1(`SELECT t.id,l.display_name AS lead,p.display_name AS partner,l.gender AS lead_gender,p.gender AS partner_gender
      ${fromRegistration} JOIN wpu_event_entries t ON t.event_id=r.event_id AND t.division_id=r.division_id
      JOIN wpu_persons l ON l.id=t.lead_id LEFT JOIN wpu_persons p ON p.id=t.partner_id
      WHERE ${scoped} AND r.division_id=? AND t.status='confirmed' AND ${entryShape(entrantKind)}
      ORDER BY t.created_at,t.id LIMIT ${maxPairs+1}`,[event,account,division]),
    row.revision?queryD1(`SELECT a.revision,a.detail_json,a.recorded_at
      ${fromRegistration} JOIN wpu_tournament_run_audit a ON a.event_id=r.event_id AND a.division_id=r.division_id
      WHERE ${scoped} AND r.division_id=? AND a.action='correct' ORDER BY a.revision DESC LIMIT 10`,
      [event,account,division]):Promise.resolve([]),
    state.matches.some(m=>m.time&&m.court&&(m.stage==="knockout"?!state.courtMinutes?.knockout:!state.courtMinutes?.play&&!state.pools?.minutes))?
      queryD1(`SELECT json_extract(a.detail_json,'$.stage') AS stage,json_extract(a.detail_json,'$.minutes') AS minutes
        ${fromRegistration} JOIN wpu_tournament_run_audit a ON a.event_id=r.event_id AND a.division_id=r.division_id
        WHERE ${scoped} AND r.division_id=? AND a.action='schedule' AND json_type(a.detail_json,'$.minutes')='integer'
        ORDER BY a.revision DESC`,[event,account,division]):Promise.resolve([]),
    row.public_revision!=null?queryD1(`SELECT a.revision,a.recorded_at,a.detail_json
      ${fromRegistration} JOIN wpu_tournament_run_audit a ON a.event_id=r.event_id AND a.division_id=r.division_id
      WHERE ${scoped} AND r.division_id=? AND a.action='publish' AND json_extract(a.detail_json,'$.provisional.policy')=?
      ORDER BY a.revision DESC LIMIT 10`,[event,account,division,PROVISIONAL_POLICY]):Promise.resolve([]),
    isExternal&&!state.pairs.length?readExternalRoster(account,event,division):Promise.resolve([]),
    entrantKind==="doubles"&&!standalone&&poolFormatEnabled&&rules.kind==="mixed"&&rules.minimumAge==null&&state.pools&&state.pairs.length>=4
      ?getPublicEvent(String(row.slug)).catch(()=>null):null,
    readScoreReviewRequests(account,event,division).catch(()=>undefined),
  ]);
  for(const slot of priorLengths){
    const stage=slot.stage==="knockout"?"knockout":"play";
    const minutes=Number(slot.minutes);
    if(minutes<5||minutes>120||state.courtMinutes?.[stage])continue;
    state.courtMinutes={...state.courtMinutes,[stage]:minutes};
  }
  const workspace=state.matches.length&&await scheduleReady()?await loadSchedule(account,event):null;
  const venue=workspace?.revision?workspace.book.plans[0]:undefined;
  if(venue)state.matches=state.matches.map(m=>{
    const linked=m.courtId?resolveCourt(venue,m):undefined;
    return linked?{...m,court:linked.name}:m;
  });
  const publicState=row.public_json?JSON.parse(String(row.public_json)) as PublicRun:undefined;
  const publicFinal=publicState?.matches.filter(m=>m.stage==="knockout").at(-1);
  const tier=rankingEvent?.tiers?.[division];
  const roundPoints=tier?projectRoundPoints(state,tier):undefined;
  return {venueDays:venue?.days??[String(row.event_date)],
    venueCourts:venue?.courts??[],venueWindows:venue?.windows??[],
    venueMatchMinutes:venue?.rules.find(rule=>rule.division===division)?.minutes??venue?.timing?.minutes,
    entrantKind,...(standalone&&isStandaloneFormat(rules.format)?{format:rules.format}:{}),publicFinal,eventDivisionCount:Number(row.event_division_count),poolFormat:poolFormatEnabled,maxPairs,minPairs,divisionId:division,name:String(row.division_name),eventDate:String(row.event_date),timezone:String(row.time_zone),slug:String(row.slug),
    closesAt:Number(row.closes_at),registrationClosed:Number(row.closes_at)<=Math.floor(Date.now()/1000),activeOffers:row.offers===1,
    draftMatchFormats,draftRulesPending:!!draftMatchFormats&&(
      JSON.stringify(state.matchFormats)!==JSON.stringify(draftMatchFormats)||
      state.matches.some(m=>canUpdateMatchRules(m)&&!fixtureUsesScoringRules({...state,matchFormats:draftMatchFormats},m))),
    eventRevision:Number(row.event_revision),
    revision:Number(row.revision??0),publishedRevision:row.public_revision==null?null:Number(row.public_revision),state,
    ...(roundPoints?{roundPoints}:{}),externalRoster:isExternal,hasOrganiserRoster:row.has_organiser_roster===1,candidates:isExternal?(external[0]?.entries??[]).map(e=>({id:e.id,label:e.label,externalPlayers:e.players.map(p=>p.key),
      ...(state.startingScore?{pairKind:pairKind(e.players[0]?.details?.gender,e.players[1]?.details?.gender)}:{})})):confirmed.flatMap(p=>{
        const entry=registeredEntrant(entrantKind,p);
        return entry?[{...entry,...(state.startingScore?{pairKind:pairKind(p.lead_gender,p.partner_gender)}:{})}]:[];
      }),
    provisionalPublications:awardAudit.map(r=>{
      const item=JSON.parse(String(r.detail_json)) as {replaces:number|null;provisional:AwardEdition};
      return {revision:Number(r.revision),at:String(r.recorded_at),replaces:item.replaces,edition:item.provisional};
    }),
    ...(scoreReviewRequests!==undefined?{scoreReviewRequests}:{}),
     corrections:audit.map(r=>({revision:Number(r.revision),at:String(r.recorded_at),...JSON.parse(String(r.detail_json)) as {match:string;reason:string;previous?:Outcome;outcome?:Outcome}})),
  };
}

// Export only the last verified result. Corrections after that edition remain private
// and are distinguished by their revision in the separate organiser audit.
export async function divisionCloseout(account:string,event:string,division:string,entrantKind:EntrantKind,standalone=false):Promise<DivisionCloseout|null>{
  const scoped=runScope(entrantKind,standalone);
  const [row]=await queryD1(`SELECT r.division_name,r.event_date,r.time_zone,e.slug,
    x.revision,x.public_revision,x.public_json,
    (SELECT json_group_array(json_object('revision',a.revision,'recordedAt',a.recorded_at,'action',a.action,'detail',json(a.detail_json)))
      FROM (SELECT revision,recorded_at,action,detail_json FROM wpu_tournament_run_audit
        WHERE event_id=r.event_id AND division_id=r.division_id AND revision<=x.revision
        AND action IN ('correct','publish') ORDER BY revision) a) AS audit
    ${fromRegistration} JOIN wpu_tournament_runs x ON x.event_id=r.event_id AND x.division_id=r.division_id
    WHERE ${scoped} AND r.division_id=? AND x.public_revision IS NOT NULL AND x.public_json IS NOT NULL`,[event,account,division]);
  if(!row)return null;
  const audit=JSON.parse(String(row.audit)) as {revision:number;recordedAt:string;action:"correct"|"publish";
    detail:{match?:string;reason?:string;previous?:Outcome;outcome?:Outcome;replaces?:number|null;provisional?:AwardEdition}}[];
  return {schemaVersion:1,divisionId:division,division:String(row.division_name),eventSlug:String(row.slug),eventDate:String(row.event_date),
    timezone:String(row.time_zone),entrantKind,liveRevision:Number(row.revision),verifiedRevision:Number(row.public_revision),
    verifiedResults:JSON.parse(String(row.public_json)) as PublicRun,
    corrections:audit.flatMap(({revision,recordedAt,action,detail})=>action==="correct"&&detail.match&&detail.previous&&detail.outcome?
      [{revision,recordedAt,match:detail.match,reason:detail.reason??"",previous:detail.previous,outcome:detail.outcome}]:[]),
    publications:audit.filter(x=>x.action==="publish").map(({revision,recordedAt,detail})=>
      ({revision,recordedAt,replaces:detail.replaces??null,...(detail.provisional?{provisional:detail.provisional}:{})})),
  };
}

async function otherCourtRuns(event:string,division:string,state:RunState){
  const rows=await queryD1(`SELECT x.division_id,x.revision,x.state_json,r.division_name,r.event_date FROM wpu_tournament_runs x
    JOIN wpu_event_registration r ON r.event_id=x.event_id AND r.division_id=x.division_id
    WHERE x.event_id=? AND x.division_id<>? ORDER BY x.division_id`,[event,division]);
  const peers=rows.map(r=>({division:String(r.division_id),name:String(r.division_name),day:String(r.event_date),state:JSON.parse(String(r.state_json)) as RunState}));
  const players=await eventBookingPlayers(event,[state,...peers.map(p=>p.state)]);
  return {peers,players,guard:JSON.stringify(rows.map(r=>[r.division_id,r.revision]))};
}

async function liveCourtContext(account:string,event:string,division:string,state:RunState,day:string){
  const [{peers,players,guard},workspace]=await Promise.all([
    otherCourtRuns(event,division,state),scheduleReady().then(ready=>ready?loadSchedule(account,event):null),
  ]);
  return {peers,players,guard,workspace,check:{day,division,plan:workspace?.revision?workspace.book.plans[0]:undefined,peers,players}};
}

export async function liveCourtRehearsal(account:string,event:string,division:string,entrantKind:EntrantKind="doubles",standalone=false):Promise<CourtRehearsalSnapshot|null>{
  const run=await runWorkspace(account,event,division,entrantKind,standalone);
  if(!run?.state.matches.length||run.state.matches.some(m=>m.date&&m.date!==run.eventDate))return null;
  const {check,peers,players}=await liveCourtContext(account,event,division,run.state,run.eventDate);
  // The browser needs equality across divisions, not permanent person identifiers.
  const keys=new Map<string,string>();
  function anonymous(id:string){
    if(isSourceMarker(id))return id;
    if(!keys.has(id))keys.set(id,String(keys.size+1));
    return keys.get(id)!;
  }
  return {division,name:run.name,day:run.eventDate,timezone:run.timezone,revision:run.revision,state:run.state,plan:check.plan,
    peers:peers.map(peer=>({division:peer.division,name:peer.name,day:peer.day,state:{
      checkedIn:[],pairs:peer.state.pairs.map(p=>({id:p.id,label:""})),
      matches:peer.state.matches.filter(m=>m.court&&m.time).map(({id,a,b,court,courtId,date,time,stage,round})=>({id,a,b,court,courtId,date,time,stage,round})),
      courtMinutes:{play:peer.state.courtMinutes?.play??peer.state.pools?.minutes,knockout:peer.state.courtMinutes?.knockout},
    }})),players:[...players].map(([pair,ids])=>[pair,ids.map(anonymous)])};
}

async function previewRankingInput(event:string,division:string,slug:string,prior:number|null):Promise<RankingPolicyInput|undefined>{
  if(prior!==null){
    const [row]=await queryD1(`SELECT json_extract(detail_json,'$.provisional') AS edition
      FROM wpu_tournament_run_audit WHERE event_id=? AND division_id=? AND revision=? AND action='publish'`,[event,division,prior]);
    const saved:AwardEdition|undefined=row?.edition?JSON.parse(String(row.edition)):undefined;
    // A correction uses the same policy and tier as the original award.
    // Do not retrospectively grant points to older or non-pilot publications.
    return saved?.policy===PROVISIONAL_POLICY?{tier:saved.tier,discipline:saved.discipline,season:saved.season}:undefined;
  }
  const published=await getPublicEvent(slug), rules=published?.programme.divisions.find(d=>d.id===division);
  const tier=published?.tiers?.[division], discipline=pilotDiscipline(rules?.kind,rules?.minimumAge);
  if(!published||!tier||!discipline||rules?.format!=="pools")return undefined;
  return {tier,discipline,season:Number(published.programme.date.slice(0,4))};
}

const fail=(status:number,error:string)=>({ok:false as const,status,error});

export async function reviewLiveCourtRecommendation(account:string,event:string,command:Record<string,unknown>,includeSingles:boolean){
  const moves=readEventCourtMoves([command.move]);
  const kind=command.kind;
  if(!moves||(kind!=="early"&&kind!=="same-time"))return fail(400,"Choose a court suggestion to review.");
  if(kind==="early"&&command.preview!==true&&command.allPlayersAgreed!==true)
    return fail(422,"Keep the existing booking until every player is present and has agreed to start earlier.");
  const move=moves[0];
  const board=await eventScheduleBoard(account,event,includeSingles);
  if(!board.basis)return fail(422,"The live court schedule is not ready.");
  const advice=await eventCourtRecommendations(account,event,includeSingles,move.date,move.courtId,
    {id:move.id,start:timeMinutes(move.time),kind});
  const option=kind==="early"?advice?.early:advice?.sameTime;
  if(!option?.move||option.unknown||option.lateBefore<=option.lateAfter)
    return fail(409,"This suggestion no longer improves the current schedule safely. Check the latest suggestion.");
  return applyEventCourtPlan(account,event,{...command,moves,basis:board.basis},includeSingles,kind);
}

export async function updateLiveCourtEstimate(account:string,event:string,command:Record<string,unknown>,includeSingles:boolean){
  const {id,minutes,revision}=command;
  if(typeof id!=="string"||!/^[-\w]{1,48}:[-\w]{1,80}$/.test(id)||
    minutes!==null&&(typeof minutes!=="number"||!Number.isInteger(minutes)||minutes<1||minutes>120))
    return fail(400,"Enter 1 to 120 minutes remaining, or clear the estimate.");
  const [division,match]=id.split(":");
  const row=(await eventCourtRows(account,event,includeSingles)).find(r=>r.division_id===division);
  if(!row)return fail(404,"That match is not available.");
  const state=JSON.parse(String(row.state_json)) as RunState;
  return changeRun(account,event,division,{action:"court-estimate",match,minutes,revision},
    state.entrantKind??"doubles",isManagedPilotEvent(event)&&!!state.standaloneKnockout);
}

/** Recommend checked placements without moving any existing booking in a batch. */
export async function suggestCourtPlan(account:string,event:string,includeSingles:boolean,date:string,target?:string,wholeEvent=false,destinationCourt?:string,laterOnly=false){
  const [eligible,live,team]=await Promise.all([
    eventCourtRows(account,event,includeSingles),liveBookingsForTeams(account,event),teamBookingsForLive(event),
  ]);
  const workspace=live.workspace,plan=workspace?.revision?workspace.book.plans[0]:undefined;
  const windows=plan?.windows.filter(w=>(wholeEvent||w.date===date)&&(!destinationCourt||destinationCourt===w.court)).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start||a.court.localeCompare(b.court));
  if(!workspace||!plan||!windows?.length||!eligible.length)return fail(422,"Save venue hours and lock a draw before finding courts.");
  const byDivision=new Map(eligible.map(row=>[String(row.division_id),row]));
  if(eligible.some(row=>Number(row.event_revision)!==workspace.eventRevision||
    !live.rows.some(ref=>ref.division_id===row.division_id&&ref.revision===row.revision)))
    return fail(409,"The event changed. Refresh the court board and try again.");
  const runs=live.rows.map(row=>({division:String(row.division_id),name:String(row.division_name),day:String(row.event_date),timezone:String(row.time_zone),state:JSON.parse(String(row.state_json)) as RunState}));
  if(wholeEvent)for(const run of runs)if(byDivision.has(run.division)){
    run.state={...run.state,matches:[...run.state.matches,...reservableKnockout(run.state)]};
  }
  const pinned=new Set(plan.placements.filter(p=>p.pinned).map(p=>p.match));
  const orderedRuns=wholeEvent?[...runs].sort((a,b)=>{
    const usableHours=(division:string)=>windows.reduce((total,window)=>{
      const rule=plan.rules.find(item=>item.division===division);
      if(rule?.days.length&&!rule.days.includes(window.date))return total;
      return total+Math.max(0,Math.min(window.end,rule?.end??1440)-Math.max(window.start,rule?.start??0));
    },0);
    return usableHours(a.division)-usableHours(b.division)||b.state.matches.length-a.state.matches.length;
  }):runs;
  const candidates=orderedRuns.filter(run=>byDivision.has(run.division)).flatMap(run=>run.state.matches.flatMap(match=>{
    const id=run.division+":"+match.id;
    const canMove=!courtMatchLocked(run.state,match)&&!match.finishedAt&&!match.officialReport&&!pinned.has(id)&&!pinned.has(match.id)&&(match.a>=0&&match.b>=0||match.stage==="knockout"&&(wholeEvent||!!target));
    return canMove&&(target?id===target:!match.time&&!match.court)?[{id,run,match}]:[];
  }));
  if(!candidates.length)return fail(422,target?"This match is fixed or still waiting for an earlier result.":"No ready matches are waiting for a court.");
  const basis=courtPlanBasis(account,event,workspace.eventRevision,workspace.revision,eligible);
  function placeCandidates(ordered:typeof candidates,plan:Plan,windows:Plan["windows"]){
    const moves:NonNullable<ReturnType<typeof readEventCourtMoves>>=[];
    const active=[...live.bookings,...team.bookings,...live.rotation.bookings].filter(b=>b.status==="playing");
    let trials=0;
    for(const {id,run,match} of ordered){
      if(moves.length>=MAX_COURT_BATCH||trials>=5000)break;
      const rule=plan.rules.find(r=>r.division===run.division);
      const feeders=match.stage==="knockout"?run.state.matches.filter(m=>(m.stage!=="knockout"||m.round<match.round)&&!m.outcome&&!m.finishedAt):[];
      if(feeders.some(m=>!m.time||!m.court))continue;
      const anchoredDay=wholeEvent&&rule&&!rule.split?run.state.matches.find(m=>m.court&&m.time)?.date:undefined;
      const eligibleDays=[...new Set(windows.map(window=>window.date))].filter(day=>
        (!rule?.days.length||rule.days.includes(day))&&(!anchoredDay||day===anchoredDay)&&
        feeders.every(m=>(m.date??run.day)<=day));
      if(wholeEvent&&rule?.preferred)eligibleDays.sort((a,b)=>Number(b===rule.preferred)-Number(a===rule.preferred)||a.localeCompare(b));
      for(const date of eligibleDays){
        const dayWindows=windows.filter(window=>window.date===date);
        const minutes=courtMinutes(run.state,match)??rule?.minutes??plan.timing?.minutes??20;
        const clock=venueMinute(new Date().toISOString(),run.timezone);
        if(clock&&date<clock.date&&!externalRosterEnabled(event))continue;
        // Keep the proposed start in the future on match day and honour saved division windows.
        const feederEnd=Math.max(0,...feeders.filter(m=>(m.date??run.day)===date).map(m=>
          timeMinutes(m.time!)+(courtMinutes(run.state,m)??minutes)));
        const from=Math.max(rule?.start??0,dayWindows[0].start,clock?.date===date?clock.minute+1:0,feederEnd);
        const last=Math.min(rule?.end??1440,Math.max(...dayWindows.map(w=>w.end)))-minutes;
        const peers=runs.filter(p=>p!==run);
        const occupied=[...runs.flatMap(p=>divisionBookings(p.division,p.day,p.state,live.players,plan,live.officials)
          .filter(b=>b.date===date&&(p!==run||b.id!==match.id))),...team.bookings.filter(b=>b.date===date),...live.rotation.bookings.filter(b=>b.date===date)];
        const otherBookings=peers.flatMap(p=>divisionBookings(p.division,p.day,p.state,live.players,plan,live.officials));
        let booked=false;
        const first=Math.ceil(from/5)*5;
        const starts=Array.from({length:Math.max(0,Math.floor((last-first)/5)+1)},(_,i)=>first+i*5);
        const sameDay=!!target&&date===(match.date??run.day);
        const current=match.time&&sameDay?timeMinutes(match.time):undefined;
        if(laterOnly&&current===undefined)continue;
        if(current!==undefined){
          if(current>=from&&current<=last&&!starts.includes(current))starts.push(current);
          starts.sort((a,b)=>Math.abs(a-current)-Math.abs(b-current)||b-a);
        }
        for(const start of starts){
          if(laterOnly&&current!==undefined&&start<=current)continue;
          if(booked||trials>=5000)break;
          for(const window of dayWindows){
            if(trials>=5000)break;
            if(start<window.start||start+minutes>window.end)continue;
            const court=plan.courts.find(c=>c.id===window.court)!;
            if(start===current&&sameScheduledCourt(plan,match,{courtId:court.id,court:court.name}))continue;
            if(occupied.some(b=>sameScheduledCourt(plan,b,{courtId:court.id,court:court.name})&&b.minutes&&
              start<b.start+b.minutes&&b.start<start+minutes))continue;
            const stage=match.stage==="knockout"?"knockout":"play";
            const time=timeText(start);
            trials++;
            const checked=checkCourtBatch(run.state,{slots:[{match:match.id,courtId:court.id,court:court.name,date,time}],minutes:{[stage]:minutes}},
              {division:run.division,day:run.day,plan,peers,players:live.players});
            if(!checked.ok)continue;
            const state={...run.state,matches:checked.matches,courtMinutes:checked.durations};
            const own=divisionBookings(run.division,run.day,state,live.players,plan,live.officials);
            const changed=own.filter(c=>c.id===match.id);
            if(changed.some(c=>active.some(b=>c.date===b.date&&(sameScheduledCourt(plan,c,b)||participantOverlap(c.players,b.players)||officialRoleOverlap(c,b)))))continue;
            if(rotationCourtIssue(changed,live.rotation,run.timezone)||sharedCourtIssue(changed,team.bookings)||officialBookingIssue(changed,[...own,...otherBookings,...team.bookings])||moveRecoveryIssue(changed,[...own,...otherBookings,...team.bookings],run.timezone))continue;
            moves.push({id,courtId:court.id,date,time});
            run.state=state;booked=true;break;
          }
        }
        if(booked||trials>=5000)break;
      }
    }
    return {moves,trials,states:runs.map(run=>run.state)};
  }
  const startingStates=runs.map(run=>run.state);
  let selected=placeCandidates(candidates,plan,windows);
  if(wholeEvent&&selected.moves.length<candidates.length&&selected.moves.length<MAX_COURT_BATCH){
    runs.forEach((run,i)=>{run.state=startingStates[i];});
    const alternate=placeCandidates([...candidates].sort((a,b)=>{
      // Place pool work before reservations, then keep successive stages in order.
      const order=(match:(typeof candidates)[number]["match"])=>match.stage==="knockout"?100+match.round:match.round;
      return order(a.match)-order(b.match);
    }),plan,windows);
    if(alternate.moves.length>selected.moves.length)selected=alternate;
    runs.forEach((run,i)=>{run.state=selected.states[i];});
  }
  const {moves,trials}=selected;
  if(!moves.length)return fail(422,laterOnly?"No later slot on this day passed the court, match order, player rest and referee checks. No booking was changed.":wholeEvent?"No available slot meets court hours, player rest and match order. Extend venue hours, free a court or review the division windows.":"No available slot meets court hours, player rest and match order on this day. Try another day or review the venue hours.");
  const checked=await applyEventCourtPlan(account,event,{moves,basis,preview:true},includeSingles);
  if(!checked.ok)return checked;
  if(!("preview" in checked)||!checked.preview)return fail(409,"Refresh the court board and try again.");
  const planned=new Set(moves.map(move=>move.id));
  const waiting=candidates.filter(candidate=>!planned.has(candidate.id));
  const capacity=wholeEvent?scheduleEntryCapacity(runs,live.players):undefined;
  const needsDraw=wholeEvent?runs.filter(({state,division})=>byDivision.has(division)&&state.pools&&!state.pools.poolOnly&&
    !state.pools.knockout&&!state.matches.some(m=>m.stage==="knockout")).map(run=>run.name):[];
  return {ok:true as const,moves,basis,preview:checked.preview,remaining:waiting.length,
    ...(wholeEvent?{capacity,teamLinesPending:team.openLines,needsDraw,waiting:waiting.slice(0,12).map(({run,match})=>({
      division:run.name, title:match.stage==="knockout"?"Round "+match.round+" · Knockout":matchTitle(run.state,match.a,match.b),
      reason:moves.length===MAX_COURT_BATCH?"Save this batch and review the remaining matches.":trials>=5000?"The schedule search reached its limit.":match.stage==="knockout"&&run.state.matches.some(m=>
        (m.stage!=="knockout"||m.round<match.round)&&!m.outcome&&!m.time)?"An earlier round still needs a court.":"No checked time fits the saved court hours and rest rules.",
    }))}: {})};
}

export async function applyEventCourtPlan(account:string,event:string,command:Record<string,unknown>,includeSingles:boolean,purpose?:"early"|"same-time"){
  const moves=readEventCourtMoves(command.moves);
  const {basis,receipt,preview,confirmed}=command;
  if(!moves||typeof basis!=="string"||!/^[a-f0-9]{64}$/.test(basis))
    return fail(400,"Choose up to "+MAX_COURT_BATCH+" distinct matches and their court times from a private schedule rehearsal.");
  if(preview!==true&&(confirmed!==true||typeof receipt!=="string"||!/^[a-f0-9]{64}$/.test(receipt)))
    return fail(422,"Review the schedule before applying it to Live.");
  const useTeam=sharedCourtsEnabled(event);
  const [rows,live,team]=await Promise.all([
    eventCourtRows(account,event,includeSingles),liveBookingsForTeams(account,event),
    useTeam?teamBookingsForLive(event):{revision:0,bookings:[]},
  ]);
  const workspace=live.workspace;
  if(!workspace?.revision||!rows.length)return fail(422,"Save court hours and lock at least one live draw first.");
  const {eventRevision,revision:planRevision}=workspace,plan=workspace.book.plans[0];
  if(rows.some(r=>Number(r.event_revision)!==eventRevision||!live.rows.some(p=>p.division_id===r.division_id&&p.revision===r.revision))||
    basis!==courtPlanBasis(account,event,eventRevision,planRevision,rows))
    return fail(409,"The live schedule changed. Refresh your private copy before reviewing again.");
  const all=live.rows.map(r=>({division:String(r.division_id),name:String(r.division_name),day:String(r.event_date),
    timezone:String(r.time_zone),revision:Number(r.revision),state:JSON.parse(String(r.state_json)) as RunState}));
  const scope=new Set(rows.map(r=>String(r.division_id)));
  const edits=new Map<string,{slots:{match:string;court:string;courtId:string;date:string;time:string}[];minutes:NonNullable<RunState["courtMinutes"]>}>();
  for(const move of moves){
    const [division,match]=move.id.split(":");
    const run=all.find(r=>r.division===division);
    let m=run?.state.matches.find(m=>m.id===match);
    if(run&&scope.has(division)&&!m){
      m=reservableKnockout(run.state).find(item=>item.id===match);
      if(m)run.state={...run.state,matches:[...run.state.matches,m]};
    }
    const court=plan.courts.find(c=>c.id===move.courtId);
    if(!scope.has(division)||!run||!m||!court||!plan.days.includes(move.date))return fail(422,"A match, day or court isn’t available in this live schedule.");
    if(courtMatchLocked(run.state,m)||plan.placements.some(p=>p.pinned&&(p.match===move.id||p.match===m.id)))
      return fail(422,"Started, scored, pinned and locked matches cannot be moved.");
    const batch=edits.get(division)??{slots:[],minutes:{}};
    const stage=m.stage==="knockout"?"knockout":"play";
    batch.minutes[stage]=courtMinutes(run.state,m)??plan.rules.find(r=>r.division===division)?.minutes??plan.timing?.minutes??20;
    batch.slots.push({match,court:court.name,courtId:court.id,date:move.date,time:move.time});
    edits.set(division,batch);
  }
  const revised=all.map(r=>{
    const batch=edits.get(r.division);
    if(!batch)return r;
    const byMatch=new Map(batch.slots.map(({match,...slot})=>[match,slot]));
    return {...r,state:{...r.state,courtMinutes:{...r.state.courtMinutes,...batch.minutes},
      matches:r.state.matches.map(m=>({...m,...byMatch.get(m.id)}))}};
  });
  const bookings=revised.flatMap(r=>divisionBookings(r.division,r.day,r.state,live.players,plan,live.officials));
  const changes:EventCourtChange[]=[], process:{division:string;revision:number;state:RunState;detail:{kind:string;changes:EventCourtChange[];notices:unknown[]}}[]=[];
  for(const [division,batch] of edits){
    const orig=all.find(r=>r.division===division)!;
    const next=revised.find(r=>r.division===division)!;
    // Check against the final batch, so swapping otherwise valid slots does not
    // fail because another division has not been written yet.
    const checked=checkCourtBatch(orig.state,batch,{day:orig.day,division,plan,peers:revised.filter(r=>r.division!==division),players:live.players,...(purpose?{observedTimezone:orig.timezone}:{})});
    if(!checked.ok)return fail(preview===true?422:409,orig.name+": "+checked.error);
    const changed=changedBookings(live.bookings.filter(b=>b.division===division),bookings.filter(b=>b.division===division));
    const issue=rotationCourtIssue(changed,live.rotation,orig.timezone)??sharedCourtIssue(changed,team.bookings)??officialBookingIssue(changed,[...bookings,...team.bookings])??moveRecoveryIssue(changed,[...bookings,...team.bookings],orig.timezone);
    if(issue)return fail(preview===true?422:409,orig.name+": "+issue);
    const subset=checked.changes.map(({id,a,b,before,after}):EventCourtChange=>({
      id:division+":"+id,division,divisionName:orig.name,title:matchTitle(orig.state,a,b),
      minutes:courtMinutes(next.state,next.state.matches.find(m=>m.id===id)!)!,
      ...(before?{before:{...before,date:before.date??orig.day,court:resolveCourt(plan,before)?.name??before.court}}:{}),
      after:{...after,date:after.date??orig.day},
    }));
    changes.push(...subset);
    const oldTimes=new Map(subset.flatMap(c=>c.before?[[c.id,c.before] as const]:[]));
    const matches=checked.matches.map(m=>{
      const before=oldTimes.get(division+":"+m.id);
      return purpose==="early"&&before?{...m,walkoverNotBefore:retainWalkoverTime(before,m.walkoverNotBefore)}:m;
    });
    const notices=subset.flatMap(c=>{
      const m=orig.state.matches.find(m=>division+":"+m.id===c.id);
      return c.before&&m?[{match:m.id,entries:[m.a,m.b].flatMap(i=>orig.state.pairs[i]?.id?[orig.state.pairs[i].id]:[]),before:c.before,after:c.after}]:[];
    });
    process.push({division,revision:orig.revision,state:{...orig.state,matches,courtMinutes:checked.durations},
      detail:{kind:purpose?"event-court-"+purpose:"event-court-plan",changes:subset,notices}});
  }
  const fingerprint=courtDigest([basis,live.guard,useTeam,team.revision,live.rotation.guard,moves,changes,...(purpose?[purpose]:[])]);
  if(preview===true)return {ok:true as const,preview:{receipt:fingerprint,changes}};
  if(receipt!==fingerprint)return fail(409,"Another booking changed after review. Refresh the private copy before applying.");
  const updated=await queryD1(`WITH lease AS MATERIALIZED (
    SELECT e.id FROM wpu_studio_events e WHERE e.id=? AND e.revision=? AND e.published_json IS NOT NULL
    AND ${organiserPredicate("e.organisation_id")}
    AND coalesce((SELECT revision FROM wpu_event_schedule_drafts WHERE event_id=e.id),0)=?
    AND ${liveCourtRevisionGuard("e.id")}=? ${useTeam?`AND ${teamCourtRevisionGuard("e.id")}=?`:""} ${rotationCourtCondition(live.rotation,"e.id")}
  ), edits AS MATERIALIZED (
    SELECT json_extract(value,'$.division') AS division,json_extract(value,'$.revision') AS revision,
      json_extract(value,'$.state') AS state,json_extract(value,'$.detail') AS detail FROM json_each(?)
  ) UPDATE wpu_tournament_runs AS target SET revision=target.revision+1,state_json=edits.state,
    actor_account_id=?,action='schedule',detail_json=edits.detail FROM edits
    WHERE target.event_id=(SELECT id FROM lease) AND target.division_id=edits.division AND target.revision=edits.revision
    RETURNING division_id`,[event,eventRevision,account,planRevision,live.guard,...(useTeam?[team.revision]:[]),...rotationCourtParameters(live.rotation),JSON.stringify(process.map(row=>({...row,detail:{...row.detail,receipt:fingerprint}}))),account]);
  if(!updated.length)return fail(409,"The live schedule changed before saving. No matches were moved.");
  if(updated.length!==process.length)throw new Error("Unexpected event court plan update count");
  return {ok:true as const,applied:changes.length};
}

export async function changeEventCourtDelay(account:string,event:string,command:Record<string,unknown>,includeSingles:boolean){
  const {anchor,minutes,preview,confirmed,receipt,destination}=command;
  const relocate=command.relocate===true;
  if(relocate&&!isManagedPilotEvent(event))
    return fail(404,"Court recovery is available in managed test tournaments.");
  if(typeof anchor!=="string"||anchor.length>117||typeof minutes!=="number"||!Number.isInteger(minutes)||minutes<(relocate?0:1)||minutes>180)
    return fail(400,relocate?"Choose an upcoming match and a start up to 180 minutes later.":"Choose an upcoming match and a delay of 1 to 180 minutes.");
  if(destination!==undefined&&(typeof destination!=="string"||!destination||destination.length>40))
    return fail(400,"Choose a court on this event’s schedule.");
  if(preview!==true&&(confirmed!==true||typeof receipt!=="string"||!/^([a-f0-9]{64})$/.test(receipt)))
    return fail(422,"Preview the event court delay before confirming.");
  const useTeam=sharedCourtsEnabled(event);
  const [rows,live,team]=await Promise.all([
    eventCourtRows(account,event,includeSingles),liveBookingsForTeams(account,event),
    useTeam?teamBookingsForLive(event):{revision:0,bookings:[]},
  ]);
  const inScope=new Set(rows.map(r=>String(r.division_id)));
  const origin=rows.find(r=>String(r.division_id)===anchor.split(":")[0]);
  if(!origin)return fail(404,"That booking is not available on this court board.");
  const planRevision=live.workspace?.revision??0, eventRevision=Number(origin.event_revision);
  if(rows.some(r=>!live.rows.some(p=>p.division_id===r.division_id&&p.revision===r.revision))||
    (live.workspace&&live.workspace.eventRevision!==eventRevision))
    return fail(409,"The schedule changed while checking this delay. Preview it again.");
  const plan=planRevision?live.workspace?.book.plans[0]:undefined;
  const all=live.rows.map(r=>({division:String(r.division_id),name:String(r.division_name),day:String(r.event_date),
    timezone:String(r.time_zone),revision:Number(r.revision),state:JSON.parse(String(r.state_json)) as RunState}));
  const originDivision=all.find(r=>r.division===origin.division_id)!;
  const first=originDivision.state.matches.find(m=>originDivision.division+":"+m.id===anchor);
  if(!first?.time||!first.court||courtMatchLocked(originDivision.state,first))
    return fail(preview===true?422:409,"That match is no longer movable. Choose a new starting match.");
  const day=first.date??originDivision.day, court=resolveCourt(plan,first)?.name??first.court;
  const originCourt={court,courtId:first.courtId??resolveCourt(plan,first)?.id};
  const start=timeMinutes(first.time);
  const current=venueMinute(new Date().toISOString(),originDivision.timezone);
  const sameCourt=(name:string)=>sameScheduledCourt(plan,originCourt,{court:name});
  if(relocate&&!plan)return fail(422,"Save venue hours in Prepare → Courts before moving bookings off a court.");
  if(relocate&&[...team.bookings,...live.rotation.bookings].some(b=>b.date===day&&b.status==="scheduled"&&sameScheduledCourt(plan,originCourt,b)&&b.start>=start))
    return fail(preview===true?422:409,"This court also has upcoming team matches. Move their bookings from the team division before reviewing these matches.");
  const affected=all.flatMap(r=>r.state.matches.filter(m=>(m.date??r.day)===day&&m.time&&m.court&&sameScheduledCourt(plan,originCourt,m)&&timeMinutes(m.time)>=start).map(m=>({r,m})));
  if(affected.length>MAX_COURT_BATCH)return fail(422,"This delay affects too many matches. Choose a later starting match.");
  if(affected.some(({r,m})=>!inScope.has(r.division)||courtMatchLocked(r.state,m)))
    return fail(preview===true?422:409,"A booking in this delay is locked or managed outside this board. No matches were moved.");
  const courtKey=(name:string)=>name.trim().toLowerCase();
  // A saved plan is authoritative. Otherwise only courts already booked on this day are candidates.
  const candidates=plan?plan.courts.filter(c=>plan.windows.some(w=>w.date===day&&w.court===c.id)).map(c=>c.name):
    live.bookings.filter(b=>b.date===day).map(b=>b.court);
  const otherCourts=[...new Map(candidates.filter(c=>!sameCourt(c)).map(c=>[courtKey(c),c])).values()]
    .sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const requestedCourt=destination===undefined||sameCourt(destination)?court:otherCourts.find(c=>courtKey(c)===courtKey(destination));
  if(!requestedCourt)return fail(preview===true?422:409,"That alternative court is no longer available. Preview the delay again.");
  function evaluate(offset:number,targetCourt:string){
    if(current&&(day<current.date&&!externalRosterEnabled(event)||day===current.date&&start+offset<current.minute))
      return {issue:"Choose a new start time that’s still ahead."} as const;
    if(current&&current.date===day){
      const playing=all.flatMap(r=>r.state.matches.filter(m=>matchInPlay(m)&&(m.date??r.day)===day&&sameScheduledCourt(plan,{court:targetCourt},m)).map(m=>({r,m})));
      for(const {r,m} of playing){
        const forecast=m.estimatedFinishAt??new Date(Date.parse(m.startedAt!)+(courtMinutes(r.state,m)??0)*60000).toISOString();
        const end=venueMinute(new Date(Math.ceil(Date.parse(forecast)/60000)*60000).toISOString(),r.timezone);
        if(!end||end.date!==day||end.minute<=current.minute)return {issue:"A match is still in play. Update its finish estimate or choose another court."} as const;
        if(start+offset<end.minute)return {issue:"This court is not expected to be free at the new start."} as const;
      }
    }
    if(!sameCourt(targetCourt)&&[...live.bookings,...team.bookings,...live.rotation.bookings].some(b=>b.date===day&&b.status==="playing"&&courtKey(b.court)===courtKey(targetCourt)))
      return {issue:"That alternative court still has a match in play."} as const;
    if(affected.some(({m})=>timeMinutes(m.time!)+offset>=1440))
      return {issue:"The delay would move matches past the end of the event day."} as const;
    const onOriginalCourt=sameCourt(targetCourt);
    const byDivision=new Map<string,Map<string,string>>();
    for(const {r,m} of affected){
      if(!byDivision.has(r.division))byDivision.set(r.division,new Map());
      byDivision.get(r.division)!.set(m.id,timeText(timeMinutes(m.time!)+offset));
    }
    const revised=all.map(r=>({...r,state:{...r.state,matches:r.state.matches.map(m=>{
      const time=byDivision.get(r.division)?.get(m.id);
      return time?{...m,time,court:targetCourt,courtId:resolveCourt(plan,{court:targetCourt})?.id??(onOriginalCourt?m.courtId:undefined)}:m;
    })}}));
    const changes=affected.map(({r,m})=>({id:r.division+":"+m.id,division:r.division,divisionName:r.name,
      label:r.name+" · "+matchTitle(r.state,m.a,m.b),before:m.time!,after:byDivision.get(r.division)!.get(m.id)!,
      ...(!onOriginalCourt?{beforeCourt:m.court!,afterCourt:targetCourt}:{})}))
      .sort((a,b)=>a.before.localeCompare(b.before)||a.id.localeCompare(b.id));
    const afterBookings=revised.flatMap(r=>divisionBookings(r.division,r.day,r.state,live.players,plan,live.officials));
    if(relocate&&current?.date===day){
      const affectedKeys=new Set(changes.map(change=>change.id));
      const moved=afterBookings.filter(b=>affectedKeys.has(b.division+":"+b.id));
      for(const playing of [...live.bookings,...team.bookings,...live.rotation.bookings]){
        if(playing.date!==day||playing.status!=="playing")continue;
        const run=all.find(r=>r.division===playing.division);
        const match=run?.state.matches.find(m=>m.id===playing.id);
        const finish=match?.estimatedFinishAt??(match?.startedAt&&playing.minutes
          ?new Date(Date.parse(match.startedAt)+playing.minutes*60000).toISOString():undefined);
        const end=finish&&venueMinute(new Date(Math.ceil(Date.parse(finish)/60000)*60000).toISOString(),originDivision.timezone);
        if(moved.some(b=>(participantOverlap(b.players,playing.players)||officialRoleOverlap(b,playing))&&
          (!end||end.date!==day||end.minute<=current.minute||b.start<end.minute+Math.max(b.rest,playing.rest))))
          return {issue:"A player is still in play or needs more rest. Update the finish estimate or wait for their match to finish."} as const;
      }
    }
    const processes=[];
    for(const [division,moves] of byDivision){
      const r=all.find(x=>x.division===division)!;
      const final=revised.find(x=>x.division===division)!;
      const peers=revised.filter(x=>x.division!==division);
      const checked=checkCourtBatch(r.state,{slots:[...moves].map(([match,time])=>({match,time,court:targetCourt,date:day}))},
        {day:r.day,division,plan,peers,players:live.players});
      if(!checked.ok)return {issue:checked.error} as const;
      const changed=changedBookings(live.bookings.filter(b=>b.division===division),afterBookings.filter(b=>b.division===division));
      const issue=rotationCourtIssue(changed,live.rotation,r.timezone)??sharedCourtIssue(changed,team.bookings)??officialBookingIssue(changed,[...afterBookings,...team.bookings])??moveRecoveryIssue(changed,[...afterBookings,...team.bookings],r.timezone);
      if(issue)return {issue} as const;
      processes.push({division,revision:r.revision,state:final.state});
    }
    const fingerprint=courtDigest([account,event,anchor,offset,targetCourt,eventRevision,planRevision,live.guard,useTeam,team.revision,live.rotation.guard,changes,...(relocate?["relocate"]:[])]);
    return {review:{receipt:fingerprint,changes,option:{minutes:offset,court:targetCourt,firstTime:changes[0].after,
      kind:onOriginalCourt?"same-court" as const:"other-court" as const}},processes:processes.map(p=>({...p,
      detail:{kind:relocate?"event-court-relocate":"event-court-delay",day,court,toCourt:targetCourt,minutes:offset,receipt:fingerprint,changes:changes.filter(c=>c.division===p.division),
        notices:affected.filter(({r})=>r.division===p.division).map(({r,m})=>({match:m.id,entries:[m.a,m.b].flatMap(i=>r.state.pairs[i]?.id?[r.state.pairs[i].id]:[]),
          before:{date:day,court,time:m.time},after:{date:day,court:targetCourt,time:byDivision.get(p.division)?.get(m.id)}}))}}))};
  }
  if(relocate&&preview===true&&destination===undefined){
    const checkedCourts=otherCourts.slice(0,6);
    if(!checkedCourts.length)return fail(422,"There are no other courts open on this event day.");
    let issue="";
    // Keep the first match as close to its original time as possible.
    for(const extra of [0,5,10,15,30,45,60,90,120,180]){
      if(minutes+extra>180)break;
      for(const target of checkedCourts){
        const candidate=evaluate(minutes+extra,target);
        if("review" in candidate&&candidate.review)return {ok:true as const,preview:candidate.review};
        if("issue" in candidate)issue||=candidate.issue??"";
      }
    }
    return fail(422,"No checked court could take every affected match. "+issue+" Move bookings individually in Rehearse across divisions.");
  }
  if(relocate&&sameCourt(requestedCourt))
    return fail(preview===true?422:409,"Choose a different court for these matches.");
  const result=evaluate(minutes,requestedCourt);
  if("issue" in result){
    if(preview!==true)return fail(409,"This delay is no longer available. Preview the current schedule again.");
    if(relocate)return fail(422,result.issue!);
    const alternatives=[];
    // Bound the search for courtside responsiveness. Never offer a start earlier than requested.
    for(const extra of [1,2,3,4,5,10,15,20,30,45,60]){
      if(minutes+extra>180)break;
      const choice=evaluate(minutes+extra,court);
      if("review" in choice&&choice.review){alternatives.push(choice.review);break;}
    }
    searchOtherCourt: for(const extra of [0,5,15]){
      if(minutes+extra>180)break;
      for(const target of otherCourts.slice(0,3)){
        const choice=evaluate(minutes+extra,target);
        if("review" in choice&&choice.review){alternatives.push(choice.review);break searchOtherCourt;}
      }
    }
    return {...fail(422,result.issue!),alternatives};
  }
  const {review,processes}=result;
  if(preview===true)return {ok:true as const,preview:review};
  if(receipt!==review.receipt)return fail(409,"The event schedule changed. Preview the delay again before applying it.");
  // One SQLite statement takes the event-wide lease before writing any rows.
  // Existing audit triggers record every division in the same transaction.
  const updated=await queryD1(`WITH lease AS MATERIALIZED (
    SELECT e.id FROM wpu_studio_events e WHERE e.id=? AND e.revision=? AND e.published_json IS NOT NULL
    AND ${organiserPredicate("e.organisation_id")}
    AND coalesce((SELECT revision FROM wpu_event_schedule_drafts WHERE event_id=e.id),0)=?
    AND ${liveCourtRevisionGuard("e.id")}=? ${useTeam?`AND ${teamCourtRevisionGuard("e.id")}=?`:""} ${rotationCourtCondition(live.rotation,"e.id")}
  ), edits AS MATERIALIZED (
    SELECT json_extract(value,'$.division') AS division,json_extract(value,'$.revision') AS revision,
      json_extract(value,'$.state') AS state,json_extract(value,'$.detail') AS detail FROM json_each(?)
  ) UPDATE wpu_tournament_runs AS target SET revision=target.revision+1,state_json=edits.state,
    actor_account_id=?,action='schedule',detail_json=edits.detail FROM edits
    WHERE target.event_id=(SELECT id FROM lease) AND target.division_id=edits.division AND target.revision=edits.revision
    RETURNING division_id`,[event,eventRevision,account,planRevision,live.guard,...(useTeam?[team.revision]:[]),...rotationCourtParameters(live.rotation),JSON.stringify(processes),account]);
  if(!updated.length)return fail(409,"The event schedule changed. Preview the delay again before applying it.");
  if(updated.length!==processes.length)throw new Error("Unexpected event court delay update count");
  return {ok:true as const,applied:review.changes.length};
}

export async function changeRun(account:string,event:string,division:string,command:Record<string,unknown>,entrantKind:EntrantKind="doubles",standalone=false,officialActor?:string) {
  const delegated=["start-match","official-finish","official-report","official-flag","rally-claim","rally-edit","rally-submit"].includes(String(command.action));
  if(officialActor&&!delegated||!officialActor&&command.action!=="start-match"&&delegated)return fail(403,"This action isn’t available to this role.");
  const scoped=runScope(entrantKind,standalone);
  const unit=entrantKind==="singles"?"player":"pair";
  const run=await runWorkspace(account,event,division,entrantKind,standalone);
  if(!run)return fail(404,"This division is not available in Run tournament.");
  if(command.revision!==run.revision)return fail(409,"This division changed. Reload before saving.");
  if(command.action==="request-score-review"){
    if(officialActor)return fail(403,"This action isn’t available to this role.");
    const result=await submitScoreReviewRequest(account,event,division,run.revision,run.publishedRevision,run.state,command);
    if(!result.ok)return result;
    const updated=await runWorkspace(account,event,division,entrantKind,standalone);
    return updated?{ok:true as const,run:updated}:fail(404,"This division is not available in Run tournament.");
  }
  const officialMatch=officialActor?run.state.matches.find(m=>m.id===command.match&&m.official?.account===officialActor&&m.official.assignedBy===account):undefined;
  if(officialActor&&!officialMatch)return fail(404,"This match is not assigned to you.");
  const scoringEventRevision=command.action==="set-match-formats"?command.eventRevision:undefined;
  if(scoringEventRevision!==undefined&&scoringEventRevision!==run.eventRevision)
    return fail(409,"Scoring settings changed in Prepare. Reload and review the latest rules.");
  const actor=officialActor??account;
  let state=run.state;
  const nextRevision=run.revision+1;
  let action=command.action;
  let detail:Record<string,unknown>={}, publish:string|null=null, lockIds:string[]|null=null;
  let planGuard:{event:number;schedule:number;single?:boolean}|null=null;
  let peerGuard:string|null=null, teamGuard:number|null=null;
  const teamCourts=sharedCourtsEnabled(event);
  const rotationLease=await readRotationCourtLease(event);
  const initial=command.action==="official-assign"||state.matches.some(m=>m.official)||officialActor||state.matches.some(m=>m.finishedAt)||run.hasOrganiserRoster||teamCourts||rotationLease.bookings.length>0||singlesRunEnabled(event)||await approvedHostEvent(event)||command.sharedPlacement===true||state.matches.some(m=>m.date||m.courtId)?structuredClone(state):null;
  async function checkEventRecovery(next:RunState,operation=command.action){
    if(!initial||(!initial.matches.some(m=>m.court)&&!next.matches.some(m=>m.court)))return;
    const [team,players,live,officials]=await Promise.all([
      teamCourts?teamBookingsForLive(event):{revision:0,bookings:[]},divisionBookingPlayers(event,next),liveBookingsForTeams(account,event),bookingOfficialPeople([initial,next]),
    ]);
    if(live.rotation.guard!==rotationLease.guard||live.rotation.enabled!==rotationLease.enabled)return "Rotation court reservations changed. Review the schedule again.";
    const workspace=live.workspace;
    if(teamCourts)teamGuard=team.revision;
    if(workspace&&!planGuard)planGuard={event:workspace.eventRevision,schedule:workspace.revision};
    const plan=workspace?.revision?workspace.book.plans[0]:undefined;
    const own=divisionBookings(division,run!.eventDate,next,players,plan,officials);
    const changed=changedBookings(divisionBookings(division,run!.eventDate,initial,players,plan,officials),own)
      .filter(b=>operation!=="official-assign"||!!b.official);
    const all=[...own,...team.bookings,...live.rotation.bookings,...live.bookings.filter(b=>b.division!==division)];
    // Existing planned checks already lease the live peer revisions. Do not
    // replace that lease with a newer snapshot observed during this check.
    if(peerGuard!==null&&peerGuard!==live.peerGuard(division))return "The court schedule changed. Review it again.";
    peerGuard=live.peerGuard(division);
    const planned=rotationCourtIssue(changed,live.rotation,run!.timezone,operation==="start-match",new Date().toISOString())??officialBookingIssue(changed,all)??sharedCourtIssue(changed,team.bookings)??(run!.hasOrganiserRoster&&operation==="score"
      ?sharedCourtIssue(changed,live.bookings.filter(b=>b.division!==division),false):undefined);
    if(operation==="start-match")return changed.map(slot=>startRecoveryIssue(slot,all,new Date().toISOString())).find(Boolean)??planned;
    return planned??(operation==="score"?undefined:moveRecoveryIssue(changed,all,run!.timezone));
  }
  if(action==="official-assign"){
    if(standalone&&!isManagedPilotEvent(event))return fail(422,"Official reporting isn’t enabled for this format.");
    const match=state.matches.find(m=>m.id===command.match);
    if(!match?.court||!match.time||!state.pairs[match.a]||!state.pairs[match.b]||match.outcome||match.officialReport)
      return fail(422,"Choose an assigned-court match without a submitted result.");
    const code=typeof command.playerCode==="string"?command.playerCode.trim().toUpperCase():null;
    if(code===null)return fail(400,"Enter a WPU Passport ID, or remove the assignment.");
    const old=match.official;
    if(code){
      if(!/^WPU-[A-F0-9]{32}$/.test(code))return fail(422,"Enter the official’s complete WPU Passport ID.");
      const [person]=await queryD1(`SELECT a.id,n.display_name FROM wpu_player_profiles p
        JOIN wpu_persons n ON n.id=p.person_id JOIN wpu_accounts a ON a.person_id=n.id AND a.status='active'
        WHERE p.public_player_code=? AND EXISTS(SELECT 1 FROM wpu_auth_emails x WHERE x.account_id=a.id AND x.verified_at IS NOT NULL)
        ORDER BY a.id LIMIT 1`,[code]);
      if(!person)return fail(422,"No active verified Passport matches this ID.");
      const official=String(person.id);
      const identities=await divisionBookingPlayers(event,state);
      const [id]=await queryD1("SELECT person_id FROM wpu_accounts WHERE id=?",[official]);
      if([match.a,match.b].some(i=>identities.get(state.pairs[i].id)?.includes(String(id?.person_id))))
        return fail(422,"Assign an official who is not playing in this match.");
      match.official={account:official,assignedBy:account,name:String(person.display_name)};
    }else delete match.official;
    if(match.rally?.device&&old?.account!==match.official?.account){delete match.rally.device;match.rally.revision++;}
    action="schedule";detail={kind:"official-assignment",match:match.id,previous:old?.account,assigned:match.official?.account};
  }else if(action==="rally-claim"||action==="rally-edit"||action==="rally-submit"||action==="rally-release"){
    const match=officialMatch??state.matches.find(m=>m.id===command.match);
    if(!rallyPilotEnabled(event)||!match||!match.official||!match.startedAt||match.finishedAt||match.outcome||match.officialReport)
      return fail(409,"Point scoring is not available for this match.");
    const release=action==="rally-release";
    if(!release&&!officialActor)return fail(422,"Open point scoring on the official’s device.");
    const config={doubles:entrantKind==="doubles",bestOf:matchBestOf(state,match),rules:match.gameRules};
    const result=changeRallyLog(match.rally,config,command,release);
    if(!result.ok)return result;
    if(!result.changed)return {ok:true as const,run};
    if(result.outcome){
      const at=new Date().toISOString();
      match.officialReport={id:result.receipt,outcome:result.outcome,at,name:match.official.name};
      match.finishedAt=at;delete match.estimatedFinishAt;
    }
    match.rally=result.log;
    detail={kind:action,match:match.id,boardRevision:result.log.revision,receipt:command.receipt,rally:readRallyEvent(command.rally)};
    action="schedule";
  }else if(action==="official-finish"||action==="official-report"||action==="official-flag"){
    const match=officialMatch!;
    if(match.outcome||!match.court||!match.time)return fail(409,"This match is no longer open for reporting.");
    if(match.rally?.device&&(action==="official-finish"||action==="official-report"))
      return fail(409,"Point scoring is active. Submit its score or ask the desk to end that session.");
    const at=new Date().toISOString();
    if(action==="official-flag"){
      if(!officialFlags.includes(command.flag as OfficialFlag))return fail(422,"Choose a court update to report.");
      if(match.finishedAt&&command.flag!=="call-desk"&&command.flag!=="rule-mismatch")return fail(409,"This court has already been released.");
      match.officialFlag={kind:command.flag as OfficialFlag,at};
    }else{
      if(!match.startedAt)return fail(409,"Start the match before marking the court free or reporting scores.");
      if(action==="official-finish"&&match.finishedAt)return {ok:true as const,run};
      if(action==="official-report"){
        const outcome=parseOutcome(command.outcome,matchBestOf(state,match),match.gameRules);
        if(!outcome||outcome.kind==="walkover"||typeof command.receipt!=="string"||!/^[a-f0-9-]{36}$/.test(command.receipt))
          return fail(422,"Enter the scores of the completed games. Ask the desk to record a walkover.");
        if(match.officialReport)return fail(409,"A report is already waiting for the desk.");
        match.officialReport={id:command.receipt,outcome,at,name:match.official!.name};
        delete match.officialNote;
      }
      match.finishedAt??=at;delete match.estimatedFinishAt;
    }
    detail={kind:action,match:match.id,report:action==="official-report"?match.officialReport:undefined,flag:match.officialFlag};
    action="schedule";
  }else if(action==="official-return"||action==="official-clear-flag"){
    const match=state.matches.find(m=>m.id===command.match);
    if(!match||match.outcome||action==="official-return"&&(!match.officialReport||match.officialReport.id!==command.receipt))
      return fail(409,"This report changed. Reload before reviewing it.");
    if(action==="official-return"){
      const reason=typeof command.reason==="string"?command.reason.trim():"";
      if(!reason||reason.length>300)return fail(422,"Tell the official what to check before submitting again.");
      detail={kind:action,match:match.id,report:match.officialReport,reason};
      match.officialNote=reason;match.returnedOfficialReceipt=match.officialReport?.id;delete match.officialReport;
    }else{
      detail={kind:action,match:match.id,flag:match.officialFlag};
      delete match.officialFlag;
    }
    action="schedule";
  }else if(action==="set-match-formats"){
    const formats=parseMatchFormats(command.formats);
    if(!formats||!standalone&&!run.poolFormat&&(formats.knockout!==1||formats.rules?.knockout!==undefined||formats.rounds||formats.thirdPlace)||
      state.standaloneKnockout?.doubleElimination&&(formats.rounds||formats.thirdPlace))
      return fail(422,"Choose valid game rules for each available stage.");
    const previous=state.matchFormats??{pool:1,knockout:1};
    const placementChanged=!!previous.thirdPlace!==!!formats.thirdPlace;
    if(placementChanged&&state.matches.some(m=>m.stage==="knockout"&&(!canUpdateMatchRules(m)||m.placement&&m.court)))
      return fail(409,"Choose whether to play for third place before knockout play starts or that playoff is scheduled.");
    if(!state.pools?.knockout&&state.matches.some(match=>match.stage==="knockout"&&match.time)&&
      !!formats.thirdPlace!==!!state.matchFormats?.thirdPlace)
      return fail(409,"Keep the placement playoff setting while knockout courts are reserved.");
    state.matches=state.matches.map(match=>canUpdateMatchRules(match)?match:{...match,bestOf:matchBestOf(state,match)});
    state.matchFormats=formats;state.matchFormatsOverride=true;
    if(placementChanged&&lockedKnockout(state)){
      state.matches=[...state.matches.filter(m=>m.stage!=="knockout"),...knockoutMatches(state)];
    }
    action="schedule";detail={kind:"match-format",previous,formats};
  }else if(action==="check-in"){
    if(state.pairs.length)return fail(409,"The roster is already locked.");
    const ids=command.ids;
    if(!Array.isArray(ids)||ids.length>run.maxPairs||new Set(ids).size!==ids.length||
      !ids.every(id=>isEventId(id)&&run.candidates.some(p=>p.id===id)))return fail(422,"Choose "+unit+"s from the confirmed entries.");
    state.checkedIn=ids;
    detail={checkedIn:ids};
  }else if(action==="lock"){
    if(state.pairs.length)return fail(409,"The roster is already locked.");
    if(!run.registrationClosed||run.activeOffers)return fail(409,"Wait for the entry deadline and any active waitlist offers before locking the roster.");
    const pairs=run.candidates.filter(p=>state.checkedIn.includes(p.id));
    if(pairs.length!==state.checkedIn.length)return fail(409,"A checked-in "+unit+" is no longer confirmed. Review check-in before locking.");
    if(pairs.length<run.minPairs||pairs.length>run.maxPairs)return fail(422,"Check in between "+run.minPairs+" and "+run.maxPairs+" confirmed "+unit+"s.");
    if(run.poolFormat&&command.advance!==undefined&&command.advance!==1&&command.advance!==2)return fail(422,"Choose one or two qualifiers per pool.");
    const poolCount=command.poolCount;
    if(!standalone&&poolCount!==undefined&&!(poolCount===1&&!run.poolFormat)&&(typeof poolCount!=="number"||!livePoolCounts(pairs.length).includes(poolCount)))
      return fail(422,"Choose a pool count that leaves between 2 and 16 entries in each pool.");
    if(state.startingScore&&pairs.some(p=>!p.pairKind))return fail(422,"Record both players’ gender for every pair before locking starting scores.");
    state.pairs=pairs;
    if(standalone){
      if(command.confirmed!==true)return fail(422,"Confirm the seeded draw before locking.");
      const draw=createStandaloneKnockout(pairs,command.seedOrder,run.format);
      if(!draw)return fail(422,"Provide each checked-in entrant exactly once, in seed order.");
      state.standaloneKnockout=draw;
      state.matches=knockoutMatches(state);
    }else if(run.poolFormat||typeof poolCount==="number"&&poolCount>1){
      state.pools=startLivePools(pairs.length,crypto.randomUUID(),command.advance===1||command.advance===2?command.advance:state.poolAdvance??2,typeof poolCount==="number"?poolCount:undefined,!run.poolFormat);
      state.matches=poolMatches(state.pools.groups);
    }else{
      state.matches=circleDraw(pairs.length);
      if(state.scoring?.countback)state.scoringSeed=crypto.randomUUID();
    }
    lockIds=pairs.map(p=>p.id);
    detail={pairs:lockIds,matches:state.matches.length,...(state.standaloneKnockout?{draw:state.standaloneKnockout}:{}),...(state.pools?{poolSeed:state.pools.seed,pools:state.pools.groups,advance:state.pools.advance}:{})};
  }else if(action==="edit-groups"){
    if(groupScoresLocked(state))return fail(409,"Groups locked when the first score was saved.");
    if(command.basis!==run.revision)return fail(409,"The draw changed. Reopen Edit groups to review the latest matches.");
    if(!state.matches.length)return fail(422,"Generate the draw before editing groups.");
    const counts=run.poolFormat?livePoolCounts(state.pairs.length):[1,...livePoolCounts(state.pairs.length)];
    const groups=readGroupEdit(command.groups,state.pairs.map((_,i)=>String(i)),counts,16);
    if(!groups)return fail(422,"Use each entry once and keep between 2 and 16 entries in every group.");
    const scoring=command.poolScoring===undefined?undefined:parseLeagueScoring(command.poolScoring);
    if(scoring===null)return fail(422,"Choose valid pool points and countback.");
    const numeric=groups.map(group=>group.map(Number));
    if(!sameGroups(state.pools?.groups??[state.pairs.map((_,i)=>i)],numeric)){
      const next=reviseLiveGroups(state,numeric,state.pools?.seed??crypto.randomUUID(),nextRevision,!run.poolFormat);
      if(!next)return fail(409,"Keep the players in any match already in play together in one group.");
      state=next;
    }
    if(scoring){
      state.scoring=scoring;
      if(scoring.countback&&!state.pools)state.scoringSeed??=crypto.randomUUID();
    }
    action="lock";detail={kind:"edit-groups",groups:numeric,poolSeed:state.pools?.seed,scoring};
  }else if(action==="move-pool"){
    const {from,to,pair,swap}=command;
    if(typeof from!=="number"||typeof to!=="number"||typeof pair!=="number"||swap!==undefined&&typeof swap!=="number"||
      ![from,to,pair,...(swap===undefined?[]:[swap])].every(Number.isInteger))return fail(422,"Choose valid pools and a "+unit+".");
    const amended=moveLivePool(state,from,to,pair,swap);
    if(!amended)return fail(409,"Pool changes must leave enough entries in each pool and must happen before a score is recorded.");
    if(state.matches.some(m=>m.court)&&command.confirmed!==true)return fail(422,"Confirm that changing groups clears their court schedule.");
    state=amended;action="lock";detail={kind:"pool-move",from,to,pair,swap};
  }else if(action==="lock-knockout"){
    if(!state.pools||state.pools.poolOnly||state.pools.knockout)return fail(409,"This knockout draw is not available to lock.");
    if(command.confirmed!==true)return fail(422,"Confirm the qualifier review before locking the knockout.");
    const mode=command.mode??"random";
    if(mode!=="seeded"&&mode!=="random"&&mode!=="crossover")return fail(422,"Choose a knockout draw mode.");
    const {draw:preview,error}=checkLiveKnockout(state,mode,command.seedingPoints,command.seats);
    if(!preview)return fail(422,error??"No valid knockout draw could be created.");
    state.pools.knockout=preview;
    state.matches=[...state.matches.filter(match=>match.stage!=="knockout"),...knockoutMatches(state)];
    action="lock";detail={kind:"knockout",seed:"knockout:"+state.pools.seed,seats:preview.seats,entries:preview.entries,receipt:preview.receipt};
  }else if(action==="adjust-knockout"){
    if(command.confirmed!==true||!Array.isArray(command.seats))return fail(422,"Review and confirm the opening positions.");
    const checked=reviewLiveKnockoutAdjustment(state,command.seats);
    if(!checked.draw||!state.pools)return fail(422,checked.error??"The knockout draw cannot be changed.");
    const previous=state.pools.knockout?.seats;
    state.pools.knockout=checked.draw;
    state.matches=state.matches.filter(match=>match.stage!=="knockout").concat(knockoutMatches(state));
    action="lock";detail={kind:"knockout-adjustment",previous,seats:checked.draw.seats,receipt:checked.draw.receipt};
  }else if(action==="schedule"){
    const knockout=standalone||command.stage==="knockout";
    if(knockout&&!lockedKnockout(state))return fail(422,"Lock the knockout draw before assigning courts.");
    if(!knockout&&state.pools?.knockout)return fail(409,"Pool times are locked after the knockout draw.");
    const target=state.matches.filter(m=>knockout?m.stage==="knockout":m.stage!=="knockout");
    const {guard,workspace,check}=await liveCourtContext(account,event,division,state,run.eventDate);
    const day=typeof command.date==="string"?command.date:run.eventDate;
    if(day!==run.eventDate&&!check.plan?.days.includes(day))return fail(422,"Choose an event day in the saved venue plan.");
    const remaining=target.filter(m=>!m.completedResult);
    if(target.some(m=>m.date&&m.date!==day&&!m.completedResult))return fail(422,"This stage has bookings on another day. Use the shared schedule to move them individually.");
    const rest=check.plan?.rules.find(r=>r.division===division)?.rest??check.plan?.timing?.rest??0;
    let courtNames=command.courts;
    const usingVenueIds=command.courtIds!==undefined;
    if(usingVenueIds){
      const ids=command.courtIds;
      if(!check.plan)return fail(422,"Save your venue courts in Get ready before assigning matches.");
      if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)
        return fail(422,"Choose at least one open court.");
      const names=ids.map(id=>check.plan?.windows.some(window=>window.date===day&&window.court===id)?
        check.plan.courts.find(court=>court.id===id)?.name:undefined);
      if(names.some(name=>!name))return fail(422,"A selected court is closed or no longer in the venue plan. Reload the division and choose from the saved courts.");
      courtNames=names;
    }
    const matches=assignCourts(remaining,command.start,command.minutes,courtNames,rest,usingVenueIds?16:8);
    if(!matches)return fail(422,"Choose distinct courts and valid match slots that fit on the event day. Bulk scheduling is locked once a match starts or a result is recorded.");
    const duration=Number(command.minutes);
    const checked=checkGeneratedCourtSchedule(state,matches.map(m=>({...m,...(command.date?{date:day}:{})})),duration,check);
    if(!checked.ok)return fail(422,checked.error+" Choose another start time or court list.");
    if(usingVenueIds){
      const receipt=courtDigest([account,event,division,run.revision,guard,workspace?.revision,workspace?.eventRevision,duration,day,checked.changes]);
      if(command.preview===true){
        const next={...state,matches:checked.matches,courtMinutes:{...state.courtMinutes,[knockout?"knockout":"play"]:duration}};
        const error=await checkEventRecovery(next);
        return error?fail(422,error):{ok:true as const,preview:checked.changes,receipt};
      }
      if(command.confirmed!==true||command.receipt!==receipt)
        return fail(409,"The schedule changed or was not reviewed. Preview it again before saving.");
    }
    if(!knockout&&state.pools)state.pools.minutes=duration;
    state.courtMinutes={...state.courtMinutes,[knockout?"knockout":"play"]:duration};
    state.matches=checked.matches;
    if(workspace)planGuard={event:workspace.eventRevision,schedule:workspace.revision};
    peerGuard=guard;
    detail={date:day,start:command.start,minutes:command.minutes,courts:courtNames,stage:knockout?"knockout":"pool-play"};
  }else if(action==="match-court"){
    const edit=readCourtEdit(command);
    if(!edit)return fail(422,"Choose a match, court and valid time.");
    const {guard,workspace,check}=await liveCourtContext(account,event,division,state,run.eventDate);
    const checked=checkCourtEdit(state,edit,check);
    if(!checked.ok)return fail(command.sharedPlacement===true&&command.confirmed===true?409:422,checked.error);
    const receipt=command.sharedPlacement===true?createHash("sha256").update(JSON.stringify([account,event,division,run.revision,guard,
      workspace?.eventRevision,workspace?.revision,checked.minutes,checked.changes])).digest("hex"):undefined;
    if(command.preview===true){
      const error=await checkEventRecovery({...state,matches:checked.matches,courtMinutes:{...state.courtMinutes,[checked.stage]:checked.minutes}});
      return error?fail(422,error):{ok:true as const,preview:checked.changes,receipt};
    }
    if(command.confirmed!==true)return fail(422,"Review and confirm the court changes before saving.");
    if(receipt!==undefined&&command.receipt!==receipt)return fail(409,"The schedule changed. Review this booking again before confirming.");
    state.matches=checked.matches;
    state.courtMinutes={...state.courtMinutes,[checked.stage]:checked.minutes};
    if(checked.stage==="play"&&state.pools)state.pools.minutes=checked.minutes;
    if(workspace)planGuard={event:workspace.eventRevision,schedule:workspace.revision};
    peerGuard=guard;
    action="schedule";detail={kind:"match-court",changes:checked.changes};
  }else if(action==="rehearsal-courts"){
    if(command.sourceRevision!==run.revision)return fail(409,"Live has changed since this rehearsal was copied. Start a new rehearsal from Live.");
    const batch=readCourtBatch(command.batch);
    if(!batch)return fail(422,"Choose valid upcoming court changes.");
    const {guard,workspace,check}=await liveCourtContext(account,event,division,state,run.eventDate);
    const checked=checkCourtBatch(state,batch,check);
    if(!checked.ok)return fail(422,checked.error);
    if(command.preview===true){
      const error=await checkEventRecovery({...state,matches:checked.matches,courtMinutes:checked.durations});
      return error?fail(422,error):{ok:true as const,preview:checked.changes};
    }
    if(command.confirmed!==true)return fail(422,"Review and confirm these court changes in Live before saving.");
    state.matches=checked.matches;
    state.courtMinutes=checked.durations;
    if(workspace)planGuard={event:workspace.eventRevision,schedule:workspace.revision};
    peerGuard=guard;
    action="schedule";detail={kind:"live-state-rehearsal",sourceRevision:run.revision,changes:checked.changes};
  }else if(action==="start-match"){
    const match=state.matches.find(m=>m.id===command.match);
    if(!match?.court||!match.time||match.outcome||match.a<0||match.b<0)return fail(422,"Choose a scheduled match with both entries assigned.");
    if(match.startedAt)return {ok:true as const,run};
    if(officialActor){
      const clock=venueMinute(new Date().toISOString(),run.timezone),day=match.date??run.eventDate;
      if(!clock||clock.date<day||clock.date===day&&clock.minute<timeMinutes(match.time))
        return fail(409,"This match is not due yet. Ask the desk to approve an earlier start.");
    }
    const {peers,players,guard,check,workspace}=await liveCourtContext(account,event,division,state,run.eventDate);
    if(workspace)planGuard={event:workspace.eventRevision,schedule:workspace.revision};
    const other=state.matches.find(m=>m.id!==match.id&&matchInPlay(m)&&
      (sameScheduledCourt(check.plan,m,match)||[m.a,m.b].some(i=>i===match.a||i===match.b)));
    if(other)return fail(422,"Another match is already in play on that court or for one of these "+unit+"s.");
    const playing=[match.a,match.b].flatMap(i=>players.get(state.pairs[i].id)??[]);
    for(const peer of peers)if(peer.state.matches.some(m=>matchInPlay(m)&&
      (sameScheduledCourt(check.plan,m,match)||
        participantOverlap(playing,[m.a,m.b].flatMap(i=>players.get(peer.state.pairs[i]?.id)??[])))))
      return fail(422,"This court or one of the players is already in play in "+peer.name+".");
    peerGuard=guard;
    match.startedAt=new Date().toISOString();
    action="schedule";detail={kind:"match-started",match:match.id};
  }else if(action==="proposed-court-move"){
    const proposal=readCourtProposal(command.proposal);
    if(!proposal||proposal.division!==division)return fail(422,"Choose a checked proposal for this division.");
    const [workspace,choices]=await Promise.all([loadSchedule(account,event),runChoices(account,event,entrantKind,standalone)]);
    if(run.eventDivisionCount!==1||choices.length!==1||choices[0].id!==division)return fail(422,"Direct rehearsal moves are supported for a single live division only.");
    if(!workspace||workspace.eventRevision!==proposal.eventRevision||workspace.revision!==proposal.scheduleRevision)
      return fail(409,"The court plan changed. Run rehearsal again before using this move.");
    const plan=workspace.book.plans.find(p=>p.id===proposal.plan);
    if(!plan)return fail(422,"This court plan is no longer available.");
    const checked=validateCourtProposal(state,proposal,plan,run.eventDate);
    if(!checked.ok)return fail(422,checked.reason);
    if(command.confirmed!==true)return fail(422,"Confirm before changing the real schedule.");
    planGuard={event:workspace.eventRevision,schedule:workspace.revision,single:true};
    state.matches=checked.matches;action="schedule";
    detail={kind:"rehearsal-move",match:checked.target.id,court:checked.target.court,time:checked.target.time};
  }else if(action==="court-estimate"){
    const match=state.matches.find(m=>m.id===command.match);
    const minutes=command.minutes;
    if(!match||!matchInPlay(match))return fail(409,"This match is no longer in play.");
    if(minutes!==null&&(typeof minutes!=="number"||!Number.isInteger(minutes)||minutes<1||minutes>120))
      return fail(400,"Enter 1 to 120 minutes remaining, or clear the estimate.");
    match.estimatedFinishAt=minutes===null?undefined:new Date(Date.now()+minutes*60000).toISOString();
    action="schedule";detail={kind:"court-estimate",match:match.id,estimatedFinishAt:match.estimatedFinishAt};
  }else if(action==="score"){
    const match=state.matches.find(m=>m.id===command.match);
    const reported=match?.officialReport;
    const completedResult=command.completedResult===true;
    if(completedResult&&(reported||match?.official||match?.startedAt||match?.rally||match?.outcome&&!match.completedResult))
      return fail(409,"Use the assigned official or live score controls for this match.");
    if(completedResult&&!state.completedResultsConfirmed&&command.confirmCompletedResult!==true)
      return fail(409,"Confirm that you’re recording an official result for a match that has already been played.");
    if(match?.rally?.device&&!reported&&!match.outcome)return fail(409,"Point scoring is active. Release the scorer device before entering a desk result.");
    if(reported&&command.officialReceipt!==reported.id)return fail(409,"Review or return the official’s report before entering a different score.");
    if(command.officialReceipt!==undefined&&reported?.id!==command.officialReceipt)return fail(409,"This score report changed before verification.");
    if(!match||match.a<0||match.b<0||!state.pairs[match.a]||!state.pairs[match.b])
      return fail(422,"Choose a drawn match with both entries assigned.");
    const exception=parseScoreFormat(command.scoreException);
    const exceptionReason=typeof command.exceptionReason==="string"?command.exceptionReason.trim():"";
    if(command.scoreException!==undefined&&(!exception||!exceptionReason||exceptionReason.length>300))
      return fail(422,"Choose the format actually played and give a reason of up to 300 characters.");
    if(exception&&(reported||match.rally||match.acceptedOfficialReceipt))
      return fail(409,"Match rules are fixed for the assigned official or active scorer. Review this result with the tournament desk.");
    const priorRules=match.gameRules;
    const priorBestOf=matchBestOf(state,match);
    const effectiveRules=exception?{...exception.settings,start:priorRules?.start??[0,0] as [number,number]}:priorRules;
    const outcome=parseOutcome(reported?.outcome??command.outcome,exception?.bestOf??priorBestOf,effectiveRules);
    if(!outcome||exception&&outcome.kind==="walkover")
      return fail(422,"Enter valid completed games and a match winner under the rules used.");
    if(!completedResult&&!match.court)return fail(422,"Use completed-result entry to record a score without a court booking.");
    if(completedResult&&outcome.kind==="walkover")return fail(422,"Award a walkover from the scheduled match so its original start time can be checked.");
    if(!exception&&JSON.stringify(match.outcome)===JSON.stringify(outcome))return {ok:true as const,run};
    if(outcome.kind==="walkover"&&walkoverTooEarly(match.walkoverNotBefore,new Date().toISOString(),run.timezone))
      return fail(422,"A walkover cannot be recorded before this match’s original booked start.");
    const previous=match.outcome;
    if(!previous&&state.pools?.knockout&&match.stage!=="knockout")return fail(409,"Pool results are locked because the knockout draw is official.");
    if(previous){
      const reason=typeof command.reason==="string"?command.reason.trim():"";
      if(!reason||reason.length>300)return fail(422,"Give a correction reason of up to 300 characters.");
      const impact=reviewScoreCorrection(state,match.id,outcome);
      if(!impact.ok)return fail(409,impact.message);
      if(impact.changesDraw&&command.confirmedCorrectionImpact!==true)
        return fail(422,"Review and confirm the changed future knockout fixtures before saving this correction.");
      action="correct";
      detail={match:match.id,previous,outcome,reason,impact:{changesDraw:impact.changesDraw,affected:impact.affected}};
    }else detail={match:match.id,outcome,...(reported?{kind:"official-score-verified",report:reported}: {})};
    if(exception){
      detail={...detail,scoreException:{previous:{bestOf:priorBestOf,rules:priorRules??{...defaultGameSettings,start:[0,0]}},
        effective:{bestOf:exception.bestOf,rules:effectiveRules},reason:exceptionReason}};
      match.scoreException=exception;
      match.bestOf=exception.bestOf;
      match.gameRules=effectiveRules;
    }
    if(!previous&&match.startedAt)match.finishedAt??=new Date().toISOString();
    if(reported)match.acceptedOfficialReceipt=reported.id;
    delete match.officialReport;delete match.officialNote;delete match.officialFlag;
    match.estimatedFinishAt=undefined;
    match.outcome=outcome;
    if(completedResult){
      match.completedResult=true;
      state.completedResultsConfirmed=true;
      detail={...detail,source:"completed-result"};
    }
    if(match.stage==="knockout"){
      const next=knockoutMatches(state);
      if(previous&&state.standaloneKnockout?.doubleElimination){
        const byId=new Map(next.map(m=>[m.id,m]));
        if(state.matches.some(m=>{
          const after=byId.get(m.id);
          return m.id!==match.id&&(m.startedAt||m.outcome||m.officialReport)&&
            (!after||after.a!==m.a||after.b!==m.b);
        }))return fail(409,"This changes a match that has already started or been scored. The correction needs an official review.");
      }
      state.matches=[...state.matches.filter(m=>m.stage!=="knockout"),...next];
    }
  }else if(action==="publish"){
    if(!state.matches.length||state.pools&&!state.pools.poolOnly&&!state.pools.knockout||state.matches.some(m=>!m.outcome||!m.court&&!m.completedResult))return fail(422,"Record a result for every match before publishing.");
    if(run.revision===run.publishedRevision)return {ok:true as const,run};
    if(command.confirmed!==true)return fail(422,"Confirm that the organiser has verified the results.");
    const pools:PublicPool[]|undefined=state.pools?livePoolTables(state).map(table=>({name:table.name,advances:table.advances,rows:table.rows.map(({entry,...r})=>({pair:entry.pair,...r}))})):undefined;
    const result=publicRun(state,pools);
    const input=!isAcceptanceEvent(event)&&entrantKind==="doubles"&&!standalone&&!run.externalRoster?await previewRankingInput(event,division,run.slug,run.publishedRevision):undefined;
    publish=JSON.stringify(result);
    // The existing publish trigger appends the edition in the same transaction as the verified result.
    detail={matches:state.matches.length,replaces:run.publishedRevision,...(input?{provisional:calculateProvisionalAwards(result,input)}:{})};
  }else return fail(400,"Unknown tournament action.");

  const plan=state.startingScore;
  if(plan?.gameTo||state.matchFormats||command.action==="set-match-formats"){
    state.matches=state.matches.map(match=>{
      if(!canUpdateMatchRules(match)||command.action!=="set-match-formats"&&(match.bestOf||match.gameRules))return match;
      return {...match,...fixtureScoringRules(state,match)};
    });
    if(state.matches.some(match=>match.gameRules?.start.some(score=>score>=match.gameRules!.target)))
      return fail(422,"The points target must be greater than the starting score.");
  }
  if(["schedule","match-court","rehearsal-courts","start-match","proposed-court-move","score","official-assign"].includes(String(command.action))){
    const issue=await checkEventRecovery(state);
    if(issue)return fail(422,issue);
  }
  const activeOfficial=officialActor?"AND EXISTS(SELECT 1 FROM wpu_accounts official JOIN wpu_auth_emails email ON email.account_id=official.id AND email.verified_at IS NOT NULL WHERE official.id=? AND official.status='active')":"";
  const currentScoringDraft=scoringEventRevision!==undefined?"AND e.revision=?":"";
  const currentTeams=teamGuard!==null?`AND ${teamCourtRevisionGuard("e.id")}=?`:"";
  const currentPlan=planGuard?`AND e.revision=? AND coalesce((SELECT revision FROM wpu_event_schedule_drafts WHERE event_id=e.id),0)=?
    ${planGuard.single?`AND json_array_length(e.published_json,'$.programme.divisions')=1 AND
      (SELECT count(*) FROM wpu_event_registration r JOIN wpu_studio_events e2 ON e2.id=r.event_id WHERE e2.id=e.id AND ${eligible(entrantKind,standalone)})=1`:""}`:"";
  const currentPeers=peerGuard!==null?`AND (SELECT json_group_array(json_array(division_id,revision)) FROM
    (SELECT division_id,revision FROM wpu_tournament_runs WHERE event_id=e.id AND division_id<>r.division_id ORDER BY division_id))=?`:"";
  const externalReceipt=run.externalRoster&&lockIds?(await readExternalRoster(account,event,division))[0]:undefined;
  if(run.externalRoster&&lockIds&&(!externalReceipt||externalReceipt.entries.filter(e=>lockIds!.includes(e.id)).some(e=>{
    const candidate=run.candidates.find(p=>p.id===e.id);
    return !candidate||candidate.label!==e.label||JSON.stringify(candidate.externalPlayers)!==JSON.stringify(e.players.map(p=>p.key));
  })))return fail(409,"The roster changed. Reload before locking.");
  const lockedEntries=run.externalRoster?`SELECT count(*) FROM wpu_event_external_rosters x, json_each(x.entries_json) item
      WHERE x.event_id=r.event_id AND x.division_id=r.division_id AND json_extract(item.value,'$.id') IN (SELECT value FROM json_each(?))`:
    `SELECT count(*) FROM wpu_event_entries t WHERE t.event_id=r.event_id AND t.division_id=r.division_id
       AND t.status='confirmed' AND ${entryShape(entrantKind)} AND t.id IN (SELECT value FROM json_each(?))`;
  const rows=await queryD1(`INSERT INTO wpu_tournament_runs(event_id,division_id,revision,state_json,public_json,public_revision,actor_account_id,action,detail_json)
    SELECT r.event_id,r.division_id,?,?,?,?,?,?,? ${fromRegistration}
    WHERE ${scoped} AND r.division_id=? ${currentPlan} ${currentPeers} ${currentTeams} ${rotationCourtCondition(rotationLease,"e.id")} ${activeOfficial} ${currentScoringDraft} AND
      (? IS NULL OR (r.closes_at<=unixepoch() AND NOT ${activeOffers} AND
        (${lockedEntries})=?
        ${run.externalRoster?"AND (? IS NULL OR (SELECT receipt FROM wpu_event_external_rosters WHERE event_id=r.event_id AND division_id=r.division_id)=?)":""}))
    ON CONFLICT(event_id,division_id) DO UPDATE SET revision=excluded.revision,state_json=excluded.state_json,
      public_json=coalesce(excluded.public_json,wpu_tournament_runs.public_json),
      public_revision=coalesce(excluded.public_revision,wpu_tournament_runs.public_revision),
      actor_account_id=excluded.actor_account_id,action=excluded.action,detail_json=excluded.detail_json
    WHERE wpu_tournament_runs.revision=? RETURNING revision`,
    [nextRevision,JSON.stringify(state),publish,publish?nextRevision:null,actor,action,JSON.stringify(detail),event,account,division,...(planGuard?[planGuard.event,planGuard.schedule]:[]),...(peerGuard!==null?[peerGuard]:[]),...(teamGuard!==null?[teamGuard]:[]),...rotationCourtParameters(rotationLease),...(officialActor?[officialActor]:[]),...(typeof scoringEventRevision==="number"?[scoringEventRevision]:[]),
      lockIds?1:null,JSON.stringify(lockIds??[]),lockIds?.length??0,...(run.externalRoster?[externalReceipt?.receipt??null,externalReceipt?.receipt??null]:[]),run.revision]);
  if(!rows.length)return fail(409,"The roster or workspace changed. Reload before saving.");
  return {ok:true as const,run:await runWorkspace(account,event,division,entrantKind,standalone)};
}

const publicScope="e.slug=? AND e.published_json IS NOT NULL AND o.status='verified' AND x.public_json IS NOT NULL";
const publicSource=`FROM wpu_tournament_runs x JOIN wpu_event_registration r ON r.event_id=x.event_id AND r.division_id=x.division_id
  JOIN wpu_studio_events e ON e.id=x.event_id JOIN wpu_organisations o ON o.id=e.organisation_id`;
export async function publicResultIds(slug:string) {
  if(!await tournamentRunReady())return [];
  return (await queryD1(`SELECT x.division_id ${publicSource} WHERE ${publicScope}`,[slug])).map(r=>String(r.division_id));
}
export async function playerCourtUpdates(account:string,entryIds:readonly string[]){
  const updates=new Map<string,{recordedAt:string;before:EventCourtChange["after"];after:EventCourtChange["after"]}[]>();
  if(!entryIds.length||!await tournamentRunReady())return updates;
  const withPlan=await scheduleReady();
  const rows=await queryD1(`SELECT t.id,u.recorded_at,json_extract(n.value,'$.before') AS previous,json_extract(n.value,'$.after') AS current
    FROM wpu_accounts a JOIN wpu_event_entries t ON (t.lead_id=a.person_id OR t.partner_id=a.person_id)
    JOIN wpu_tournament_run_audit u ON u.event_id=t.event_id AND u.division_id=t.division_id AND u.action='schedule'
    JOIN wpu_studio_events e ON e.id=t.event_id JOIN wpu_organisations o ON o.id=e.organisation_id
    JOIN json_each(u.detail_json,'$.notices') n
    ${withPlan?"LEFT JOIN wpu_event_schedule_drafts p ON p.event_id=e.id":""}
    WHERE a.id=? AND a.status='active' AND t.status='confirmed' AND e.published_json IS NOT NULL AND o.status='verified'
      AND t.id IN (SELECT value FROM json_each(?))
      AND t.id IN (SELECT value FROM json_each(n.value,'$.entries'))
      AND ${scheduleStageSQL("e.draft_json",withPlan?"p.plan_json":undefined)}='fixtures'
    ORDER BY u.recorded_at DESC,u.revision DESC LIMIT 80`,[account,JSON.stringify(entryIds)]);
  for(const row of rows){
    const id=String(row.id),list=updates.get(id)??[];
    if(list.length>=5)continue;
    list.push({recordedAt:String(row.recorded_at),before:JSON.parse(String(row.previous)),after:JSON.parse(String(row.current))});
    updates.set(id,list);
  }
  return updates;
}

export async function playerMatchAssignments(account:string,entryIds:readonly string[]) {
  const assignments=new Map<string,PlayerMatch&{day:string;timezone:string}>();
  if(!entryIds.length||!await tournamentRunReady())return assignments;
  const withPlan=await scheduleReady();
  const rows=await queryD1(`SELECT t.id,t.division_id,e.slug,r.event_date,r.time_zone,x.state_json,${withPlan?"p.plan_json":"NULL AS plan_json"} FROM wpu_accounts a
    JOIN wpu_event_entries t ON (t.lead_id=a.person_id OR t.partner_id=a.person_id)
    JOIN wpu_event_registration r ON r.event_id=t.event_id AND r.division_id=t.division_id
    JOIN wpu_tournament_runs x ON x.event_id=t.event_id AND x.division_id=t.division_id
    JOIN wpu_studio_events e ON e.id=t.event_id JOIN wpu_organisations o ON o.id=e.organisation_id
    ${withPlan?"LEFT JOIN wpu_event_schedule_drafts p ON p.event_id=e.id":""}
    WHERE a.id=? AND a.status='active' AND t.status='confirmed' AND e.published_json IS NOT NULL AND o.status='verified'
    AND t.id IN (SELECT value FROM json_each(?))
    AND ${scheduleStageSQL("e.draft_json",withPlan?"p.plan_json":undefined)}='fixtures'`,[account,JSON.stringify(entryIds)]);
  for(const row of rows){
    const day=String(row.event_date),timezone=String(row.time_zone);
    try{
      const today=new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:timezone}).format(new Date());
      const plan=row.plan_json?parseScheduleBook(JSON.parse(String(row.plan_json)))?.plans[0]:undefined;
      const match=nextPlayerMatch(JSON.parse(String(row.state_json)) as RunState,String(row.id),{eventDay:day,today,plan,reference:id=>matchReference(String(row.slug),String(row.division_id),id)});
      if(match)assignments.set(String(row.id),{...match,day:"day" in match?match.day??day:day,timezone});
    }catch{/* A malformed or obsolete assignment must not hide the player’s other entries. */}
  }
  return assignments;
}
export async function publicResultLinks(entries:readonly {eventSlug:string;divisionId:string}[]) {
  if(!entries.length||!await tournamentRunReady())return new Set<string>();
  const keys=entries.map(entry=>entry.eventSlug+"/"+entry.divisionId);
  const rows=await queryD1(`SELECT e.slug || '/' || x.division_id AS entry_key ${publicSource}
    WHERE e.published_json IS NOT NULL AND o.status='verified' AND x.public_json IS NOT NULL
    AND (e.slug || '/' || x.division_id) IN (SELECT value FROM json_each(?))`,[JSON.stringify(keys)]);
  return new Set(rows.map(row=>String(row.entry_key)));
}
export async function publicResultFor(slug:string,division:string) {
  if(!await tournamentRunReady())return null;
  const withPlan=await scheduleReady();
  const [row]=await queryD1(`SELECT r.division_name,r.event_date,r.time_zone,x.public_json,x.public_revision,
    ${scheduleStageSQL("e.draft_json",withPlan?"p.plan_json":undefined)} AS schedule_stage,
    json_extract(e.published_json,'$.programme.title') AS title ${publicSource}
    ${withPlan?"LEFT JOIN wpu_event_schedule_drafts p ON p.event_id=e.id":""} WHERE ${publicScope} AND x.division_id=?`,[slug,division]);
  if(!row)return null;
  const result=JSON.parse(String(row.public_json)) as PublicRun;
  if(row.schedule_stage!=="fixtures")result.matches=result.matches.map(m=>({...m,court:undefined,date:undefined,time:undefined,startedAt:undefined}));
  return {name:String(row.division_name),title:String(row.title),eventDate:String(row.event_date),timezone:String(row.time_zone),
    revision:Number(row.public_revision),result};
}

// Resolve the locked roster through immutable person IDs, never through display names or an input player code.
// The audit join selects only the current published revision, so corrections do not count twice.
export async function passportSportingRecord(account:string):Promise<SportingRecord>{
  const records:SportingResult[]=[];
  if(!await tournamentRunReady())return {records,seasons:[]};
  const rows=await queryD1(`SELECT e.slug,x.division_id,r.division_name,r.event_date,x.public_revision,
      json_extract(e.published_json,'$.programme.title') AS event_title,x.public_json,pos.key AS pair_index,
      partner.display_name AS partner,json_extract(audit.detail_json,'$.provisional') AS edition
    FROM wpu_accounts account JOIN wpu_event_entries t ON (t.lead_id=account.person_id OR t.partner_id=account.person_id)
    LEFT JOIN wpu_persons partner ON partner.id=CASE WHEN t.lead_id=account.person_id THEN t.partner_id ELSE t.lead_id END
    JOIN wpu_tournament_runs x ON x.event_id=t.event_id AND x.division_id=t.division_id
    JOIN wpu_event_registration r ON r.event_id=x.event_id AND r.division_id=x.division_id
    JOIN wpu_studio_events e ON e.id=x.event_id JOIN wpu_organisations o ON o.id=e.organisation_id
    JOIN json_each(x.state_json,'$.pairs') pos ON json_extract(pos.value,'$.id')=t.id
    LEFT JOIN wpu_tournament_run_audit audit ON audit.event_id=x.event_id AND audit.division_id=x.division_id
      AND audit.revision=x.public_revision AND audit.action='publish'
    WHERE account.id=? AND e.id NOT IN (SELECT value FROM json_each(?)) AND NOT ${pilotEventSQL("e.id")} AND account.status='active' AND (r.kind='singles' OR partner.id IS NOT NULL) AND x.public_json IS NOT NULL AND e.published_json IS NOT NULL AND o.status='verified'
    ORDER BY r.event_date DESC,audit.recorded_at DESC,e.slug,x.division_id`,[account,JSON.stringify(acceptanceEventIds())]);
  for(const row of rows){
    const index=Number(row.pair_index);
    const placement=verifiedPlacements(JSON.parse(String(row.public_json)) as PublicRun).get(index);
    if(!placement)continue;
    const edition:AwardEdition|undefined=row.edition?JSON.parse(String(row.edition)):undefined;
    const award=edition?.awards[index];
    records.push({eventSlug:String(row.slug),divisionId:String(row.division_id),event:String(row.event_title),division:String(row.division_name),
      date:String(row.event_date),...(typeof row.partner==="string"?{partner:row.partner}:{}),revision:Number(row.public_revision),placement,
      ...(award&&edition?.policy===PROVISIONAL_POLICY?{award:{...award,policy:edition.policy,tier:edition.tier,discipline:edition.discipline,season:edition.season,counted:false}}:{})});
  }
  const imported=await claimedSportingResults(account).catch(()=>[]);
  if(imported.length){
    const seen=new Set(records.map(r=>r.eventSlug+"/"+r.divisionId));
    for(const item of imported){
      const key=item.eventSlug+"/"+item.divisionId;
      if(seen.has(key))continue;
      seen.add(key);records.push(item);
    }
    records.sort((a,b)=>b.date.localeCompare(a.date)||a.eventSlug.localeCompare(b.eventSlug)||a.divisionId.localeCompare(b.divisionId));
  }
  const seasons=markBestTen(records);
  return {records:records.slice(0,60),seasons};
}

