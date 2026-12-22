"use client";
import {teamProgrammeSummary} from "@/lib/events/acceptance-consistency";
import {useCreatorLocale} from "./creator-locale";


import {localizedDivisionName,localizedEventField,withAcceptanceDisplayCopy} from "@/lib/events/display-copy";
import { isFirstEndToEndAcceptanceEvent,isManagedPilotEvent, pilotOrganiserPrefix } from "@/lib/events/tournament-test-event";
import { managedPilotPublishIssues } from "@/lib/events/managed-pilot";
import FirstTournamentGuide from "./first-tournament-guide";
import OtherFormatGuides from "./other-format-guides";
import type { PilotGuideAction } from "@/lib/events/pilot-guide";
import TimeSelect from "./time-select";
import { WorkspaceNext, WorkspaceStatus } from "../workspace-ui/workspace";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { displayDate, emptyDraft, kinds, MAX_ACTIVITIES, parseDraft, publishIssues, draftSetupIssues, hasMixedRotationDivisions, type Activity, type ActivityKind, type PublishRecovery, type EventDraft, type EventRecord, type Organisation } from "@/lib/events/model";
import { divisionKinds, drawFormats, isSinglesKind, isStandaloneFormat, newDivision, type DivisionKind } from "@/lib/events/competition";
import { localTiers, type SanctionWorkspace } from "@/lib/events/sanction";
import PublicProgramme from "./programme";
import Entries, { type EntryTarget, type EntryWorkspace } from "./entries";
import EventShare from "./event-share";
import CommunityEventEditor from "./community-event-editor";
import { communityTypes, type CommunityKind } from "@/lib/events/community-event";
import type { PracticeScoreHandle } from "./rehearsal";
import LaunchReadiness from "./launch-readiness";
import EventLaunch from "./event-launch";
import RunTournament, {type ScoreFocus} from "./run-tournament";
import EventAttention from "./event-attention";
import type {AttentionItem} from "@/lib/events/attention-v6";
import type {MatchBoardActions} from "./match-actions";
import SchedulePlanner from "./schedule-planner";
import RotationCourts from "./rotation-courts";
import type {CourtBoardNavigation} from "./court-timeline";
import SchedulePublishing from "./schedule-publishing";
import LiveCourtRehearsal from "./live-court-rehearsal";
import type { CourtRehearsalProposal, CourtRehearsalSnapshot } from "@/lib/tournaments/court-board";
import { draftFixture, MAX_EXPECTED_ENTRIES, type DraftSource } from "@/lib/rehearsal/draft";
import type { Fixture } from "@/lib/rehearsal/fixture";
import type { ScheduleWorkspace } from "@/lib/scheduling/service";
import type { MatchFormats } from "@/lib/tournaments/round-robin";
import type { CourtProposal } from "@/lib/tournaments/court-proposal.ts";
import ConnectedWorkspace from "./connected-workspace";
import type { Rules as TeamRules } from "@/lib/team-events/fixture";
import {studioStatusText} from "@/lib/waypoint/studio-messages";
import {useStudioLocale} from "./studio-locale";
import {pilotGuideText,pilotEventDate} from "@/lib/waypoint/pilot-guide-messages";
import { workspaceGuide } from "@/lib/events/workspace-guide";
import WorkspacePanel from "./workspace-panel";
import { eventView, liveProgressLabel, liveViews, practiceView, readWorkspacePosition, rehearsalView, workspaceDivisionId, workspaceLinkPosition, workspaceLinkSearch, workspaceMilestones, type CourtImpact, type WorkspaceDivision, type EntryProgress, type LiveProgress, type LiveView, type Mode, type PracticeProgress, type View } from "@/lib/events/workspace.ts";
import MultiDivisionSetup from "./multi-division-setup";
import VenuePicker from "./venue-picker";
import Competition, { CompetitionStatus, DivisionDrawFormat, DivisionRules, DivisionRuleSummary, divisionFormatPatch, EventDetails } from "./competition";

type TeamFormat=import("@/lib/team-events/tournament").TeamFormat;
type TeamPoolCount=import("@/lib/team-events/tournament").TeamPoolCount;
const PrivateTeamSetup=dynamic(()=>import("./private-team-setup"));
const PrivateTeamCourts=dynamic(()=>import("./private-team-courts"));
const RotationLive=dynamic(()=>import("./rotation-live"));
const TeamRehearsal=dynamic(()=>import("./team-rehearsal-hub"),{loading:()=> <p className="es-message" role="status">Opening team rehearsal…</p>});
const RehearsalWorkspace=dynamic(()=>import("./rehearsal"),{loading:()=> <p className="es-message" role="status">Opening private rehearsal…</p>});

const tournamentTypes=[
  {kind:"singles",label:"Singles",description:"One player per entry"},
  {kind:"doubles",label:"Doubles",description:"Two players per entry"},
  {kind:"team",label:"Teams",description:"A roster plays several matches per tie"},
] as const;
const communityDescriptions:Record<CommunityKind,string>={
  clinic:"Coach-led sessions",
  social:"Open play and meetups",
  festival:"Multiple activities in one programme",
};
const kindEntries=Object.entries(kinds) as [ActivityKind,typeof kinds[ActivityKind]][];
function activity(kind: ActivityKind):Activity {
  return {id:crypto.randomUUID(),kind,title:kinds[kind].example,time:"",location:"",description:""};
}

export default function Studio({organisations,initialEvents,initialEventId,initialOrganisationId,initialLive=false,initialWorkspace,connected=false,guided=false,privateTeamCourts=false,privateTeamSetup=false,communityAvailable=false,mixedRotationAvailable=false,tournamentTestEvent,realScheduleEvent}:{organisations:Organisation[];initialEvents:EventRecord[];initialEventId?:string;initialOrganisationId?:string;initialLive?:boolean;initialWorkspace?:{step?:unknown;view?:unknown;division?:unknown};connected?:boolean;guided?:boolean;privateTeamCourts?:boolean;privateTeamSetup?:boolean;communityAvailable?:boolean;mixedRotationAvailable?:boolean;tournamentTestEvent?:string;realScheduleEvent?:string}) {
  const {t,date,issue,newName}=useCreatorLocale();
  const {locale:studioLocale}=useStudioLocale();
  const guideText=(text:string)=>pilotGuideText(studioLocale,text);
  const initialEvent=initialEvents.find(e=>initialEventId===e.id&&!e.archived);
  const initialPosition=initialEvent?workspaceLinkPosition(initialWorkspace??{step:initialLive?"live":"prepare"},initialEvent.publishedRevision!==null,initialEvent.draft.divisions):undefined;
  const [events,setEvents]=useState(initialEvents);
  const [eventFilter,setEventFilter]=useState<"all"|"draft"|"public"|"past"|"archived">("all");
  const [eventSearch,setEventSearch]=useState("");
  const [communityKind,setCommunityKind]=useState<CommunityKind>();
  const [organisation,setOrganisation]=useState(initialEvent?.organisation.id??initialOrganisationId??organisations[0].id);
  const [current,setCurrent]=useState<EventRecord|null>(initialEvent??null);
  const [draft,setDraft]=useState<EventDraft>(()=>initialEvent?.draft??emptyDraft());
  const [view,setView]=useState<"list"|"edit"|"preview">(initialEvent?"edit":"list");
  const [multiDivision,setMultiDivision]=useState(false);
  const [starterKind,setStarterKind]=useState<DivisionKind>("doubles");
  const [starterFormat,setStarterFormat]=useState<"round-robin"|"pools"|"single-elimination"|"double-elimination">("round-robin");
  const [section,setSection]=useState<"basics"|"overview"|"programme"|"competition"|"registration"|"schedule"|"run">("overview");
  const [scheduleDirty,setScheduleDirty]=useState(false);
  const [scheduleStep,setScheduleStep]=useState<"venue"|"build"|"publish">("build");
  const [rehearsal,setRehearsal]=useState(false);
  const [teamNames,setTeamNames]=useState<string[]>();
  const [teamFormat,setTeamFormat]=useState<TeamFormat>();
  const [teamPoolCount,setTeamPoolCount]=useState<TeamPoolCount>();
  const [teamScoring,setTeamScoring]=useState<import("@/lib/tournaments/league").LeagueScoring>();
  const [teamThirdPlace,setTeamThirdPlace]=useState(false);
  const [teamRules,setTeamRules]=useState<TeamRules>();
  const [teamRehearsal,setTeamRehearsal]=useState<"never"|"open"|"closed">("never");
  const [courtImpact,setCourtImpact]=useState<CourtImpact>();
  const [courtFocus,setCourtFocus]=useState(false);
  const [showCourtImpact,setShowCourtImpact]=useState(false);
  const [mode,setMode]=useState<Mode>(initialPosition?.mode??"prepare");
  const [workspaceView,setWorkspaceView]=useState<View>(initialPosition?.view??"home");
  const [division,setDivision]=useState(initialPosition?.division??"");
  const [guideDivision,setGuideDivision]=useState("");
  const [liveDrawStages,setLiveDrawStages]=useState<Record<string,"pools"|"knockout">>({});
  const [liveDivision,setLiveDivision]=useState(initialPosition?.division??"");
  const [allLiveCourts,setAllLiveCourts]=useState(false);
  const [allPracticeCourts,setAllPracticeCourts]=useState(false);
  const [schedulePreview,setSchedulePreview]=useState<{plan:string;version:number;initial?:{fixture:Fixture;source:DraftSource;useDivisionTiming:boolean}}>();
  const [editingDrawFormat,setEditingDrawFormat]=useState<string>();
  const [teamRefresh,setTeamRefresh]=useState(0);
  const [courtTeamMatch,setCourtTeamMatch]=useState<{division:string;fixture:string;line:string;actions?:MatchBoardActions}>();
  const [liveDivisions,setLiveDivisions]=useState<WorkspaceDivision[]>();
  const [practiceStarted,setPracticeStarted]=useState(initialPosition?.mode==="rehearse"||initialPosition?.mode==="prepare"&&initialPosition.view==="draw");
  const [practiceDay,setPracticeDay]=useState<number|null>(null);
  const [boardDay,setBoardDay]=useState("");
  const [boardCourt,setBoardCourt]=useState("");
  const [boardPresentation,setBoardPresentation]=useState<"cards"|"timeline">("cards");
  const courtNavigation:CourtBoardNavigation={day:boardDay,onDay:setBoardDay,court:boardCourt,onCourt:setBoardCourt,presentation:boardPresentation,onPresentation:setBoardPresentation};
  const [planningRefresh,setPlanningRefresh]=useState(0);
  const [newton,setNewton]=useState(false);
  const [courtProposal,setCourtProposal]=useState<CourtProposal>();
  const [liveCourtCopy,setLiveCourtCopy]=useState<{number:number;snapshot:CourtRehearsalSnapshot}>();
  const [liveCourtProposal,setLiveCourtProposal]=useState<CourtRehearsalProposal>();
  const [settings,setSettings]=useState(false);
  const [liveProgress,setLiveProgress]=useState<LiveProgress>();
  const [launchRefresh,setLaunchRefresh]=useState(0);
  const [scoringStatus,setScoringStatus]=useState<{event:string;ready:boolean|null;refresh:string}>();
  const [dayShare,setDayShare]=useState(false);
  const [readinessRequest,setReadinessRequest]=useState(0);
  const [scoreFocus,setScoreFocus]=useState<ScoreFocus>();
  const attentionNonce=useRef(0);
  const [readinessDivision,setReadinessDivision]=useState<string>();
  const [practiceProgress,setPracticeProgress]=useState<PracticeProgress>();
  const [entryProgress,setEntryProgress]=useState<EntryProgress>();
  const [entryWorkspace,setEntryWorkspace]=useState<EntryWorkspace>();
  const [entryTarget,setEntryTarget]=useState<EntryTarget>();
  const [entryRefresh,setEntryRefresh]=useState(0);
  const rehearsalScore=useRef<PracticeScoreHandle>(null);
  const overviewHeading=useRef<HTMLHeadingElement>(null);
  const [audience,setAudience]=useState<"player"|"spectator">("player");
  const [openActivity,setOpenActivity]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [savingDraft,setSavingDraft]=useState(false);
  const [draftSaveError,setDraftSaveError]=useState("");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [confirmation,setConfirmation]=useState<"publish"|"unpublish"|null>(null);
  const [review,setReview]=useState(false);
  const [publishRecovery,setPublishRecovery]=useState<PublishRecovery>();
  const [confirmDelete,setConfirmDelete]=useState(false);
  const reviewHeading=useRef<HTMLHeadingElement>(null);
  const toolbar=useRef<HTMLDivElement>(null);
  const confirmPrompt=useRef<HTMLParagraphElement>(null);
  const mutation=useRef(false);
  const [sanctions,setSanctions]=useState<{key:string;workspace?:SanctionWorkspace;error?:string}>();
  const [sanctionReload,setSanctionReload]=useState(0);
  const organiser=organisations.find(o=>o.id===organisation) ?? organisations[0];
  const cleanDraft=useMemo(()=>parseDraft(draft),[draft]);
  const dirty=!!current&&JSON.stringify(current.draft)!==JSON.stringify(cleanDraft??draft);
  const pilotWorkspace=organiser.id.startsWith(pilotOrganiserPrefix);
  const managedPilot=!!current&&isManagedPilotEvent(current.id);
  const realSchedule=!!current&&current.id===realScheduleEvent&&current.id!==tournamentTestEvent;
  const scheduleWorkspace=managedPilot||realSchedule;
  const mixedRotation=mixedRotationAvailable&&hasMixedRotationDivisions(draft);
  const pilotIssues=managedPilot?managedPilotPublishIssues(draft.divisions,mixedRotation):[];
  const issues=[...publishIssues(draft,mixedRotation),...pilotIssues];
  const privateRotationReady=draft.divisions.some(d=>d.kind==="rotational-doubles")&&!draftSetupIssues(draft).length;
  const sanctionId=view!=="list" && draft.divisions.length ? current?.id : undefined;
  const sanctionKey=sanctionId ? [sanctionId,current?.revision,current?.publishedRevision,sanctionReload].join(":") : "";
  useEffect(()=>{
    if (!sanctionId) return;
    const abort=new AbortController();
    fetch("/api/event-studio/sanctions?event="+encodeURIComponent(sanctionId),{signal:abort.signal})
      .then(async r=>{
        if (!r.ok) throw new Error();
        const workspace=await r.json() as SanctionWorkspace;
        if (!abort.signal.aborted) setSanctions({key:sanctionKey,workspace});
      })
      .catch(()=>{if (!abort.signal.aborted) setSanctions({key:sanctionKey,error:"Couldn’t load tier review status."});});
    return ()=>abort.abort();
  },[sanctionId,sanctionKey]);
  const sanction= sanctions?.key===sanctionKey?sanctions:undefined;
  const liveCount=Object.keys(sanction?.workspace?.live??{}).length;
  const previewTiers=issues.length?{}:!dirty && sanction?.workspace ? sanction.workspace.preview : localTiers(draft);
  const hasLocal=Object.keys(localTiers(draft)).length>0;
  const status=!current ? "Event page · Unsaved" : current.publishedRevision===null ? dirty ? "Event page · Unsaved edits" : "Event page · Private" :
    current.publishedRevision!==current.revision || dirty ? "Event page · Published · draft changes" : "Event page · Published";
  const isPublic=current?.publishedRevision!=null;
  const isCurrent=!!current && isPublic && !dirty && current.publishedRevision===current.revision;
  useEffect(()=>{
    if(review) reviewHeading.current?.focus({preventScroll:!connected});
  },[review,connected]);
  useEffect(()=>{if(confirmation) confirmPrompt.current?.focus();},[confirmation]);
  const saveInBackground=useEffectEvent(()=>void save("save",true));
  useEffect(()=>{
    if(!current||!dirty||!cleanDraft||busy||savingDraft||draftSaveError||view==="list")return;
    const timer=window.setTimeout(saveInBackground,850);
    return ()=>window.clearTimeout(timer);
  },[current,dirty,cleanDraft,busy,savingDraft,draftSaveError,view]);
  useEffect(()=>{
    if(view==="list"||(!dirty&&!scheduleDirty&&!savingDraft&&!!current))return;
    function warn(event:BeforeUnloadEvent){event.preventDefault();event.returnValue="";}
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[view,current,dirty,scheduleDirty,savingDraft]);
  const positionId=current&&"wpu:event-workspace:"+current.organisation.id+":"+current.id;
  const liveUsesIndependentDivision=current?.id!==tournamentTestEvent&&(!managedPilot||mixedRotation&&!draft.divisions.some(d=>d.kind==="team"));
  const navigationDivision=mode==="live"&&liveUsesIndependentDivision?liveDivision||division:division;
  useEffect(()=>{
    if(!connected||!positionId||view==="list")return;
    try{localStorage.setItem(positionId,JSON.stringify({mode,view:workspaceView,division:navigationDivision}));}catch{/* optional browser preference */}
  },[connected,positionId,view,mode,workspaceView,navigationDivision]);
  useEffect(()=>{
    if(!connected||current?.draft.community)return;
    const position=current&&view!=="list"?workspaceLinkPosition({step:mode,view:workspaceView,division:navigationDivision},current.publishedRevision!==null,current.draft.divisions):undefined;
    const search=workspaceLinkSearch(window.location.search,position&&current?current.id:null,position);
    if(search!==window.location.search){
      // Retain the Next.js history state. This is a bookmark, not a page reload or mutation.
      window.history.replaceState(window.history.state,"",window.location.pathname+search+window.location.hash);
    }
  },[connected,current,view,mode,workspaceView,navigationDivision]);
  const initialZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  function resetWorkspace(){
    setEntryWorkspace(undefined);setEntryTarget(undefined);setGuideDivision("");setDayShare(false);setCourtTeamMatch(undefined);setReadinessRequest(0);setScoreFocus(undefined);
    setTeamRules(undefined);setTeamNames(undefined);setTeamFormat(undefined);setTeamPoolCount(undefined);setTeamScoring(undefined);setTeamThirdPlace(false);setTeamRehearsal("never");setMode("prepare");setWorkspaceView("home");setDivision("");setLiveDivision("");setLiveDivisions(undefined);setPracticeStarted(false);
    setScheduleStep("build");setAllLiveCourts(false);setAllPracticeCourts(false);setSchedulePreview(undefined);setEditingDrawFormat(undefined);
    setCourtImpact(undefined);setShowCourtImpact(false);setCourtFocus(false);setPracticeDay(null);setBoardDay("");setBoardCourt("");setBoardPresentation("cards");setPlanningRefresh(0);setCourtProposal(undefined);setLiveCourtCopy(undefined);setLiveCourtProposal(undefined);setNewton(false);setSettings(false);setLiveDrawStages({});setLiveProgress(undefined);setPracticeProgress(undefined);setEntryProgress(undefined);
  }
  function chooseMode(value:Mode){
    if(value==="rehearse"&&scheduleDirty&&!liveCourtCopy){setError("Save your court plan before starting rehearsal. Your changes are still here.");return;}
    if(value==="rehearse"&&!liveCourtCopy)setPracticeStarted(true);
    if(value!==mode){
      setCourtImpact(undefined);setShowCourtImpact(false);setScoreFocus(undefined);
      // Preserve a selected division when the equivalent workspace has that division.
      const sharedTeamSelection=!!current&&(current.id===tournamentTestEvent||managedPilot)&&draft.divisions.some(d=>d.kind==="team");
      if(!sharedTeamSelection){
        if(value==="live"&&(liveDivisions?.some(d=>d.id===division)||mixedRotation&&draft.divisions.some(d=>d.id===division)))setLiveDivision(division);
        if(mode==="live"&&draft.divisions.some(d=>d.id===liveDivision))setDivision(liveDivision);
      }
    }
    setMode(value);setCourtTeamMatch(undefined);setSettings(false);setEditingDrawFormat(undefined);setError("");
  }
  function chooseView(value:View){
    setWorkspaceView(value);setCourtTeamMatch(undefined);setCourtFocus(false);setScoreFocus(undefined);setSettings(false);setEditingDrawFormat(undefined);setError("");
    if(mode==="prepare"&&(value==="groups"||value==="draw"))setPracticeStarted(true);
  }
  function openCourtBoard(){
    if(scheduleDirty&&scheduleStep==="venue"){
      setError("Save your venue changes before returning to the court board.");
      return;
    }
    if(!isPublic&&mode==="live")chooseMode("prepare");
    setScheduleStep("build");
    chooseView("courts");
  }
  function openVenueSetup(){
    setScheduleStep("venue");
    chooseView("courts");
  }
  function startTournament(kind:DivisionKind,multi=false) {
    resetWorkspace();setScheduleDirty(false);setCurrent(null);setDraft({...emptyDraft(),timezone:initialZone()});
    setMultiDivision(multi);setStarterKind(kind);setStarterFormat("round-robin");setSection("basics");
    setView("edit");setMessage("");setError("");setDraftSaveError("");setOpenActivity(null);setConfirmation(null);setReview(false);
  }
  function open(event:EventRecord) {
    resetWorkspace();setScheduleDirty(false);setCurrent(event);setDraft(event.draft);setOrganisation(event.organisation.id);
    setSection("overview");
    if(connected&&!isManagedPilotEvent(event.id)){
      try{
        const last=readWorkspacePosition(localStorage.getItem("wpu:event-workspace:"+event.organisation.id+":"+event.id),event.publishedRevision!==null);
        if(last){
          setMode(last.mode);setWorkspaceView(last.view);
          if(last.mode==="live"&&event.id!==tournamentTestEvent)setLiveDivision(last.division);
          else setDivision(last.division);
          setPracticeStarted(last.mode==="rehearse"||last.mode==="prepare"&&(last.view==="groups"||last.view==="draw"));
        }
      }catch{/* optional browser preference */}
    }
    setView("edit");setMessage("");setError("");setDraftSaveError("");setConfirmation(null);setOpenActivity(null);setReview(false);
  }
  function change<K extends keyof EventDraft>(key:K,value:EventDraft[K]) {
    setDraft(d=>({...d,[key]:value}));setMessage("");setConfirmation(null);
  }
  function adjust(id:string,values:Partial<Activity>) {
    setDraft(d=>({...d,activities:d.activities.map(a=>a.id===id ? {...a,...values} : a)}));setMessage("");setConfirmation(null);
  }
  function add(kind:ActivityKind) {
    if (draft.activities.length>=MAX_ACTIVITIES) return;
    const a=activity(kind);change("activities",[...draft.activities,a]);setOpenActivity(a.id);
  }
  function saveDivisionScoring(id:string,matchFormats:MatchFormats){
    if(mutation.current||!current)return;
    const next={...draft,divisions:draft.divisions.map(d=>d.id===id?{...d,matchFormats}:d)};
    setDraft(next);
    void save("save",false,next,undefined,id);
  }
  async function save(action:"create"|"save"|"publish"|"unpublish",background=false,starting?:EventDraft,keepRegistered?:string,scoringDivision?:string) {
    if (mutation.current) return;
    const isDraft=action==="save"||action==="create";
    const parsed=starting?parseDraft(starting):cleanDraft;
    if(isDraft&&!parsed){setDraftSaveError("Check the draft fields before saving.");return;}
    mutation.current=true;
    if(background)setSavingDraft(true);else{setBusy(true);setMessage("");setError("");setConfirmation(null);}
    if(isDraft)setDraftSaveError("");
    try {
      const request=action==="create" ? {action,organisation,draft:parsed} : {action,id:current?.id,revision:current?.revision,...(action==="save"?{draft:parsed}:{}),...(keepRegistered?{keepRegistered}:{}),...(scoringDivision?{scoringDivision}:{})};
      const response=await fetch("/api/event-studio",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request)});
      const json=await response.json();
      if (!response.ok){
        if(action==="publish"){
          setPublishRecovery(json.recovery);
          if(json.recovery){
            requestAnimationFrame(()=>document.getElementById("es-keep-registered")?.focus());
            return;
          }
        }
        throw new Error(json.error || "The change was not saved.");
      }
      const event=json.event as EventRecord;
      setEvents(xs=>[event,...xs.filter(x=>x.id!==event.id)]);
      // Unpublishing uses the saved event but must not discard unsaved editor changes.
      setCurrent(event);
      if(keepRegistered){setDraft(event.draft);setPublishRecovery(undefined);}
      if(action==="create"){
        setDraft(event.draft);
        if(starting){
          setSection(multiDivision?"schedule":"overview");
          if(multiDivision){setDivision(event.draft.divisions[0]?.id??"");setScheduleStep("venue");setWorkspaceView("courts");setSettings(false);}
        }
      }
      if(scoringDivision&&json.scoring?.status==="pending")
        setMessage("Setup rules saved. Upcoming matches still use their current rules. "+json.scoring.error+" Use Save match rules again or apply the saved rules from the scorer.");
      else if(scoringDivision)setMessage(json.scoring?.status==="applied"?
        (typeof json.scoring.upcoming==="number"?("Rules applied to "+json.scoring.upcoming+(json.scoring.upcoming===1?" upcoming match.":" upcoming matches.")):"The scoring desk is using these rules.")+
          " Started and scored matches keep their rules.":"Saved to draft. The rules will apply when this division’s draw is created.");
      if(background||scoringDivision)return;
      if(connected&&action==="publish"){
        setReview(false);setView("edit");setMode("prepare");setSettings(false);
        setWorkspaceView(workspaceView==="entries"?"entries":"home");
        if(workspaceView!=="entries")requestAnimationFrame(()=>{overviewHeading.current?.focus({preventScroll:true});overviewHeading.current?.scrollIntoView({block:"nearest"});});
      }
      setMessage(action==="publish"?"Published. The public page is ready to share.":action==="unpublish"?"Public page taken offline. The draft is still here.":"Draft saved.");
    } catch(err) {
      const note=err instanceof Error&&!(err instanceof TypeError)&&!(err instanceof SyntaxError)?err.message:
        isDraft?"Couldn’t confirm the draft save. Your edits are still here. Check the connection before retrying.":
        "Couldn’t confirm the public page change. Open the public page or reload Event Studio to check its status before retrying.";
      if(isDraft)setDraftSaveError(note);else setError(note);
    }
    finally { mutation.current=false;if(background)setSavingDraft(false);else setBusy(false); }
  }
  async function archiveEvent(event:EventRecord,restore=false){
    if(mutation.current)return;
    mutation.current=true;setBusy(true);setMessage("");setError("");
    try{
      const response=await fetch("/api/event-studio",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:restore?"restore":"archive",id:event.id,revision:event.revision})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Couldn’t update the event.");
      setEvents(data.events);setConfirmDelete(false);setCurrent(null);setView("list");
      setEventFilter(restore?"draft":"archived");setEventSearch("");
      setMessage(restore?"Event restored as a private draft. Registration stays paused.":"Event deleted from active events and taken offline. You can restore it from Deleted.");
    }catch(err){setError(err instanceof Error?err.message:"Couldn’t update the event.");}
    finally{mutation.current=false;setBusy(false);}
  }
  function preview() {
    setAudience("player");setView("preview");setConfirmation(null);setReview(false);
    if(!connected)window.scrollTo({top:0});
  }
  function openReview() {
    setPublishRecovery(undefined);setError("");setReview(true);setConfirmation(null);
    toolbar.current?.parentElement?.scrollIntoView({block:"start"});
    if(review) reviewHeading.current?.focus({preventScroll:true});
  }
  function closeReview() {
    if(workspaceView==="entries")requestAnimationFrame(()=>document.getElementById("es-registration-title")?.focus());
    setPublishRecovery(undefined);setReview(false);setConfirmation(null);
    toolbar.current?.querySelector<HTMLButtonElement>(".es-review-trigger")?.focus({preventScroll:true});
  }
  function openRehearsal(plan?:string,initial?:{fixture:Fixture;source:DraftSource;useDivisionTiming:boolean}){
    if(connected&&view==="edit"){
      if(scheduleDirty){setError("Save your court plan before starting rehearsal. Your changes are still here.");return;}
      if(plan&&(practiceProgress||liveCourtCopy)&&!window.confirm("Start a new preview? It replaces the current private rehearsal."))return;
      if(plan){
        setSchedulePreview(previous=>({plan,initial,version:(previous?.version??0)+1}));
        setPracticeDay(null);setPracticeProgress(undefined);
        setLiveCourtCopy(undefined);setLiveCourtProposal(undefined);
        setTeamRehearsal(value=>value==="open"?"closed":value);
        setPracticeStarted(true);setAllPracticeCourts(true);
      }
      chooseMode("rehearse");chooseView("courts");return;
    }
    if(scheduleDirty&&!window.confirm(t("The schedule still has unsaved changes. Open rehearsal with the last saved version?")))return;
    setScheduleDirty(false);setSchedulePreview(plan?{plan,initial,version:0}:undefined);setRehearsal(true);
  }
  function previewSchedule(planId:string,workspace:ScheduleWorkspace,timing:NonNullable<DraftSource["plan"]["timing"]>,useDivisionTiming:boolean){
    const plan=workspace.book.plans.find(p=>p.id===planId);
    if(!current||!plan)return "Save the event and try again.";
    if(dirty||savingDraft||busy)return "Your event changes must finish saving first. Try again when the draft is saved.";
    if(current.revision<workspace.eventRevision)return "This event was updated in another tab. Reload Event Studio to preview the latest draft.";
    const source={event:current,plan,revision:workspace.revision,book:workspace.book};
    const counts=Object.fromEntries(current.draft.divisions.map(d=>[d.id,Math.min(d.capacity??8,MAX_EXPECTED_ENTRIES)]));
    try{openRehearsal(planId,{source,useDivisionTiming,fixture:draftFixture(source,timing,counts,undefined,false,useDivisionTiming)});}
    catch(err){return err instanceof Error?err.message:"Couldn’t prepare the preview. Try adjusting the preview inputs.";}
  }
  function leave(closePreview:boolean) {
    if (closePreview&&view==="preview") {setView("edit");setReview(false);setConfirmation(null);return;}
    if(savingDraft)return;
    if ((!current || dirty || scheduleDirty) && !window.confirm(t("Leave with changes still unsaved?"))) return;
    setView("list");setMessage("");setError("");setConfirmation(null);setReview(false);
  }

  function back(){leave(true);}

  if(view==="edit"&&current?.draft.community)
    return communityAvailable?<CommunityEventEditor key={current.id} kind={current.draft.community.kind} event={current} organisation={current.organisation.id}/>:
      <section className="es-gate"><h1>{t("Community events are temporarily unavailable")}</h1><a href="/event-studio?workspace=mine">{t("Your events")}</a></section>;
  if(view==="list"&&communityAvailable&&communityKind)
    return <CommunityEventEditor kind={communityKind} organisation={organisation}/>;

  if(rehearsal) return <RehearsalWorkspace initialPlan={schedulePreview?.plan} initialPreview={schedulePreview?.initial} draft={view==="edit"?draft:undefined} event={view==="edit"&&!dirty?current??undefined:undefined}
    onSaveEvent={()=>void save(current?"save":"create")} savingEvent={busy||savingDraft} eventError={draftSaveError||error}
    onOpenSchedule={()=>{setRehearsal(false);setSection("schedule");}} onClose={()=>setRehearsal(false)}/>;

  if(view==="list"){
    const hosted=events.filter(e=>e.organisation.id===organisation);
    const localDate=new Intl.DateTimeFormat("sv-SE").format(new Date());
    const visible=hosted.filter(e=>(e.archived?eventFilter==="archived":eventFilter==="all"||
      eventFilter==="draft"&&e.publishedRevision!==e.revision||
      eventFilter==="public"&&e.publishedRevision!==null||
      eventFilter==="past"&&e.publishedRevision!==null&&!!e.draft.date&&e.draft.date<localDate)&&
      (e.draft.title||"Untitled event").toLowerCase().includes(eventSearch.trim().toLowerCase()));
    return <div className={"es-start es-workspace-home"+(connected?" es-connected-lobby":"")+(guided?" es-new-entrance":"")}>
      <header className="es-start-top es-home-heading"><div><p className="es-kicker"><strong>{organiser.name}</strong></p>
        <h1>{t("Your events")}</h1>
        {message&&<p role="status">{issue(message)}</p>}{error&&<p role="alert">{issue(error)}</p>}
        </div>
        <div className="es-home-shortcuts">
        {organisations.length>1&&<div className="es-org-switch"><label htmlFor="es-organisation">{t("Hosting organisation")}</label>
          <select id="es-organisation" value={organisation} onChange={e=>setOrganisation(e.target.value)}>
            {organisations.map(o=><option value={o.id} key={o.id}>{o.name}</option>)}
          </select></div>}
        <a className="es-secondary" href="#es-saved-events">{t("Saved events ↓")}</a>
        </div>
      </header>
      <section className="es-home-create es-home-tournaments" aria-labelledby="es-start-tournament">
        <h2 id="es-start-tournament">{hosted.some(e=>!e.archived&&!e.draft.community)?t("Create a tournament"):t("Create your first tournament")}</h2>
        <button type="button" className="es-multi-start" onClick={()=>startTournament("singles",true)}>
          <span className="es-multi-start-copy"><strong>{t("Multi-division tournament")}</strong><span>{t("Combine singles, doubles and teams in one event.")}</span></span>
          <span className="es-multi-start-art" aria-hidden="true"><i/><i/><i/></span>
        </button>
        <div className="es-templates">{tournamentTypes.map(({kind,label,description})=>
          <button type="button" className="es-template" key={kind} style={{"--es-event-art":`url(/images/event-studio/${kind}.webp)`} as CSSProperties} onClick={()=>startTournament(kind)}>
            <strong>{t(label)}</strong><span>{t(description)}</span>
          </button>)}</div>
      </section>
      {communityAvailable&&<section className="es-home-create es-home-community" aria-labelledby="es-start-community">
        <h2 id="es-start-community">{t("Community events")}</h2>
        <div className="es-templates">{(Object.keys(communityTypes) as CommunityKind[]).map(kind=>
          <button type="button" className="es-template" key={kind} style={{"--es-event-art":`url(/images/event-studio/${kind}.webp)`} as CSSProperties} onClick={()=>setCommunityKind(kind)}>
            <strong>{t(communityTypes[kind])}</strong><span>{t(communityDescriptions[kind])}</span>
          </button>)}</div>
      </section>}
      <section className="es-saved" aria-labelledby="es-saved-events">
        <h2 id="es-saved-events" tabIndex={-1}>{t("Saved events")}</h2>
        <div className="es-home-filters"><nav className="es-studio-sections" aria-label={t("Filter events")}>
          {([["all","All events"],["draft","Drafts"],["public","Published"],["past","Past"],["archived","Deleted"]] as const).map(([key,label])=><button key={key} type="button" className="es-section-tab" aria-pressed={eventFilter===key} onClick={()=>setEventFilter(key)}>{t(label)}</button>)}
        </nav><label>{t("Find an event")}<input type="search" value={eventSearch} onChange={e=>setEventSearch(e.target.value)} placeholder={t("Event name")}/></label></div>
        {!visible.length&&<p className="es-blank">{hosted.length?t("No events match this view."):t("Your drafts and published events will appear here.")}</p>}
        {visible.map(e=>e.archived?<article className="es-existing" key={e.id}>
          <span><strong>{localizedEventField(withAcceptanceDisplayCopy(e.draft,isFirstEndToEndAcceptanceEvent(e.id)),"title",studioLocale)||t("Untitled event")}</strong><small>{t("Offline · no new entries")}</small></span>
          <button className="es-secondary" type="button" disabled={busy} onClick={()=>void archiveEvent(e,true)}>{t("Restore as draft")}</button>
        </article>:<button className="es-existing" key={e.id} onClick={()=>open(e)}>
          <span><strong>{localizedEventField(withAcceptanceDisplayCopy(e.draft,isFirstEndToEndAcceptanceEvent(e.id)),"title",studioLocale)||t("Untitled event")}</strong><small>{e.draft.community?t(communityTypes[e.draft.community.kind])+" · ":""}{date(e.draft.date)}{e.draft.venue?" · "+localizedEventField(withAcceptanceDisplayCopy(e.draft,isFirstEndToEndAcceptanceEvent(e.id)),"venue",studioLocale):""}</small></span>
          <WorkspaceStatus tone={e.publishedRevision===e.revision?"ready":"neutral"}>{e.publishedRevision===null?t("Draft"):e.publishedRevision===e.revision?t("Published"):t("Published · draft changes")}</WorkspaceStatus>
        </button>)}
      </section>
      {pilotWorkspace&&<p className="es-comp-help">{t("This organisation’s tournaments are shared by link and don’t award WPU ranking points.")}</p>}
      {pilotWorkspace?<OtherFormatGuides/>:<details className="es-practice"><summary>{t("Practise without changing an event")}</summary>
        <WorkspaceNext title={t("Try a tournament")} detail={t("Use fictional players to practise groups, draws and schedules.")} action={<button className="es-secondary" onClick={()=>setRehearsal(true)}>{t("Open sample rehearsal")}</button>}/>
      </details>}
    </div>;
  }

  if(view==="edit"&&section==="basics"&&multiDivision)return <MultiDivisionSetup
    draft={draft} onChange={change} organisation={organisation} busy={busy} error={draftSaveError} managed={pilotWorkspace}
    onExit={back} onCreate={()=>void save("create",false,draft)}/>;
  if(view==="edit"&&section==="basics")return <section className={"es-comp-shell es-quick-start"+(connected?" es-connected-quick":"")}>
    <button type="button" className="es-back" disabled={busy} onClick={back}>{t("Back to your events")}</button>
    <p className="es-kicker">{t("Private draft ·")} {organiser.name}</p><h1>{t("Start a tournament")}</h1>
    <p>{pilotWorkspace?t("Start with one singles, doubles or team division. You can add more divisions after creating the private draft."):t("Add the essentials first. You can change the format, add divisions and plan the schedule after saving.")}</p>
    <form className="es-fields" onSubmit={e=>{
      e.preventDefault();if(!draft.title.trim()||!draft.venue.trim()||!draft.date)return;
      const initial=newDivision(starterKind,crypto.randomUUID(),[]);
      const first={...initial,name:newName(initial,[])};
      void save("create",false,{...draft,divisions:[{...first,format:starterKind==="rotational-doubles"?first.format:pilotWorkspace?(starterKind==="team"?"pools":starterFormat):"round-robin"}]});
    }}>
      <fieldset disabled={busy} className="es-fields">
        <label>{t("Tournament name")}<input required maxLength={100} value={draft.title} onChange={e=>change("title",e.target.value)} placeholder={t("e.g. Saturday Club Open")}/></label>
        <label>{t("Date")}<input type="date" required value={draft.date} onChange={e=>change("date",e.target.value)}/></label>
        <VenuePicker draft={draft} change={change} organisation={organisation} required/>
        {pilotWorkspace&&<div className="es-quick-formats" role="group" aria-label={t("Competition type")}>
          {(["singles","doubles","team"] as const).map(kind=><button key={kind} type="button" className="es-secondary"
            aria-pressed={kind==="team"?starterKind==="team":kind==="singles"?isSinglesKind(starterKind):starterKind!=="team"&&starterKind!=="rotational-doubles"&&!isSinglesKind(starterKind)}
            onClick={()=>setStarterKind(kind)}>{kind==="singles"?t("Singles"):kind==="doubles"?t("Doubles"):t("Teams")}</button>)}
        </div>}
        <label>{t("First division")}<select aria-label={t("First division")} value={starterKind} onChange={e=>{const k=e.target.value;if(Object.hasOwn(divisionKinds,k))setStarterKind(k as DivisionKind);}}>
          {Object.entries(divisionKinds).map(([key,value])=><option key={key} value={key}>{key==="doubles"?t("Open doubles"):key==="singles"?t("Open singles"):t(value.label)}</option>)}</select></label>
        {pilotWorkspace&&starterKind!=="team"&&starterKind!=="rotational-doubles"&&<label>{t("Draw format")}<select value={starterFormat} onChange={e=>setStarterFormat(e.target.value==="pools"?"pools":isStandaloneFormat(e.target.value)?e.target.value:"round-robin")}>
          <option value="round-robin">{t("Round robin")}</option><option value="pools">{t("Round robin + knockout")}</option><option value="single-elimination">{t("Single elimination")}</option><option value="double-elimination">{t("Double elimination")}</option>
        </select></label>}
      </fieldset>
      <p className="es-comp-help">{starterKind==="rotational-doubles"?t("Start with six rounds and three courts. Change rotation rules after saving privately."):pilotWorkspace?t("Nothing is published and entries stay closed."):t("Starts with a round robin. No registration opens and nothing is published.")}</p>
      {draftSaveError&&<p className="es-error" role="alert">{issue(draftSaveError)}</p>}
      <button type="submit" className="es-primary" disabled={busy}>{busy?t("Creating draft…"):t("Create private draft")}</button>
    </form></section>;

  const activeDivision=draft.divisions.find(d=>d.id===division)??draft.divisions[0];
  const divisionId=activeDivision?.id??"";
  const useConnected=connected&&!!current;
  const liveOperational=mode==="live";
  const eligibleDivisions=liveDivisions??[];
  const rehearsalCopyOpen=mode==="rehearse"&&!!liveCourtCopy;
  const testEvent=!!current&&current.id===tournamentTestEvent;
  const hasTeamSetup=(privateTeamSetup||testEvent||managedPilot)&&!!current&&draft.divisions.some(d=>d.kind==="team");
  const integrated=(testEvent||managedPilot)&&hasTeamSetup;
  const teamSelected=integrated&&activeDivision?.kind==="team";
  const teamOnly=hasTeamSetup&&draft.divisions.every(d=>d.kind==="team");
  const teamPractice=view==="edit"&&!settings&&mode==="rehearse"&&!rehearsalCopyOpen&&teamRehearsal==="open"&&(!integrated||teamSelected);
  const rehearsalNeedsSetup=mode==="rehearse"&&!teamSelected&&!teamPractice&&!rehearsalCopyOpen&&!practiceProgress;
  const scheduleOpen=scheduleWorkspace&&mode!=="rehearse"&&view==="edit"&&!settings&&!review&&workspaceView==="courts";
  const usesDivision=!scheduleOpen&&view==="edit"&&!settings&&(!teamPractice||integrated)&&!rehearsalCopyOpen&&(
    mode==="rehearse"?(!rehearsalNeedsSetup&&!(workspaceView==="courts"&&allPracticeCourts)):
    mode==="live"?workspaceView!=="courts"||!integrated&&!allLiveCourts:integrated&&workspaceView!=="courts");
  // The ordinary tournament service deliberately excludes rotational doubles.
  // Give a guarded mixed programme its own event-wide division selector and
  // division-scoped live desk instead of sending rotation IDs into that service.
  const mixedLive=liveOperational&&mixedRotation&&isPublic;
  const displayDraft=withAcceptanceDisplayCopy(draft,isFirstEndToEndAcceptanceEvent(current?.id));
  const toolbarDivisions=usesDivision?(liveOperational&&!integrated&&!mixedLive?eligibleDivisions:draft.divisions):[];
  const selectedLiveDivision=integrated?divisionId:workspaceDivisionId(mixedLive?draft.divisions:eligibleDivisions,liveDivision||divisionId);
  const rotationLiveSelected=mixedLive&&draft.divisions.some(d=>d.id===selectedLiveDivision&&d.kind==="rotational-doubles");
  const rotationDeskVisible=rotationLiveSelected&&view==="edit"&&!settings&&!review&&workspaceView!=="courts";
  const practiceVisible=view==="edit"&&!settings&&(!teamSelected||rehearsalCopyOpen)&&(mode==="rehearse"||
    mode==="prepare"&&!teamOnly&&!teamSelected&&(workspaceView==="groups"||workspaceView==="draw"));
  const privateCourtPlan=scheduleOpen&&scheduleStep==="build"&&!isPublic;
  const connectedSchedule=scheduleOpen?scheduleStep==="venue"||privateCourtPlan:view==="edit"&&mode==="prepare"&&workspaceView==="courts"&&!settings;
  const connectedRun=scheduleOpen?scheduleStep==="build"&&isPublic:view==="edit"&&mode==="live"&&!settings;
  const liveView:LiveView=workspaceView==="entries"?"players":workspaceView==="draw"?liveDrawStages[selectedLiveDivision]??(isStandaloneFormat(draft.divisions.find(d=>d.id===selectedLiveDivision)?.format)?"knockout":"pools"):liveViews[workspaceView];
  const connectedEntries=view==="edit"&&workspaceView==="entries"&&!settings&&mode==="prepare";
  const summary=teamPractice?[]:workspaceMilestones(mode,entryProgress,managedPilot&&mode==="prepare"?undefined:practiceProgress,liveProgress,courtImpact);
  const reportCourtImpact=(value:CourtImpact|undefined)=>setCourtImpact(value);
  const progress=teamPractice?"":mode==="live"&&liveProgress?liveProgressLabel(liveProgress):
    rehearsalCopyOpen?"Private copy of the live division":mode==="rehearse"&&practiceProgress?practiceProgress.entries+" practice entries · "+practiceProgress.groups+" pools · "+practiceProgress.issues+" court issues · "+practiceProgress.scored+" practice scores":
    mode==="rehearse"?"":
    mode==="prepare"&&!managedPilot&&practiceVisible&&practiceProgress?practiceProgress.groups+" practice pools · "+practiceProgress.issues+" court issues":
    entryProgress?entryProgress.confirmed+" of "+entryProgress.capacity+" entries confirmed · "+(entryProgress.open?"Entries open":"Entries closed"):"";
  const eventSetup=(value:"competition"|"programme")=>{setReadinessDivision(undefined);setSection(value);setSettings(true);};
  const draftFeedback=draftSaveError||(!cleanDraft?"Check your draft fields before saving.":savingDraft||dirty?"Saving to draft…":"Saved to draft");
  const drawEditorVisible=view==="edit"&&!settings&&mode==="prepare"&&workspaceView==="draw"&&!teamOnly&&!teamSelected&&!!draft.divisions.length;
  function reviewEntries(id?:string){
    closeReview();chooseMode("prepare");chooseView("entries");
    if(integrated&&id)setDivision(id);
    setEntryTarget(previous=>({id,nonce:(previous?.nonce??0)+1}));
  }
  function openLiveDivision(id:string){
    closeReview();chooseMode("live");if(integrated)setDivision(id);else setLiveDivision(id);
    chooseView(entryWorkspace?.live?.find(d=>d.id===id)?.started?"home":"entries");
  }
  function shareOverview(){
    closeReview();chooseMode("prepare");chooseView("home");
    requestAnimationFrame(()=>document.getElementById("es-event-share-heading")?.scrollIntoView({block:"nearest"}));
  }
  function reviewDivisionSetup(id:string){
    closeReview();chooseMode("prepare");setDivision(id);eventSetup("competition");setReadinessDivision(id);
  }
  function pilotGuideStep(action:PilotGuideAction,target=divisionId){
    if(action==="setup"){closeReview();chooseMode("prepare");if(target&&draft.divisions.some(d=>d.id===target&&d.kind==="team")){setDivision(target);chooseView("home");}else eventSetup("competition");return;}
    if(action==="publish"){openReview();return;}
    if(action==="entries"){reviewEntries(target||undefined);return;}
    if(action==="share"){shareOverview();return;}
    if(action==="rehearse"){
      chooseMode("rehearse");if(!scheduleDirty){setDivision(target);chooseView("home");}return;
    }
    chooseMode("live");if(integrated)setDivision(target);else setLiveDivision(target);
    if(action==="draw"&&isStandaloneFormat(draft.divisions.find(d=>d.id===target)?.format))setLiveDrawStages(previous=>({...previous,[target]:"knockout"}));
    chooseView(action==="check-in"?"entries":action==="courts"||action==="matches"?"courts":action==="draw"?"draw":action==="results"?"results":"home");
  }
  function openTeam(id:string){
    closeReview();setDivision(id);
    if(mode==="live")chooseView("draw");
    else {chooseMode("prepare");chooseView("home");}
  }
  const preparationNavigation={
    onSetup:()=>{chooseMode("prepare");eventSetup("competition");},
    onVenue:openVenueSetup,onEntries:()=>{if(teamSelected||teamOnly)chooseView("entries");else reviewEntries(integrated?divisionId:undefined);},
    onDraw:()=>chooseView("draw"),
    onTeam:integrated?openTeam:undefined,
    onCourtBoard:openCourtBoard,onRehearse:()=>openRehearsal(),onReview:openReview,
  };
  const preparationRefresh=[current?.revision,current?.publishedRevision,entryRefresh,planningRefresh,launchRefresh].join(":");
  const launch=current?<EventLaunch event={current} workspace={entryWorkspace} issues={issues} dirty={dirty} teamDesk={integrated?openTeam:undefined} preparation={preparationNavigation} refresh={preparationRefresh} busy={busy||savingDraft}
    onReview={openReview} onSetup={()=>{chooseMode("prepare");eventSetup("competition");}} onEntries={reviewEntries} onLive={openLiveDivision} onFormat={reviewDivisionSetup}/>:null;
  const liveLaunch=current?<EventLaunch event={current} workspace={entryWorkspace} issues={issues} dirty={dirty} liveOnly teamDesk={integrated?openTeam:undefined}
    onReview={()=>{chooseMode("prepare");chooseView("home");openReview();}} onSetup={()=>{chooseMode("prepare");eventSetup("competition");}} onEntries={reviewEntries} onLive={openLiveDivision} onFormat={reviewDivisionSetup}/>:null;
  const share=isPublic&&current?<EventShare key={current.slug} event={current.id} slug={current.slug} workspace={entryWorkspace}/>:null;
  const ordered=[...draft.activities].sort((a,b)=>(a.time||"99:99").localeCompare(b.time||"99:99"));
  const editor=<div className="es-studio">
    <div className="es-toolbar" ref={toolbar} hidden={useConnected&&view!=="preview"&&!draftSaveError}>{(!useConnected||view==="preview")&&<button className="es-back" disabled={busy||savingDraft} onClick={back}>{view==="preview"?t("Close preview"):t("All events")}</button>}<span className="es-pill">{t(status)}</span>
      {current&&<span className="es-draft-status" role="status" lang={studioLocale}>{studioStatusText(studioLocale,savingDraft?"Saving draft…":dirty?(draftSaveError||!cleanDraft?"Draft not saved":"Saving shortly…"):"Draft saved")}</span>}
      <div className="es-actions">
        {view==="edit" ? <button className="es-secondary" disabled={busy} onClick={preview}>{t("Preview")}</button> :
          <div className="es-switch" aria-label={t("Preview audience")}><button aria-pressed={audience==="player"} onClick={()=>setAudience("player")}>{t("Player")}</button><button aria-pressed={audience==="spectator"} onClick={()=>setAudience("spectator")}>{t("Spectator")}</button></div>}
        {(!current||draftSaveError)&&<button className="es-secondary" disabled={busy||savingDraft} onClick={()=>void save(current?"save":"create")}>{current?t("Retry draft save"):t("Create private draft")}</button>}
        <button className="es-primary es-review-trigger" disabled={busy||savingDraft} aria-expanded={review} aria-controls={review?"es-publication-review":undefined} onClick={openReview}>{isCurrent?t("Public page"):t("Review & publish")}</button>
      </div></div>
    {(busy || message) && <p className="es-message" role="status">{busy?t("Working…"):studioStatusText(studioLocale,issue(message))}</p>}{error && <p className="es-error" role="alert">{issue(error)}</p>}
    {draftSaveError&&<p className="es-error" role="alert">{issue(draftSaveError)}</p>}
    {review && <section id="es-publication-review" className="es-publish" aria-labelledby="es-review-heading"><div>
      <p className="es-kicker">{t("Review & publish")}</p>
      <h2 id="es-review-heading" ref={reviewHeading} tabIndex={-1}>{t("Public event page")}</h2>
      {!publishRecovery&&<p>{isPublic ? isCurrent?t("Published. Visitors can see this version."):t("Published. Visitors still see the previous version until you publish your draft changes.") : t("Not published. Visitors cannot see this event yet.")}</p>}
      {publishRecovery&&<section aria-labelledby="es-keep-registered">
        <h3 id="es-keep-registered" tabIndex={-1}>{t("Keep the settings players signed up for")}</h3>
        <p>{t("The public page hasn’t changed. To publish, keep these settings and replace the draft edits to them.")}</p>
        <ul>{publishRecovery.keep.map(item=><li key={item}>{item}</li>)}</ul>
        <p>{t("Your other edits, including any new divisions, will be published. No entries will be removed and registration won’t open.")}</p>
      </section>}
      {!publishRecovery&&<>
        <p>{t("Publishing shares the page. You open registration separately.")}</p>
        {managedPilot&&<section className="es-publish-preview" aria-label={t("Player page preview")}>
          <h3>{draft.title}</h3><p>{date(draft.date)} · {draft.venue}</p>
          <ul>{draft.divisions.map(d=><li key={d.id}>{d.name} · {t(drawFormats[d.format])}</li>)}</ul>
        </section>}
      </>}
      {mixedRotation&&!isPublic&&<p>{t("Publish the programme first. Rotation player lists and scores stay private until each division’s verified results are published. Reserve rotation courts after publishing the programme.")}</p>}
      {issues.length>0 && <><h3>{t("Before you can publish")}</h3><ul>{issues.map((i,index)=><li key={index}>{issue(i)}</li>)}</ul></>}
      {!!pilotIssues.length&&<button type="button" className="es-secondary" onClick={()=>{closeReview();setView("edit");chooseMode("prepare");eventSetup("competition");}}>{t("Fix division setup")}</button>}
      {managedPilot&&!isPublic&&<p>{t("Anyone with the link can view the page. It won’t appear on the WPU event calendar.")}</p>}
      {(!current || dirty) && <p>{t("The event needs a saved draft before publishing.")}</p>}
      {isPublic && <Link className="es-live-link" href={"/events/"+current.slug} target="_blank" rel="noopener">{t("Open public page")}</Link>}
    </div>
      <div className="es-publish-buttons">
        <button className="es-back" disabled={busy} onClick={closeReview}>{workspaceView==="entries"?t("Back to players"):t("Close review")}</button>
        {isPublic && <button className="es-secondary" disabled={busy} onClick={()=>setConfirmation("unpublish")}>{t("Take offline")}</button>}
        {!isCurrent && (!current || dirty) && <button className="es-secondary" disabled={busy} onClick={()=>void save(current?"save":"create")}>{t("Save event draft")}</button>}
        {publishRecovery&&<button className="es-primary" disabled={busy||savingDraft||dirty}
          onClick={()=>void save("publish",false,undefined,publishRecovery.token)}>{t("Keep these settings and publish")}</button>}
        {!publishRecovery && !isCurrent && <button className="es-primary" disabled={busy || savingDraft || !current || dirty || !!issues.length} onClick={()=>setConfirmation("publish")}>{isPublic?t("Publish changes"):t("Publish event page")}</button>}
      </div>
      {confirmation && <div className="es-confirm" role="group" aria-label={t("Confirm publication change")}>
        <p ref={confirmPrompt} tabIndex={-1}>{confirmation==="publish" ? managedPilot?t("Publish this unlisted pilot page? People with the link can open it. Registration will stay closed."):(studioLocale==="zh-Hans"?"以 "+organiser.name+" 名义公开已保存赛事页面？此操作不会开放任何新报名。":"Make this saved event page public under "+organiser.name+"? This does not open any new registrations.") : t("Take the public page offline? The draft will still be available here.")}</p>
        <button className="es-secondary" onClick={()=>{setConfirmation(null);reviewHeading.current?.focus({preventScroll:true});}}>{t("Cancel")}</button>
        <button className="es-primary" onClick={()=>void save(confirmation)}>{confirmation==="publish"?t("Publish event"):t("Take page offline")}</button>
      </div>}
    </section>}
    {view==="preview" ? <>
      {draft.divisions.length>0 && <aside className="es-comp-preview-status" aria-label={t("Preview only")}><div><strong>{audience==="player"?t("Player preview"):t("Spectator preview")}</strong><p>{t("Nothing changes on your public page until you publish.")}</p></div><CompetitionStatus isPublic={current?.publishedRevision!=null} liveCount={liveCount} hasLocal={hasLocal}/></aside>}
      <PublicProgramme event={{organiser:organiser.name,programme:draft,tiers:previewTiers}} spectator={audience==="spectator"} preview/>
    </> : (!useConnected||settings) && <>
      {!useConnected&&<nav className="es-studio-sections" aria-label={t("Event workspace")}>
        <button className="es-section-tab" disabled={busy} aria-pressed={section==="overview"} onClick={()=>setSection("overview")}>{t("Overview")}</button>
        <button className="es-section-tab" disabled={busy} aria-pressed={section==="programme"} onClick={()=>setSection("programme")}>{t("Programme")}</button>
        <button className="es-section-tab" disabled={busy} aria-pressed={section==="competition"} onClick={()=>setSection("competition")}>{t("Divisions")}</button>
        <button className="es-section-tab" disabled={busy} aria-pressed={section==="registration"} onClick={()=>setSection("registration")}>{t("Registration & payments")}</button>
        <button className="es-section-tab" disabled={busy} aria-pressed={section==="schedule"} onClick={()=>setSection("schedule")}>{t("Schedule")}{scheduleDirty?" •":""}</button>
        <button className="es-section-tab" disabled={busy||savingDraft} onClick={()=>openRehearsal()}>{t("Rehearsal")}</button>
        <button className="es-section-tab" disabled={busy} aria-pressed={section==="run"} onClick={()=>setSection("run")}>{t("Live desk")}</button>
      </nav>}
      {useConnected&&settings&&<nav className="es-studio-sections es-connected-settings" aria-label={t("Event settings")}>
        <button className="es-section-tab" aria-pressed={section==="competition"} onClick={()=>eventSetup("competition")}>{t("Event and divisions")}</button>
        <button className="es-section-tab" aria-pressed={section==="programme"} onClick={()=>eventSetup("programme")}>{t("Programme")}</button>
        <button className="es-back" onClick={()=>setSettings(false)}>{t("Close settings")}</button>
      </nav>}
      {section==="overview" ? <section className="es-comp-shell es-event-overview">
        <header className="es-reg-head"><p className="es-kicker">{organiser.name}</p><h1>{draft.title||t("Untitled event")}</h1>
          <p>{date(draft.date)}{draft.venue?" · "+draft.venue:""} · {isPublic?t("Public event"):t("Private draft")}</p></header>
        <WorkspaceNext title={privateRotationReady?t("Add players and preview rounds"):issues.length?t("Get your event ready"):isPublic?t("Manage your event"):t("Plan your court time")}
          detail={privateRotationReady?t("Add individual players, then preview their rotations privately."):issues.length?t("Start with event details and divisions. Save registration and timing privately."):isPublic?t("See registrations or go straight to the live desk on event day."):t("See how many courts and days you need before opening registration. Nothing is public yet.")}
          action={<button className="es-primary" onClick={()=>setSection(privateRotationReady?"registration":issues.length?"competition":isPublic?"registration":"schedule")}>{privateRotationReady?t("Open player list"):issues.length?t("Review event setup"):isPublic?t("Manage registration"):t("Estimate timing")}</button>}/>
        <div className="es-overview-steps">
          {([["competition","Event details and divisions",draft.divisions.length+" divisions"],["programme","Programme",draft.activities.length+" activities"],["registration","Registration and payments","Set fees and see entries"],["schedule","Schedule","Estimate timing or organise courts"],["run","Live desk","Check in and score supported divisions"]] as const).map(([key,label,detail])=>
            <button className="es-existing" key={key} type="button" onClick={()=>setSection(key)}><span><strong>{t(label)}</strong><small>{t(detail)}</small></span><span className="es-pill">{t("Open")}</span></button>)}
        </div>
      </section> : section==="competition" ? <fieldset className="es-comp-shell" disabled={busy}><Competition key={useConnected?divisionId:undefined} draft={draft} change={change} organisation={organisation} isPublic={current?.publishedRevision!=null} preview={preview}
        event={current} ready={!!current && !dirty && !issues.length} workspace={sanction?.workspace}
        updateSanction={workspace=>setSanctions({key:sanctionKey,workspace})} refreshSanction={()=>setSanctionReload(n=>n+1)}
        sanctionError={sanction?.error??""} saveScoring={current?saveDivisionScoring:undefined} scoringBusy={busy||savingDraft} openTeamFormat={integrated?openTeam:undefined} selectedDivision={readinessDivision} onSelectDivision={setReadinessDivision}/></fieldset> : section==="registration" ?
      <fieldset className="es-comp-shell" disabled={busy}><Entries key={current?.id??"new"} event={current} dirty={dirty}
        saveEvent={()=>void save(current?"save":"create")} goCompetition={()=>setSection("competition")} onCourts={()=>setSection("schedule")} reviewEvent={openReview}/></fieldset> : section==="run" ?
      <fieldset className="es-comp-shell" disabled={busy}><RunTournament key={current?.id??"new"} event={current}/></fieldset> :
      section==="schedule" ? null : <fieldset className="es-grid" disabled={busy}>
        <section className="es-work">
          <p className="es-kicker">{t("The lineup ·")} {organiser.name}</p><h1>{t("Programme")}</h1><p>{t("Give the day a shape. You can always change it.")}</p>
          {([true,false] as const).map(scheduled=>{
            const items=ordered.filter(a=>Boolean(a.time)===scheduled);
            return <div className="es-activities" key={String(scheduled)}>
              <h2>{scheduled?t("Scheduled"):t("Unscheduled")}</h2>
              {!items.length && <p className="es-blank">{scheduled?t("Add a time to see an activity on the published programme."):t("Nothing unscheduled.")}</p>}
              {items.map(a=><div className={"es-activity es-kind-"+a.kind} key={a.id}>
                <button className="es-activity-head" aria-expanded={openActivity===a.id} onClick={()=>setOpenActivity(openActivity===a.id?null:a.id)}><time>{a.time || "—"}</time>
                  <span><strong>{a.title || kinds[a.kind].label}</strong><small>{kinds[a.kind].label}{a.location?" · "+a.location:""}</small></span><span>{openActivity===a.id ? t("Close") : t("Edit")}</span></button>
                {openActivity===a.id && <div className="es-fields es-activity-edit">
                  <label>{t("Activity name")}<input maxLength={100} value={a.title} onChange={e=>adjust(a.id,{title:e.target.value})}/></label>
                  <div className="es-pair"><label><span className="es-field-caption">{t("Start time")}</span><TimeSelect value={a.time} onChange={time=>adjust(a.id,{time})} placeholder={t("Not scheduled")}/></label>
                    <label><span className="es-field-caption">{t("Location")} <small>{t("Optional")}</small></span><input maxLength={120} value={a.location} onChange={e=>adjust(a.id,{location:e.target.value})}/></label></div>
                  <label><span className="es-field-caption">{t("Public details")} <small>{t("Optional")}</small></span><textarea maxLength={350} rows={2} value={a.description} onChange={e=>adjust(a.id,{description:e.target.value})}/></label>
                  <div className="es-item-actions"><button className="es-back" onClick={()=>change("activities",draft.activities.filter(x=>x.id!==a.id))}>{t("Remove activity")}</button><button className="es-secondary" onClick={()=>setOpenActivity(null)}>{t("Done")}</button></div>
                </div>}
              </div>)}
            </div>;
          })}
          <div className="es-add"><h2>{t("Add activity")}</h2><div>{kindEntries.map(([kind,meta])=><button className="es-secondary" key={kind} disabled={draft.activities.length>=MAX_ACTIVITIES} onClick={()=>add(kind)}>+ {kind==="tournament"?t("Competition session"):meta.label}</button>)}</div>{draft.activities.length===MAX_ACTIVITIES && <p>This release supports up to {MAX_ACTIVITIES} activities in one event.</p>}</div>
        </section>
        <EventDetails draft={draft} change={change} organisation={organisation}/>
      </fieldset>}
    </>}
    <fieldset className="es-comp-shell" hidden={useConnected?!connectedSchedule:view!=="edit"||section!=="schedule"} disabled={busy}>
      {!scheduleOpen&&multiDivision&&current&&!isPublic&&(useConnected?connectedSchedule:section==="schedule")&&
        <aside className="es-connected-help">
          <p><strong>{t("Next, review your event page")}</strong> {t("after saving the days and courts. You can rehearse the shared schedule below.")}</p>
          <button type="button" className="es-secondary" disabled={scheduleDirty} onClick={()=>{
            if(useConnected)chooseView("home");
            openReview();
          }}>{t("Review event page")}</button>
        </aside>}
      <SchedulePlanner courtNavigation={useConnected?courtNavigation:undefined} privateCourtPlan={privateCourtPlan} simpleVenue={scheduleWorkspace} guidedVenue={managedPilot} key={(current?.id??"new")+"-"+planningRefresh} active={useConnected?connectedSchedule:view==="edit"&&section==="schedule"} eventId={current?.id} published={isPublic} draft={draft} onDirty={setScheduleDirty}
        saveEvent={()=>void save(current?"save":"create")} goCompetition={()=>useConnected?eventSetup("competition"):setSection("competition")} onRehearse={openRehearsal} onPreview={previewSchedule}/>
      {current&&!isPublic&&!dirty&&!scheduleDirty&&(useConnected?connectedSchedule&&(!scheduleWorkspace||privateCourtPlan):section==="schedule")&&
        current.draft.divisions.filter(d=>d.kind==="rotational-doubles").map(d=><details key={current.id+d.id+current.revision+planningRefresh} className="es-multi-panel">
          <summary>{d.name} {t("· private court plan")}</summary>
          <p>{t("Review proposed rotation times on this shared planning board. Live bookings and published schedules remain separate.")}</p>
          <button type="button" className="es-secondary" onClick={()=>useConnected?reviewEntries(d.id):setSection("registration")}>{t("Prepare players and rounds")}</button>
          <RotationCourts event={current.id} division={d.id} revision={current.revision} onCourts={scheduleWorkspace?openVenueSetup:undefined}/>
        </details>)}
    </fieldset>
  </div>;
  if(!useConnected)return editor;
  const dayOverview=guided&&connectedRun&&!rotationDeskVisible&&view==="edit"&&!review&&workspaceView==="home";
  const launchRefreshKey=[current.revision,planningRefresh,entryRefresh,launchRefresh,scheduleDirty,liveProgress?.scheduled,liveProgress?.scored].join(":");
  const scoreReady=scoringStatus?.event===current.id&&scoringStatus.refresh===launchRefreshKey?scoringStatus.ready:undefined;
  const needsCourts=!!liveProgress&&(liveProgress.unscheduled??liveProgress.matches-liveProgress.scheduled)>0;
  const readyForChecklist=dayOverview&&!teamSelected&&!!liveProgress?.matches&&!needsCourts&&scoreReady===false&&!liveProgress.awaitingKnockout;
  const showNextScore=dayOverview&&scoreReady===true&&!!liveProgress?.matches&&!needsCourts&&liveProgress.scored<liveProgress.matches&&!liveProgress.awaitingKnockout&&!liveProgress.correction;
  const showGuide=!rotationDeskVisible&&(dayOverview?!teamSelected&&!teamOnly&&!readyForChecklist&&!showNextScore&&!liveProgress?.awaitingKnockout:guided&&(!managedPilot||mode==="rehearse"&&rehearsalNeedsSetup))&&
    !(teamSelected&&mode==="live")&&view==="edit"&&!settings&&!review&&(mode!=="prepare"||workspaceView!=="entries"&&!(hasTeamSetup&&workspaceView==="home"))&&
    !teamPractice&&!rehearsalCopyOpen&&!courtFocus&&(mode!=="rehearse"||rehearsalNeedsSetup||!draft.divisions.some(d=>d.kind!=="team"));
  const countOf=(a:number,b:number)=>studioLocale==="zh-Hans"?`${a} / ${b}`:a+" of "+b;
  const progressCounts:{label:string;value:string;view:View}[]=liveProgress?[
    {label:"Checked in",value:countOf(liveProgress.checked,liveProgress.pairs),view:"entries"},
    {label:"Draw",value:liveProgress.pools?(studioLocale==="zh-Hans"?`${liveProgress.pools} 个小组已锁定`:liveProgress.pools+" pools locked"):liveProgress.matches?"Matches ready":"Awaiting matches",view:"draw"},
    {label:"Courts assigned",value:countOf(liveProgress.scheduled,liveProgress.matches),view:"courts"},
    {label:"Matches scored",value:countOf(liveProgress.scored,liveProgress.matches),view:"results"},
  ]:[];
  const attentionBusy=busy||savingDraft||dirty||scheduleDirty;
  const canOpenAttention=(item:AttentionItem)=>item.team?hasTeamSetup&&draft.divisions.some(d=>d.kind==="team"&&d.id===item.divisionId):
    eligibleDivisions.some(d=>d.id===item.divisionId);
  function openAttention(item:AttentionItem){
    if(attentionBusy||!canOpenAttention(item))return;
    if(item.team){
      setDivision(item.divisionId);
      chooseView(integrated?"courts":"draw");
      setCourtTeamMatch({division:item.divisionId,...item.team});
      return;
    }
    if(integrated)setDivision(item.divisionId);else setLiveDivision(item.divisionId);
    setEntryProgress(undefined);setLiveProgress(undefined);setCourtImpact(undefined);setShowCourtImpact(false);
    if(item.matchId){chooseView("home");setScoreFocus({division:item.divisionId,nonce:++attentionNonce.current,filter:"all",matchId:item.matchId,reason:item.reason});}
    else if(item.reason==="draw-review"){setLiveDrawStages(previous=>({...previous,[item.divisionId]:"pools"}));chooseView("draw");}
    else chooseView("results");
  }
  const readiness=!rotationDeskVisible&&!scheduleOpen&&current.draft.divisions.some(d=>d.kind!=="team")&&view==="edit"&&!settings&&!review&&!rehearsalCopyOpen&&!teamPractice&&!teamSelected&&
    <LaunchReadiness key={current.id} event={current.id} mode={mode} view={workspaceView} busy={busy||savingDraft||dirty||scheduleDirty}
      refresh={launchRefreshKey} guided={guided} practice={practiceProgress} openView={chooseView}
      secondary={dayOverview&&!readyForChecklist}
      onScoring={dayOverview?setScoringStatus:undefined} openRequest={readinessRequest}
      onLaunched={managedPilot?()=>{setLaunchRefresh(n=>n+1);setScheduleStep("build");chooseView("courts");}:undefined}
      openPracticeMatch={()=>{if(!rehearsalScore.current?.open())return false;chooseView("home");return true;}}
      startRehearsal={target=>{chooseMode("rehearse");if(!scheduleDirty)chooseView(target);}}
      reviewLive={()=>{chooseMode("live");chooseView("home");}}/>;
  return <ConnectedWorkspace title={localizedEventField(displayDraft,"title",studioLocale)||t("Untitled event")} division={liveOperational?selectedLiveDivision:rehearsalCopyOpen?liveCourtCopy.snapshot.division:divisionId} divisions={toolbarDivisions.map(d=>({...d,name:localizedDivisionName(d.name,studioLocale,displayDraft.displayCopy,d.id)}))} mode={mode}
    view={workspaceView} rehearsalNeedsSetup={rehearsalNeedsSetup} progress={progress} visibility={practiceVisible?"Practice only":isPublic?"Page public":"Private draft"} busy={busy} onBack={()=>leave(false)}
    publication={{label:status,href:isPublic?"/events/"+current.slug:undefined}}
    milestones={summary} showNewton={!teamPractice}
    guided={guided} guidedJourney={managedPilot} scheduleNavigation={scheduleWorkspace} venueSetupOpen={scheduleOpen&&scheduleStep==="venue"}
    guide={showGuide&&!scheduleOpen&&!(realSchedule&&isPublic&&workspaceView==="home"&&mode!=="rehearse"&&(!liveProgress||(liveProgress.unscheduled??liveProgress.matches-liveProgress.scheduled)>0))?workspaceGuide({
      mode,view:workspaceView,hasDivisions:!!draft.divisions.length,published:isPublic,practiceReady:!rehearsalNeedsSetup,practice:practiceProgress,live:liveProgress,
    },studioLocale):undefined}
    eventDay={dayOverview?{
      page:isPublic?isCurrent?"Page published":"Page published · draft changes":"Page private",
      registration:entryWorkspace?entryWorkspace.registered.some(r=>r.accepting&&!r.ended&&!r.external)?"Online registration open":"Online registration closed":undefined,
      scoring:teamSelected||teamOnly?undefined:scoreReady===true?"Court scoring enabled":scoreReady===false?"Court scoring locked":scoreReady===null?"Scoring status unavailable":"Checking scoring status…",
      scoringReady:scoreReady===true,counts:progressCounts,onShare:isPublic?()=>setDayShare(true):undefined,
      onPage:openReview,
      onRegistration:entryWorkspace?()=>{
        const selected=entryWorkspace.divisions.find(d=>d.id===selectedLiveDivision);
        if(selected&&!teamSelected)reviewEntries(selected.id);
        else {closeReview();chooseMode("prepare");chooseView("entries");setSection("registration");setSettings(true);}
      }:undefined,
      onScoring:scoreReady===false?()=>setReadinessRequest(n=>n+1):scoreReady===true?()=>{
        setScoreFocus(previous=>({division:selectedLiveDivision,nonce:(previous?.nonce??0)+1,filter:liveProgress&&liveProgress.scored===liveProgress.matches?"scored":"pending"}));
      }:undefined,
      onCount:target=>{
        if(target==="courts"){if(scheduleWorkspace)openCourtBoard();else chooseView("courts");if(needsCourts)setCourtFocus(true);return;}
        if(target==="results"&&liveProgress?.awaitingKnockout){chooseView("draw");return;}
        if(target==="results"&&liveProgress&&liveProgress.scored<liveProgress.matches){
          if(scoreReady===false){setReadinessRequest(n=>n+1);return;}
          chooseView("home");setScoreFocus(previous=>({division:selectedLiveDivision,nonce:(previous?.nonce??0)+1,filter:"pending"}));return;
        }
        chooseView(target);
      },
    }:undefined}
    launch={readiness}
    onGuide={target=>{
      if(target.setup){
        const section=document.getElementById("es-rehearsal-setup");
        section?.focus({preventScroll:true});
        section?.scrollIntoView({block:"start"});
        return;
      }
      if(target.mode==="rehearse"&&scheduleDirty&&!liveCourtCopy){chooseMode("rehearse");return;}
      if(target.mode&&target.mode!==mode)chooseMode(target.mode);
      if(scheduleWorkspace&&target.view==="courts"&&(target.mode??mode)!=="rehearse")openCourtBoard();
      else chooseView(target.view);
      requestAnimationFrame(()=>document.querySelector<HTMLElement>(".es-connected-guide h2, .es-event-progress [aria-current=page], .es-connected-mobile-view select")?.focus({preventScroll:true}));
    }}
    saveStatus={guided?(draftSaveError?"Draft not saved":!cleanDraft?"Draft needs attention":savingDraft?"Saving draft…":dirty?"Draft changes pending":scheduleDirty?"Court plan changes pending":mode==="prepare"?"Draft saved":undefined):undefined}
    canEditPage={mode==="prepare"} onPreview={preview} onReview={openReview}
    onDelete={()=>{setError("");setConfirmDelete(true);}}
    onSettings={()=>{setView("edit");chooseMode("prepare");eventSetup("competition");}}
    onMode={m=>{if(view==="preview")setView("edit");setReview(false);setConfirmation(null);chooseMode(m);if(managedPilot&&m!=="rehearse"){if(scheduleOpen)setScheduleStep("build");else chooseView("home");}}}
    onView={v=>{setCourtTeamMatch(undefined);if(view==="preview")setView("edit");setReview(false);setConfirmation(null);if(mode!=="rehearse"&&v==="courts"&&(scheduleWorkspace||!isPublic))openCourtBoard();else chooseView(v);}}
    onDivision={id=>{
      setCourtTeamMatch(undefined);
      if(integrated&&id!==divisionId)setEntryTarget(undefined);
      if(liveOperational&&!integrated)setLiveDivision(id);else{setDivision(id);setEntryProgress(undefined);}
      setEditingDrawFormat(undefined);setCourtFocus(false);setScoreFocus(undefined);
      setLiveProgress(undefined);setCourtImpact(undefined);setShowCourtImpact(false);
    }} onNewton={()=>setNewton(x=>!x)}>
    {managedPilot&&!pilotWorkspace&&<p className="es-comp-help">{guideText("Test event · Shared by link only. No official WPU ranking points.")}</p>}
    {dayShare&&isPublic&&<WorkspacePanel title={t("Share event")} onClose={()=>setDayShare(false)}>
      <EventShare event={current.id} slug={current.slug} workspace={entryWorkspace} inPanel/>
    </WorkspacePanel>}
    {dayOverview&&isPublic&&<EventAttention key={current.id} event={current.id} refresh={launchRefreshKey+":"+teamRefresh} busy={attentionBusy} canOpen={canOpenAttention} onOpen={openAttention}/>}
    {realSchedule&&view==="edit"&&!settings&&!review&&workspaceView==="home"&&mode!=="rehearse"&&
      <WorkspaceNext title={t("Court board")} detail={isPublic?t("Assign matches, move bookings and handle delays."):t("Plan court time and preview fixtures privately.")}
        action={<button className={liveProgress&&liveProgress.unscheduled===0?"es-secondary":"es-primary"} type="button"
          onClick={openCourtBoard}>{t("Open court board")}</button>}/>}
    {scheduleOpen&&(!realSchedule||scheduleStep!=="build"||!isPublic)&&<section className="es-schedule-workflow" aria-labelledby="es-schedule-heading">
      <h1 id="es-schedule-heading">{scheduleStep==="venue"?t("Venue setup"):scheduleStep==="publish"?t("Publish schedule"):t("Court board")}</h1>
      <nav aria-label={t("Schedule steps")} className="es-reg-actions">
        {([["build","Court board"],["venue","Venue setup"],["publish","Publish schedule"]] as const).filter(([step])=>step!=="publish"||managedPilot&&isPublic).map(([step,label])=>
          <button key={step} type="button" className={scheduleStep===step?"es-primary":"es-secondary"} aria-current={scheduleStep===step?"step":undefined}
            disabled={scheduleDirty} onClick={()=>{if(step==="build"){openCourtBoard();return;}if(step==="venue"&&step!==scheduleStep)setPlanningRefresh(n=>n+1);setScheduleStep(step);}}>{t(label)}</button>)}
      </nav>
      {privateCourtPlan&&<p role="status"><strong>{t("Private planning.")}</strong> {t("Set up courts and preview expected matches without publishing. Real check-in, scoring and public schedules are separate.")}</p>}
      {managedPilot&&scheduleStep==="publish"&&<SchedulePublishing event={current.id} url={isPublic?"/events/"+current.slug:undefined}/>}
    </section>}
    {editor}
    {!scheduleWorkspace&&view==="edit"&&!settings&&!review&&workspaceView==="courts"&&mode!=="rehearse"&&!scheduleDirty&&
      <SchedulePublishing key={current.id} event={current.id} url={isPublic?"/events/"+current.slug:undefined} quiet/>}
    {scheduleOpen&&scheduleStep==="venue"&&<div className="es-reg-actions">
      <button className="es-primary" type="button" disabled={scheduleDirty} onClick={openCourtBoard}>{t("Back to court board")}</button>
    </div>}
    {settings&&section==="competition"&&view==="edit"&&<p className="es-format-save" role="status">{issue(message||draftFeedback)}</p>}
    {drawEditorVisible&&<section className="es-draw-format es-division-formats" aria-label={t("Division draw formats")}>
      <h2>{t("Division formats")}</h2>
      <div className="es-division-format-grid">{(integrated?draft.divisions.filter(d=>d.id===divisionId):draft.divisions).map(d=>{
        const editing=editingDrawFormat===d.id;
        return <article key={d.id} className="es-division-format-card" aria-label={d.name}>
          <div className="es-draw-format-head"><div><h3>{d.name}</h3><p>{t(drawFormats[d.format])}</p></div>
            <button type="button" className="es-secondary" aria-label={(editing?"Done editing ":"Edit format for ")+d.name} aria-expanded={editing}
              onClick={()=>{setEditingDrawFormat(editing?undefined:d.id);setDivision(d.id);}}>{editing?t("Done"):t("Edit format")}</button></div>
          {!editing&&managedPilot&&d.kind!=="team"&&<DivisionRuleSummary division={d}/>}
          {editing&&<div className="es-fields">
            <DivisionDrawFormat division={d} standalone={managedPilot} onChange={format=>change("divisions",draft.divisions.map(item=>item.id===d.id?{...item,...divisionFormatPatch(item,format)}:item))}/>
            {d.kind!=="team"&&<DivisionRules division={d} saveScoring={current?formats=>saveDivisionScoring(d.id,formats):undefined} scoringBusy={busy||savingDraft} change={patch=>change("divisions",draft.divisions.map(item=>item.id===d.id?{...item,...patch}:item))}/>}
            <p>{t("Changes are private. If a rehearsal is already running, rerun it to see the new format.")}</p>
            <p className="es-format-save" role="status">{issue(message||draftFeedback)}</p>
          </div>}
        </article>;
      })}</div>
      {!editingDrawFormat&&(dirty||savingDraft||draftSaveError)&&<p className="es-format-save" role="status">{issue(message||draftFeedback)}</p>}
    </section>}
    {confirmDelete&&<WorkspacePanel title={t("Delete event?")} onClose={()=>{if(!busy)setConfirmDelete(false);}}>
      <p><strong>{current.draft.title||"Untitled event"}</strong> will go offline, including any public results. It will move to Deleted, where you can restore it as a private draft.</p>
      {(dirty||scheduleDirty)&&<p>{t("Save or discard your current edits before deleting the event.")}</p>}
      {error&&<p role="alert">{issue(error)}</p>}
      <div className="es-actions"><button type="button" className="es-secondary" disabled={busy} onClick={()=>setConfirmDelete(false)}>{t("Cancel")}</button>
        <button type="button" className="es-primary" disabled={busy||savingDraft||dirty||scheduleDirty} onClick={()=>void archiveEvent(current)}>{t("Delete event")}</button></div>
    </WorkspacePanel>}
    {showCourtImpact&&courtImpact&&<WorkspacePanel title={t("Court impact")} onClose={()=>setShowCourtImpact(false)}>
      <p>{courtImpact.summary}</p>
      {courtImpact.changes.length>0&&<ul>{courtImpact.changes.map((change,i)=><li key={i}>{change}</li>)}</ul>}
      {courtImpact.total>courtImpact.changes.length&&<p>{courtImpact.total-courtImpact.changes.length} more changes on the court board.</p>}
      <button className="es-secondary" type="button" onClick={()=>{setShowCourtImpact(false);chooseView("courts");setCourtFocus(mode==="live"&&courtImpact.total>0);}}>{mode==="live"&&courtImpact.total>0?t("See matches that need courts"):t("Open court board")}</button>
    </WorkspacePanel>}
    {newton&&view==="edit"&&!practiceVisible&&<aside className="es-connected-help" aria-label="Newton">
      <h2>Newton</h2>
      {mode==="live"?<><p>{liveProgress?liveProgressLabel(liveProgress):t("Open an eligible division to check what’s ready.")}</p>
        <p>{t("I can point you to the next task. I don’t change live matches or submit scores.")}</p>
        <button className="es-secondary" onClick={()=>chooseView(liveProgress&&liveProgress.scheduled<liveProgress.matches?"courts":"home")}>
          {liveProgress&&liveProgress.scheduled<liveProgress.matches?t("Show courts"):t("Show the next task")}</button></>:
        <><p>{t("I can check court conflicts and preview a fix without changing the tournament.")}</p>
        <button className="es-secondary" onClick={()=>openRehearsal()}>{t("Open Courts in Rehearse")}</button></>}
      <button className="es-back" onClick={()=>setNewton(false)}>{t("Close Newton")}</button>
    </aside>}
    {hasTeamSetup&&view==="edit"&&!settings&&!review&&(integrated?teamSelected&&(
      mode==="prepare"&&["home","entries","draw"].includes(workspaceView)||
      mode==="live"&&["home","entries","draw","results"].includes(workspaceView)||mode==="rehearse"&&!rehearsalCopyOpen&&!teamPractice):
      mode==="prepare"&&["home","entries","draw"].includes(workspaceView))&&
      <PrivateTeamSetup key={current.id} event={current.id} divisionName={draft.divisions.find(d=>d.kind==="team")?.name??"Team event"} initialMatch={!integrated?courtTeamMatch:undefined} published={isPublic} allowPublishedSetup={managedPilot&&isCurrent} managedTest={managedPilot} ready={!dirty&&!savingDraft&&!busy}
        view={integrated&&mode==="rehearse"?"rehearse":mode==="live"&&workspaceView==="home"?"liveOverview":workspaceView==="entries"?"players":workspaceView==="draw"?"draw":workspaceView==="results"?"results":"overview"}
        onSetup={()=>{chooseMode("prepare");chooseView("home");}} onChanged={()=>setTeamRefresh(n=>n+1)}
        onConfigured={managedPilot?(format,count)=>{
          const team=draft.divisions.find(d=>d.kind==="team"),summary=teamProgrammeSummary(format,count);
          if(!team||!summary)return;
          // Apply only to this immutable division, even if the organiser has
          // navigated away while its saved team rules were being confirmed.
          setDraft(previous=>{
            const match=previous.divisions.find(d=>d.id===team.id&&d.kind==="team");
            if(!match||match.format===summary.format&&match.capacity===summary.capacity)return previous;
            return {...previous,divisions:previous.divisions.map(d=>d.id===match.id?{...d,...divisionFormatPatch(d,summary.format),capacity:summary.capacity}:d)};
          });
        }:undefined}
        onPlayers={()=>chooseView("entries")} onDraw={()=>chooseView("draw")}
        onRehearse={(rules,format,names,count,scoring,thirdPlace)=>{
          if(scheduleDirty){chooseMode("rehearse");return;}
          setTeamRules(rules);setTeamFormat(format);setTeamNames(names);setTeamPoolCount(count);setTeamScoring(scoring);setTeamThirdPlace(!!thirdPlace);setTeamRehearsal("open");chooseMode("rehearse");chooseView("home");
        }}/>}
    {managedPilot&&view==="edit"&&!settings&&!review&&mode==="prepare"&&workspaceView==="home"&&
      <section className="es-ready-home" lang={studioLocale} aria-label={guideText("Get your event ready")}>
        <p className="es-kicker">{pilotEventDate(studioLocale,draft.date,displayDate(draft.date))}{draft.venue?" · "+draft.venue:""}</p>
        <h1 ref={overviewHeading} tabIndex={-1}>{guideText("Get your event ready")}</h1>
        <FirstTournamentGuide key={current.id} event={current} workspace={entryWorkspace} dirty={dirty} issues={issues}
          refresh={[current.revision,current.publishedRevision,entryRefresh,planningRefresh,launchRefresh].join(":")}
          busy={busy||savingDraft} onStep={pilotGuideStep} navigation={preparationNavigation} selected={integrated?divisionId:guideDivision} onSelect={setGuideDivision} divisionControlled={integrated}/>
        <details className="es-ready-tools"><summary>{guideText("Event details, venue and officials")}</summary>
          <div className="es-reg-actions">
            <button className="es-secondary" type="button" onClick={()=>eventSetup("competition")}>{guideText("Event details and divisions")}</button>
            <button className="es-secondary" type="button" onClick={openVenueSetup}>{guideText("Venue setup")}</button>
            {!dirty&&!savingDraft&&!scheduleDirty&&<><Link className="es-secondary" href={"/event-studio/public-page/"+current.id}>{guideText("Public page artwork")}</Link>
              <Link className="es-secondary" href={"/event-studio/officials/"+current.id}>{guideText("Officials")}</Link></>}
          </div>
        </details>
        {isPublic&&<details className="es-ready-tools"><summary>{guideText("Share the event")}</summary>{share}</details>}
      </section>}
    {!managedPilot&&view==="edit"&&!settings&&mode==="prepare"&&workspaceView==="home"&&<div className="es-connected-columns es-launch-overview">
      <section className="es-connected-surface"><h1 ref={overviewHeading} tabIndex={-1}>{t("Overview")}</h1>
        <p>{date(draft.date)}{draft.venue?" · "+draft.venue:""}</p>
        {launch}
        <details className="es-connected-lower"><summary>{t("More setup tools")}</summary>
          <button className="es-secondary" onClick={()=>eventSetup("competition")}>{t("Event settings")}</button>
          <button className="es-secondary" onClick={scheduleWorkspace?openVenueSetup:()=>chooseView("courts")}>{scheduleWorkspace?t("Venue setup"):t("Plan courts")}</button>
        </details>
      </section>
      <section className="es-connected-surface es-event-setup-tools" aria-label={t("Event setup tools")}>
        <h2>{t("Set up your event")}</h2>
        <p>{t("Choose artwork for your event listing. Manage officials separately.")}</p>
        {dirty||savingDraft||scheduleDirty?<p>{t("Save your current edits before opening either tool.")}</p>:<div className="es-connected-lower">
          <Link className="es-secondary" href={"/event-studio/public-page/"+current.id}>{t("Public page")}</Link>
          <Link className="es-secondary" href={"/event-studio/officials/"+current.id}>{t("Officials")}</Link>
        </div>}
      </section>
      {share??<aside className="es-connected-surface"><h2>{t("Private draft")}</h2>
        <p>{t("Players can’t see this event yet. Publishing the page won’t open registration.")}</p>
        <button className="es-secondary" type="button" onClick={preview}>{t("Preview event page")}</button>
      </aside>}
    </div>}
    {connectedRun&&workspaceView==="home"&&!managedPilot&&!dayOverview&&share}
    {view==="edit"&&!settings&&mode==="prepare"&&workspaceView==="results"&&<WorkspaceNext title={t("No draft results")}
      detail={t("Use Live to see official results, or Rehearse to practise a draw. Practice scores are never published.")}
      action={<button className="es-primary" onClick={()=>chooseMode("live")}>{t("View real results")}</button>}/>}
    <fieldset className="es-comp-shell" hidden={!connectedEntries||review||teamOnly||teamSelected} disabled={busy}><Entries key={current.id+":"+current.publishedRevision+(integrated?":"+divisionId:"")} event={current} dirty={dirty} scopeDivision={integrated?divisionId:undefined}
      division={divisionId} onProgress={setEntryProgress} onWorkspace={setEntryWorkspace} refreshKey={entryRefresh} target={entryTarget} onShare={shareOverview} onLive={openLiveDivision} saveEvent={()=>void save("save")} goCompetition={()=>eventSetup("competition")} onCourts={openVenueSetup} reviewEvent={openReview}/></fieldset>
    {privateTeamCourts&&!integrated&&connectedRun&&workspaceView==="courts"&&
      <PrivateTeamCourts key={current.id} event={current.id} divisionNames={new Map(draft.divisions.map(d=>[d.id,d.name]))}/>}
    {rotationDeskVisible&&<RotationLive key={current.id+":"+selectedLiveDivision} event={current.id} division={selectedLiveDivision} revision={current.revision}
      name={draft.divisions.find(d=>d.id===selectedLiveDivision)?.name??""} view={workspaceView} onPrepare={()=>reviewEntries(selectedLiveDivision)}
      onCourts={()=>chooseView("courts")} onResults={()=>chooseView("results")}/>}
    {mixedLive&&workspaceView==="courts"&&connectedRun&&<section className="es-multi-panel" aria-label={studioLocale==="zh-Hans"?"轮转双打组别":t("Rotation divisions")}>
      <h2>{studioLocale==="zh-Hans"?"轮转双打组别":t("Rotation divisions")}</h2>
      {draft.divisions.filter(d=>d.kind==="rotational-doubles").map(d=><button key={d.id} className="es-secondary" type="button" onClick={()=>{if(integrated)setDivision(d.id);else setLiveDivision(d.id);chooseView("home");}}>{d.name} · {studioLocale==="zh-Hans"?"记分":t("Scoring")}</button>)}
    </section>}
    <fieldset className="es-comp-shell" hidden={!connectedRun||rotationDeskVisible} disabled={busy}><RunTournament courtNavigation={courtNavigation} key={current.id} event={current} scheduleJourney={scheduleOpen} guidedAllocation={scheduleWorkspace} redesignedCourtBoard={realSchedule} beforePlay={mode==="prepare"}
      onCheckDraw={()=>{chooseMode("live");chooseView("entries");}} onReviewProgramme={openReview}
      active={connectedRun&&!rotationDeskVisible} scoreFocus={scoreFocus} overviewInHeader={dayOverview} suppressOverviewPrompt={dayOverview&&(showGuide||readyForChecklist)} overviewScoringLocked={dayOverview&&scoreReady===false} onEditVenue={()=>{if(scheduleWorkspace)openVenueSetup();else{chooseMode("prepare");chooseView("courts");}}} harbourTools={testEvent} integratedCourts={integrated} teamSelected={teamSelected} teamRefresh={teamRefresh} onLaunchChange={()=>setLaunchRefresh(n=>n+1)} allCourts={allLiveCourts} onAllCourts={setAllLiveCourts} division={integrated?divisionId:liveDivision||divisionId} onDivisions={setLiveDivisions} onSelectDivision={id=>{if(rotationDeskVisible)return;if(integrated)setDivision(id);else setLiveDivision(id);setCourtFocus(false);}} proposal={courtProposal} onProposal={()=>setCourtProposal(undefined)} view={liveView} unavailable={liveLaunch} onMilestone={()=>setEntryRefresh(n=>n+1)} onManagePlayers={()=>reviewEntries(selectedLiveDivision||undefined)}
      onCloseTeamMatch={()=>setCourtTeamMatch(undefined)} onOpenTeamMatch={(id,fixture,line,actions)=>{if(!integrated){setDivision(id);chooseView("draw");}setCourtTeamMatch({division:id,fixture,line,actions});}}
      onRehearse={snapshot=>{
        setLiveCourtCopy(previous=>({number:(previous?.number??0)+1,snapshot}));
        setLiveCourtProposal(undefined);setCourtProposal(undefined);setCourtImpact(undefined);setShowCourtImpact(false);setNewton(false);
        setMode("rehearse");setSettings(false);chooseView("courts");
      }} rehearsalProposal={liveCourtProposal} onRehearsalDismiss={()=>setLiveCourtProposal(undefined)}
      onRehearsalApplied={()=>{setLiveCourtProposal(undefined);setLiveCourtCopy(undefined);}}
      onView={v=>{
        if(v==="pools"||v==="knockout")setLiveDrawStages(previous=>({...previous,[selectedLiveDivision]:v}));
        if(scheduleWorkspace&&v==="courts")setScheduleStep("build");
        if(scheduleOpen&&mode==="prepare"&&v!=="courts")chooseMode("live");
        chooseView(eventView(v));
      }} courtFocus={courtFocus} onCourtFocus={setCourtFocus} onCourtImpact={reportCourtImpact} onReviewCourtImpact={courtImpact?()=>setShowCourtImpact(true):undefined} onProgress={setLiveProgress}/></fieldset>
    {courtTeamMatch&&connectedRun&&workspaceView==="courts"&&integrated&&<PrivateTeamSetup
      key={current.id+":"+courtTeamMatch.fixture+":"+courtTeamMatch.line} event={current.id}
      divisionName={draft.divisions.find(d=>d.id===courtTeamMatch.division)?.name??"Team event"} initialMatch={courtTeamMatch}
      published={isPublic} managedTest={managedPilot} ready={!dirty&&!savingDraft&&!busy} view="liveOverview"
      boardActions={courtTeamMatch.actions} onCourtClose={()=>setCourtTeamMatch(undefined)} onChanged={()=>setTeamRefresh(n=>n+1)}
      onPlayers={()=>{setDivision(courtTeamMatch.division);chooseView("entries");}} onDraw={()=>{setDivision(courtTeamMatch.division);chooseView("draw");}}
      onRehearse={()=>{}}/>}
    {liveCourtCopy&&<LiveCourtRehearsal courtNavigation={courtNavigation} key={liveCourtCopy.number} snapshot={liveCourtCopy.snapshot}
      visible={view==="edit"&&!settings&&rehearsalCopyOpen} board={workspaceView==="courts"} openBoard={()=>chooseView("courts")}
      onExit={()=>{setLiveCourtProposal(undefined);if(integrated)setDivision(liveCourtCopy.snapshot.division);else setLiveDivision(liveCourtCopy.snapshot.division);chooseView("courts");chooseMode("live");}}
      onReview={proposal=>{setLiveCourtProposal(proposal);if(integrated)setDivision(proposal.division);else setLiveDivision(proposal.division);chooseView("courts");chooseMode("live");}}
      onFullRehearsal={()=>{setPracticeStarted(true);setLiveCourtCopy(undefined);setLiveCourtProposal(undefined);chooseView("courts");}}/>}
    {practiceVisible&&mode==="rehearse"&&!rehearsalCopyOpen&&!teamPractice&&!integrated&&(!guided||workspaceView==="home"&&draft.divisions.some(d=>d.kind==="team"))&&<div className="es-team-launch">
      <button type="button" className="es-secondary" onClick={()=>{setTeamRehearsal("open");setNewton(false);chooseView("home");}}>
        {teamRehearsal==="closed"?t("Resume team event rehearsal"):t("Try team event rehearsal")}
      </button>
    </div>}
    {teamRehearsal!=="never"&&<div hidden={!teamPractice}><TeamRehearsal key={current.id+JSON.stringify([teamRules,teamFormat,teamNames,teamPoolCount,teamScoring,teamThirdPlace])} rules={teamRules} format={teamFormat} names={teamNames} poolCount={teamPoolCount} scoring={teamScoring} thirdPlace={teamThirdPlace} view={workspaceView} onView={chooseView}
      onExit={()=>{setTeamRehearsal("closed");chooseView("home");}}/></div>}
    {practiceStarted&&<div id={rehearsalNeedsSetup?"es-rehearsal-setup":undefined} tabIndex={rehearsalNeedsSetup?-1:undefined} hidden={!practiceVisible||rehearsalCopyOpen||teamPractice}><RehearsalWorkspace scoreRequestRef={rehearsalScore} key={current.id+":"+(schedulePreview?.version??0)} initialPlan={schedulePreview?.plan} initialPreview={schedulePreview?.initial} draft={draft} event={!dirty?current:undefined}
      onSaveEvent={()=>void save("save")} savingEvent={busy||savingDraft} eventError={draftSaveError||error}
      onOpenSchedule={()=>{chooseMode("prepare");setScheduleStep("venue");chooseView("courts");}} onClose={()=>chooseMode("prepare")}
      connected={{courtNavigation,onManagePlayers:()=>{chooseMode("prepare");chooseView("entries");},destination:rehearsalNeedsSetup?workspaceView:undefined,visible:practiceVisible&&!rehearsalCopyOpen&&!teamPractice,view:practiceView(workspaceView),changeView:v=>chooseView(rehearsalView(v)),division:divisionId,onDivision:setDivision,day:practiceDay,onDay:setPracticeDay,allCourts:allPracticeCourts,onAllCourts:setAllPracticeCourts,
        preparing:mode==="prepare",newton,onNewton:setNewton,onProgress:setPracticeProgress,onCourtImpact:reportCourtImpact,onReviewCourtImpact:courtImpact?()=>setShowCourtImpact(true):undefined,canKeepPlan:!dirty&&!scheduleDirty,onKeepPlan:()=>{setCourtProposal(undefined);setPlanningRefresh(v=>v+1);},
        onProposal:proposal=>{setCourtProposal(proposal);if(integrated)setDivision(proposal.division);else setLiveDivision(proposal.division);},onReviewLive:()=>{setNewton(false);chooseView("courts");chooseMode("live");}}}/></div>}
  </ConnectedWorkspace>;
}



