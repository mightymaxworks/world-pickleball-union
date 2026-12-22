"use client";

import { gamesWon, seriesLabel } from "@/lib/tournaments/round-robin";
import { poolDefaults } from "@/lib/rehearsal/pool-plan";
import { buildBracket, openingByes, seededRanks } from "@/lib/rehearsal/pool-draw";
import MatchWinner from "./match-winner";
import PlayerLabel from "./player-label";
import { useStudioLocale } from "./studio-locale";
import { rehearsalCourtText,rehearsalDayOption,rehearsalSlotSummary } from "@/lib/waypoint/rehearsal-court-messages";
import { GuidedStudioContext } from "./connected-workspace";
import CourtTimeline, {type CourtBoardNavigation} from "./court-timeline";
import CourtDelayPanel from "./court-delay-panel";
import RehearsalMatchFormats from "./rehearsal-match-formats";
import ScoreEditor from "./score-editor";
import { keepRehearsalPreferences } from "@/lib/rehearsal/preferences";
import { ladderTiming } from "@/lib/tournaments/ladder-clock";
import DrawLadder, { type LadderMatch, type LadderSide } from "./draw-ladder";
import { poolPointsRule } from "@/lib/tournaments/league";
import LeagueTable from "./league-table";
import PoolPicker, { PoolJumps } from "./pool-picker";
import PoolChangeReceipt, { type PoolChange } from "./pool-change";
import PoolCardHeading from "./pool-card-heading";
import PoolStandingsSummary from "./pool-standings-summary";
import WorkspacePanel from "./workspace-panel";
import EditGroups from "./edit-groups";
import { editRehearsalGroups, rehearsalPoolCounts } from "@/lib/rehearsal/session";
import type { CourtProposal } from "@/lib/tournaments/court-proposal.ts";
import {compareCourtSlots,type CourtImpact,type CourtSlotChange,type PracticeProgress,type PracticeView,type View} from "@/lib/events/workspace.ts";

import TimeSelect from "./time-select";
import { useContext, useEffect, useImperativeHandle, type Ref, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { formatLabels, gameLines, isActive, makeDraw, readyWave, playersOnLine, resolve, slotId, standings, eligibleStandings, type Division, type Draw, type Entry, type Game, type Group, type Result, type Source } from "@/lib/rehearsal/draw";
import { courtHours, playerLabel, sample, type Fixture, type Settings } from "@/lib/rehearsal/fixture";
import { absolute, clock, courtDropTarget, dayLabel, makeRoom, minute, moveSlots, scanConflicts, suggestTimes, type Schedule, type Slot } from "@/lib/rehearsal/schedule";
import { setRehearsalMatchFormats, divisionHasStarted, poolQualifiers, rehearsalMatchStatus, scoreRehearsalMatch, startRehearsalMatch, changeRequiredDay, changeTeamLineup, checkedFix, createRehearsal, exchangeSeeds, forceUpset, keepGroup, moveEntrant, nextRound, simulateKnockout, projection, replay, replaceSettings, resultsFor, runAll, withdraw, certifyPoolDraw, updatePoolDraw, startPoolBuilder, rehearsePoolWithdrawal, type IssueTarget, type PlanChange, type Rehearsal } from "@/lib/rehearsal/session";
import { readCommand } from "@/lib/rehearsal/commands";
import { readNewtonAction, type NewtonContext } from "@/lib/rehearsal/assistant";
import type { EventDraft, EventRecord } from "@/lib/events/model";
import PoolDrawBuilder, { type BuilderView } from "./pool-draw-builder";
import PlayerCapacityPanel from "./player-capacity";
import RehearsalHeading from "./rehearsal-heading";
import RehearsalResults from "./rehearsal-results";
import RehearsalSetup from "./rehearsal-setup";
import RehearsalProgress from "./rehearsal-progress";
import { mergeRehearsalSettings, type DraftSource, type KeepSettings } from "@/lib/rehearsal/draft";
import { allowDrag, readDrag, startDrag } from "@/lib/scheduling/move-input";
import { guideIssueKey, nextGuideIssue } from "@/lib/rehearsal/guide";

type Tab=PracticeView;
type GuideStep=2|3|4;
type Preview={title:string;details:string;next:Rehearsal;tab?:Tab;day?:number;copy?:boolean;poolChange?:PoolChange};
type Edit={kind:"entrant";entry:Entry;group:number;target?:number}|{kind:"slot";ids:string[];name:string;target?:Picked}|{kind:"seeds";entry?:Entry}|{kind:"lineup"};
type Picked={day:number;court?:number;start:number};
const plural=(n:number,word:string)=>`${n.toLocaleString("en-GB")} ${word}${n===1?"":"s"}`;
const showN=24;
const describeSlots=(state:Rehearsal):CourtSlotChange[]=>[...state.schedule.slots.values()].flatMap(slot=>{
  const game=state.draw.byId.get(slot.game);
  return game?[{key:slot.id,label:(state.draw.divisions.find(d=>d.id===game.division)?.name??"Division")+" · Match "+game.number,
    location:dayLabel(state.fixture.days[slot.day])+" "+clock(slot.start)+" · "+(state.fixture.courts.find(c=>c.id===slot.court)?.name??"Court "+slot.court),
    assignment:JSON.stringify([game.a,game.b])}]:[];
});

function markDrop(e:DragEvent<HTMLElement>,kind:"entrant"|"seed"|"slot"){
  if(allowDrag(e,kind))e.currentTarget.dataset.dropReady="true";
}
function clearDrop(e:DragEvent<HTMLElement>){
  if(!e.relatedTarget||!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))delete e.currentTarget.dataset.dropReady;
}
function focusEdit(node:HTMLElement|null){if(node){node.focus({preventScroll:true});node.scrollIntoView({block:"nearest"});}}

export type PracticeScoreHandle={open:()=>boolean};
type ConnectedPractice={courtNavigation?:CourtBoardNavigation;onManagePlayers:()=>void;destination?:View;visible:boolean;view:PracticeView;changeView:(v:PracticeView)=>void;division:string;onDivision:(id:string)=>void;day:number|null;onDay:(day:number)=>void;
  allCourts:boolean;onAllCourts:(enabled:boolean)=>void;preparing:boolean;newton:boolean;onNewton:(open:boolean)=>void;onProgress:(p:PracticeProgress|undefined)=>void;onCourtImpact:(value:CourtImpact|undefined)=>void;onReviewCourtImpact?:()=>void;onKeepPlan:()=>void;canKeepPlan:boolean;onProposal:(p:CourtProposal)=>void;onReviewLive:()=>void};
export default function RehearsalWorkspace({draft,event,onSaveEvent,savingEvent,eventError,onOpenSchedule,onClose,connected,initialPlan,initialPreview,scoreRequestRef}:{scoreRequestRef?:Ref<PracticeScoreHandle>;initialPlan?:string;initialPreview?:{fixture:Fixture;source?:DraftSource;useDivisionTiming:boolean};draft?:EventDraft;event?:EventRecord;
 onSaveEvent:()=>void;savingEvent:boolean;eventError?:string;onOpenSchedule:()=>void;onClose:()=>void;connected?:ConnectedPractice}) {
  const {locale}=useStudioLocale();
  const ct=(value:string)=>rehearsalCourtText(locale,value);
  const [lab,setLab]=useState<Rehearsal|null>(()=>initialPreview?createRehearsal(initialPreview.fixture):null);
  const [source,setSource]=useState<DraftSource|undefined>(initialPreview?.source);
  const [step,setStep]=useState<GuideStep>(2);
  const [skipped,setSkipped]=useState<Set<string>>(()=>new Set());
  const [showTools,setShowTools]=useState(!!initialPreview&&!!connected);
  const [savingSettings,setSavingSettings]=useState(false);
  const [savedLab,setSavedLab]=useState<Rehearsal|null>(null);
  const settingsSaved=lab!==null&&savedLab===lab;
  const [selectedIssues,setSelectedIssues]=useState(false);
  const [undo,setUndo]=useState<Rehearsal[]>([]);
  const [copies,setCopies]=useState<{name:string;lab:Rehearsal}[]>([]);
  const [ownTab,setOwnTab]=useState<Tab>("schedule");
  const tab=connected?.view??ownTab, setTab=connected?.changeView??setOwnTab;
  const [division,setOwnDivision]=useState("");
  const setDivision=connected?.onDivision??setOwnDivision;
  const [ownDay,setOwnDay]=useState(0);
  const navigation=connected?.courtNavigation;
  const preferredDay=source&&navigation?.day?lab?.fixture.days.indexOf(navigation.day)??-1:-1;
  const day=preferredDay>=0?preferredDay:Math.min(connected?.day??ownDay,Math.max(0,(lab?.fixture.days.length??1)-1));
  function setDay(value:number){
    (connected?.onDay??setOwnDay)(value);
    const date=lab?.fixture.days[value];
    if(source&&date)navigation?.onDay(date);
  }
  const [poolReceipt,setPoolReceipt]=useState<PoolChange>();
  const [showMatchFormats,setShowMatchFormats]=useState(false);
  const knockoutControlsHeading=useRef<HTMLHeadingElement|null>(null);
  const [simulatedMatch,setSimulatedMatch]=useState<{id:string;division:string}>();
  const [scoreMatch,setScoreMatch]=useState<string>();
  const [scoreGroup,setScoreGroup]=useState<string>();
  const [scoreError,setScoreError]=useState("");
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [guidedFeedback,setGuidedFeedback]=useState(false);
  const [edit,setEdit]=useState<Edit|null>(null);
  const [review,setReview]=useState<Preview|null>(null);
  const [alternatives,setAlternatives]=useState<Picked[]>([]);
  const [room,setRoom]=useState<Preview|null>(null);
  const [pending,setPending]=useState(false);
  const [settingsOpen,showSettings]=useState(false);
  const [ownAssistant,showOwnAssistant]=useState(false);
  const assistantOpen=connected?.newton??ownAssistant, showAssistant=connected?.onNewton??showOwnAssistant;
  const [asking,setAsking]=useState(false);
  const [offer,setOffer]=useState<CourtProposal>();
  const localViews=!connected||showTools||tab!=="schedule";
  const intent=useRef<AbortController|null>(null);
  const guideHeading=useRef<HTMLHeadingElement|null>(null);
  const toolsHeading=useRef<HTMLHeadingElement|null>(null);
  const actionFeedback=useRef<HTMLDivElement|null>(null);
  useEffect(()=>()=>intent.current?.abort(),[lab,division,day,tab]);
  useEffect(()=>{if(source&&!showTools)focusEdit(guideHeading.current);},[source,step,showTools]);
  useEffect(()=>{if(error&&actionFeedback.current&&!guidedFeedback)focusEdit(actionFeedback.current);},[error,guidedFeedback]);
  const played=useMemo(()=>lab?resultsFor(lab):new Map<string,Result>(),[lab]);
  const current=lab?.draw.divisions.find(d=>d.id===(connected?.division??division))??lab?.draw.divisions[0];
  const groups=lab?.draw.groups.filter(g=>g.division===current?.id)??[];
  const blockedDraws=lab?.draw.divisions.filter(d=>d.poolPlan?.issue)??[];
  const unlockedPools=lab?.draw.divisions.some(d=>d.poolPlan&&!d.poolPlan.certified)??false;
  const conflicts=useMemo(()=>lab?scanConflicts(lab.draw,lab.schedule,played,lab.settings.rest):[],[lab,played]);
  const hard=conflicts.filter(c=>c.kind==="confirmed"), maybe=conflicts.filter(c=>c.kind==="possible");
  const issues=lab?.schedule.unplaced.filter(u=>{const g=lab.draw.byId.get(u.game);return g&&isActive(g,played);})??[];
  const missing=issues.filter(u=>!lab?.schedule.slots.has(u.id)).length;
  const locksWithIssues=issues.length-missing;
  const remaining=issues.length+hard.length+maybe.length;
  const nextIssue=source&&step===3?nextGuideIssue(hard,issues,maybe,skipped):undefined;
  const fixture=lab?.fixture;
  const reportProgress=connected?.onProgress;
  const practiceEntries=current?.entries.length??0,groupCount=groups.length,scoreCount=played.size;
  const practiceBlockers=issues.length+hard.length+blockedDraws.length;
  const manualScores=lab?.manual?.size??0;
  const lastManual=lab?.manual&&[...lab.manual.keys()].at(-1);
  const lastScore=lastManual===undefined?undefined:played.get(lastManual);
  const sampleScore=lastScore?(lastScore.walkover?lastScore.winner.name+" · Walkover":lastScore.winner.name+" won · "+lastScore.scores.map(line=>line.join("–")).join(", ")):undefined;
  useImperativeHandle(scoreRequestRef,()=>({open(){
    if(!lab||!current||!connected)return false;
    for(const division of [current,...lab.draw.divisions.filter(d=>d.id!==current.id)]){
      if(division.unit==="teams")continue;
      const match=readyWave(lab.draw,division.id,played).find(game=>!(game.group&&division.poolPlan?.certified)&&!("error" in rehearsalMatchStatus(lab,game.id,played)));
      if(match){connected.onDivision(division.id);setShowMatchFormats(false);setScoreError("");setScoreMatch(match.id);return true;}
    }
    return false;
  }}),[lab,current,connected,played]);
  useEffect(()=>{reportProgress?.(lab?{entries:practiceEntries,groups:groupCount,issues:remaining,blockers:practiceBlockers,scored:scoreCount,manual:manualScores,sampleScore}:undefined);},
    [reportProgress,lab,practiceEntries,groupCount,remaining,practiceBlockers,scoreCount,manualScores,sampleScore]);
  const nameOf=(d:string)=>lab?.draw.divisions.find(x=>x.id===d)?.name??"Division";

  const [poolDetails,setPoolDetails]=useState<{division:string;index:number}>();
  const [poolStages,setPoolStages]=useState<Record<string,BuilderView>>({});
  function start(make:()=>Fixture,draftSource?:DraftSource){
    setPending(true);setError("");
    // Let the loading state paint before building the large private example.
    window.setTimeout(()=>{
      try {
        const next=createRehearsal(make());setOffer(undefined);setPoolReceipt(undefined);connected?.onCourtImpact(undefined);
        setLab(next);setPoolStages({});setSource(draftSource);if(!connected)setDivision(next.draw.divisions[0]?.id??"");if(!connected||connected.day===null){
          const remembered=draftSource&&navigation?.day?next.fixture.days.indexOf(navigation.day):-1;
          const target=remembered>=0?remembered:next.draw.divisions.find(d=>d.id===connected?.division)?.requiredDay??next.draw.divisions[0]?.requiredDay??0;
          (connected?.onDay??setOwnDay)(target);
        }
        if(!connected)setTab("schedule");setEdit(null);setReview(null);setRoom(null);setAlternatives([]);setUndo([]);setCopies([]);setStep(2);setSkipped(new Set());setShowTools(!!connected);setSelectedIssues(false);setSavedLab(null);showSettings(false);if(!connected)showAssistant(false);
        setNotice(draftSource?"":"Sample loaded. Nothing can be published from this workspace.");
      } catch {setError(draftSource?"Couldn’t run the rehearsal. Check the setup and try again.":"The sample couldn’t be prepared. Try the smaller club example.");}
      finally {setPending(false);}
    },30);
  }
  function commit(next:Rehearsal,text:string){
    if(!lab||next===lab)return;
    if(source&&(next.settings.minutes!==lab.settings.minutes||next.settings.rest!==lab.settings.rest)){
      keepRehearsalPreferences(source.event.id,{plan:source.plan.id,minutes:next.settings.minutes,rest:next.settings.rest});
    }
    setGuidedFeedback(review?.title==="Preview fix");
    if(connected&&review?.tab==="groups"){
      const impact=compareCourtSlots(describeSlots(lab),describeSlots(next));
      connected.onCourtImpact(impact);
      setPoolReceipt(review.poolChange?{...review.poolChange,impact}:undefined);
    }else {setPoolReceipt(undefined);connected?.onCourtImpact(undefined);}
    setOffer(undefined);
    if(connected&&source&&fixture?.entryMode==="confirmed"&&next.draw===lab.draw&&next.schedule!==lab.schedule){
      const changed=[...next.schedule.slots.values()].filter(slot=>{
        const before=lab.schedule.slots.get(slot.id);
        return before&&(before.day!==slot.day||before.court!==slot.court||before.start!==slot.start);
      });
      if(changed.length===1&&next.schedule.slots.size===lab.schedule.slots.size){
        const slot=changed[0],game=next.draw.byId.get(slot.game),court=fixture.courts[slot.court-1];
        if(game&&game.division===current?.id&&game.group&&game.a.type==="entry"&&game.b.type==="entry"&&!game.team&&court){
          setOffer({division:game.division,plan:source.plan.id,eventRevision:source.event.revision,scheduleRevision:source.revision,
            a:game.a.id,b:game.b.id,date:fixture.days[slot.day],court:court.name,start:slot.start});
        }
      }
    }
    setUndo(list=>[...list.slice(-14),lab]);setLab(next);setReview(null);setEdit(null);setRoom(null);setAlternatives([]);setError("");setSavedLab(null);setNotice(text);
  }
  function undoLast(){
    const latest=undo.at(-1);
    if(!latest)return;
    setGuidedFeedback(true);setPoolReceipt(undefined);connected?.onCourtImpact(undefined);
    if(source&&lab&&(latest.settings.minutes!==lab.settings.minutes||latest.settings.rest!==lab.settings.rest)){
      keepRehearsalPreferences(source.event.id,{plan:source.plan.id,minutes:latest.settings.minutes,rest:latest.settings.rest});
    }
    setLab(latest);setUndo(list=>list.slice(0,-1));setReview(null);setEdit(null);setError("");setSavedLab(null);setSkipped(new Set());setNotice("Last change undone. The schedule has been checked again.");
  }
  function exit(){
    if(!savingSettings&&(!lab||window.confirm("Leave rehearsal? Only settings you saved to the draft will be kept.")))onClose();
  }
  function goToStep(next:GuideStep){
    if(savingSettings)return;
    setGuidedFeedback(false);setNotice("");
    setStep(next);setReview(null);setEdit(null);setError("");setSelectedIssues(false);
  }
  function openTools(settings=false){
    setError("");setGuidedFeedback(false);
    setShowTools(true);
    if(settings)showSettings(true);
    window.requestAnimationFrame(()=>focusEdit(toolsHeading.current));
  }
  function askDrawEdit(next:Rehearsal|null,title:string,extra:string,selected:Division,view:Tab,poolChange?:PoolChange){
    if(!lab||!next){setError("That change isn’t available. Choose another position.");return;}
    const playedCount=[...played.keys()].filter(id=>!next.played.has(id)).length;
    const count=next.draw.games.filter(g=>g.division===selected.id).length;
    setError("");
    setReview({title,tab:view,poolChange,copy:playedCount>0,next,
      details:`${extra} ${plural(count,"match")} in this division after the change. ${playedCount?plural(playedCount,"played match")+" in this division will reset. ":""}Other divisions keep their results and their times where they still fit.`});
  }
  function changeGroup(entry:Entry,to:number,swap?:string){
    if(!lab||!current)return;
    if(divisionHasStarted(lab,current.id)||current.poolPlan?.certified){setError("Pool membership is locked because play has started.");return;}
    const target=groups[to];
    if(!target){setError("Choose a group.");return;}
    const from=groups.find(g=>g.entries.some(e=>e.id===entry.id));
    if(from&&lab.keptGroups.has(from.id)||lab.keptGroups.has(target.id)){setError("That group is being kept as it is. Unlock the group before moving entries.");return;}
    if(from===target){setError("Choose a different group. The entry is already in "+target.name+".");return;}
    const other=target.entries.find(e=>e.id===swap);
    if(!other&&from&&(from.entries.length<=2||target.entries.length>=16)){
      setEdit({kind:"entrant",entry,group:groups.indexOf(from),target:to});setError("This move needs a swap to keep both groups within their size limits.");return;
    }
    askDrawEdit(moveEntrant(lab,{division:current.id,entry:entry.id,group:to,swap}),other?"Swap group places":"Move to "+target.name,
      other?`${entry.name} and ${other.name} will trade places.`:`${target.name} will have ${target.entries.length+1} entries. ${from?.name} will have ${(from?.entries.length??1)-1}.`,current,"groups",from?{
        moves:[{id:entry.id,name:entry.name,from:from.name,to:target.name},...(other?[{id:other.id,name:other.name,from:target.name,to:from.name}]:[])],
        pools:[{name:from.name,size:from.entries.length-(other?0:1)},{name:target.name,size:target.entries.length+(other?0:1)}]
      }:undefined);
  }
  function previewPool(result:PlanChange,title:string,extra:string){
    if(!current)return;
    if("error" in result){setError(result.error);return;}
    const changesScores=[...played.keys()].some(id=>!result.state.played.has(id));
    if(changesScores)askDrawEdit(result.state,title,extra,current,"draws");
    else commit(result.state,title==="Apply pool draw settings"?"Updated in rehearsal. Use Undo to go back.":title+". Nothing went live.");
  }
  function seedSwap(a:string,b:string){
    if(!lab||!current)return;
    const first=lab.draw.entries.get(a), second=lab.draw.entries.get(b);
    if(!first||!second)return;
    askDrawEdit(exchangeSeeds(lab,{division:current.id,a,b}),"Swap seed positions",`${first.name} and ${second.name} will exchange seeds ${first.seed} and ${second.seed}.`,current,"draws");
  }
  function dropMatch(id:string,target:{day:number;court:number;start:number},end:number){
    if(!lab||!fixture)return;
    const s=lab.schedule.slots.get(id);
    if(!s||played.has(s.game)||lab.started?.has(s.game))return;
    if(s.day===target.day&&s.court===target.court&&s.start>=target.start&&s.start<end){
      setError("");setNotice("That match is already in this court and time block.");return;
    }
    const checked=courtDropTarget(fixture,lab.draw,lab.schedule,lab.settings,projection(lab),id,target,end);
    if(checked){move([id],checked);return;}
    const game=lab.draw.byId.get(s.game);
    setEdit({kind:"slot",ids:[id],name:"Match "+(game?.number??""),target});
    setError("There isn’t room for this match in that court block. The current time hasn’t changed.");
    setAlternatives(suggestTimes(fixture,lab.draw,lab.schedule,lab.settings,projection(lab),[id],target));
  }
  function openMove(ids:string[],name:string,target?:Picked){
    if(!lab||!fixture)return;
    const first=ids.map(id=>lab.schedule.slots.get(id)).filter((s):s is Slot=>!!s).sort((a,b)=>absolute(a)-absolute(b))[0];
    setEdit({kind:"slot",ids,name,target});setError("");setRoom(null);
    setAlternatives(first?suggestTimes(fixture,lab.draw,lab.schedule,lab.settings,projection(lab),ids,{day:first.day,court:ids.length===1?first.court:undefined,start:first.start},240):[]);
  }
  function move(ids:string[],target:Picked,proposalOnly=false,reviewFirst=false){
    if(!lab||!fixture||!ids.length)return;
    if(ids.some(id=>played.has(lab.schedule.slots.get(id)?.game??"")||lab.started?.has(lab.schedule.slots.get(id)?.game??""))){setError("These matches include a played result. Undo or replay the results before moving them.");return;}
    setAlternatives([]);setRoom(null);
    const firstSlot=ids.length===1?lab.schedule.slots.get(ids[0]):undefined;
    if(firstSlot&&firstSlot.day===target.day&&firstSlot.court===target.court&&firstSlot.start===target.start){setError("That is the current time. Choose a new time or court.");return;}
    const projected=projection(lab);
    const result=moveSlots(fixture,lab.draw,lab.schedule,lab.settings,projected,ids,target);
    if("error" in result){
      setError(result.error+" Your current times stay put.");
      if(!edit||edit.kind!=="slot")setEdit({kind:"slot",ids,name:ids.length===1?"this match":"these matches",target});
      setAlternatives(suggestTimes(fixture,lab.draw,lab.schedule,lab.settings,projected,ids,target));
      const revised=makeRoom(fixture,lab.draw,lab.schedule,lab.settings,projected,new Set([...lab.played,...lab.started??[]]),ids,target);
      if(revised){
        const affected=new Set(ids);
        const moved=[...lab.schedule.slots.values()].filter(s=>{
          if(affected.has(s.id))return false;
          const n=revised.slots.get(s.id);return !n||n.start!==s.start||n.day!==s.day||n.court!==s.court;
        }).length;
        const issues=scanConflicts(lab.draw,revised,played,lab.settings.rest);
        if(!issues.some(i=>i.kind==="confirmed"))
          setRoom({title:"Make room for your change",details:`Move your selection to ${dayLabel(fixture.days[target.day])} at ${clock(target.start)} and adjust ${plural(moved,"other court time")}. Played matches, other kept times and reservations stay where they were. ${plural(issues.length,"possible clash")} still depend on who advances.`,next:{...lab,schedule:revised},tab:"schedule",day:target.day});
      }
      return;
    }
    const idsMoved=new Set(ids), shifted=scanConflicts(lab.draw,result.schedule,played,lab.settings.rest).filter(c=>idsMoved.has(c.a.id)||idsMoved.has(c.b.id));
    const real=shifted.find(c=>c.kind==="confirmed");
    if(real){
      if(!edit||edit.kind!=="slot")setEdit({kind:"slot",ids,name:"match",target});
      setError(playerLabel(fixture,real.player)+" has another match or needs more rest then. Choose another time.");
      setAlternatives(suggestTimes(fixture,lab.draw,lab.schedule,lab.settings,projected,ids,target));return;
    }
    const risk=shifted.length;
    const first=result.changed[0];
    const where=dayLabel(fixture.days[first.day])+" at "+clock(first.start)+(ids.length===1?" on "+fixture.courts.find(c=>c.id===first.court)?.name:"");
    const next={...lab,schedule:result.schedule};
    if(ids.length===1&&!risk&&!proposalOnly&&!reviewFirst){
      commit(next,"Moved to "+where+". Other matches stayed put.");setDay(first.day);
      if(!connected)window.requestAnimationFrame(()=>focusEdit(actionFeedback.current));return;
    }
    setError("");
    setReview({title:proposalOnly?"Preview fix":"Move "+plural(ids.length,"match"),details:`Start on ${where}. Other matches and reservations stay put. ${risk?plural(risk,"possible player clash")+" if certain players advance.":""}`,next,tab:"schedule",day:first.day});
  }
  function keep(id:string){
    if(!lab)return;
    const s=lab.schedule.slots.get(id);
    if(!s||played.has(s.game)||lab.started?.has(s.game))return;
    commit({...lab,schedule:{...lab.schedule,slots:new Map(lab.schedule.slots).set(id,{...s,pinned:!s.pinned})}},s.pinned?"This time can move when you rebuild.":"This time will stay put when you rebuild.");
  }
  function proposeSchedule(next:Rehearsal,title:string){
    if(!lab)return;
    const moved=[...lab.schedule.slots.values()].filter(s=>{
      const n=next.schedule.slots.get(s.id);
      return !n||n.day!==s.day||n.court!==s.court||n.start!==s.start;
    }).length;
    const pending=next.schedule.unplaced.length;
    setReview({title,details:`${plural(moved,"previous court time")} will change or need a new time. ${pending?plural(pending,"slot")+" still need attention. ":""}Reservations and kept times stay put, even when flagged.`,next,tab:"schedule"});
    setError("");
  }
  async function askNewton(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!lab||!fixture||!current||asking)return;
    const request=String(new FormData(e.currentTarget).get("newton")??"").trim();
    if(!request)return;
    const command=readCommand(request,fixture,lab.draw.divisions,groups,lab.schedule,current.id,day);
    if(!("error" in command)){
      if(command.type==="move"){move(command.ids,command,!!connected);return;}
      proposeSchedule(changeRequiredDay(lab,command.division,command.day),`Keep ${nameOf(command.division)} on ${dayLabel(fixture.days[command.day])}`);
      return;
    }
    const ctx:NewtonContext={request,divisions:lab.draw.divisions.map(d=>d.name),groups:groups.slice(0,64).map(g=>g.name),
      courts:fixture.courts.slice(0,lab.settings.courtCount).map(c=>c.name),days:fixture.days.map(dayLabel),activeDay:day,activeDivision:lab.draw.divisions.indexOf(current)};
    intent.current?.abort();
    const controller=new AbortController();intent.current=controller;setAsking(true);setError("");
    try{
      const response=await fetch("/api/event-studio/rehearsal/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(ctx),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])});
      const data=await response.json();
      if(controller.signal.aborted)return;
      const action=readNewtonAction(data.action,ctx);
      if(!response.ok||!action){setError(data.error??command.error);return;}
      if(action.type==="move-group"){
        const group=groups[action.group],ids=group.games.flatMap(g=>Array.from({length:gameLines(g)},(_,i)=>slotId(g,i)));
        move(ids,action,!!connected);return;
      }
      if(action.type==="require-day"){
        const d=lab.draw.divisions[action.division];
        proposeSchedule(changeRequiredDay(lab,d.id,action.day),`Keep ${d.name} on ${dayLabel(fixture.days[action.day])}`);
        return;
      }
      const {start,minutes,label}=action,court=fixture.courts[action.court].id;
      const hours=courtHours(lab.settings,action.day,court);
      if(!hours||start<hours.start||start+minutes>hours.end||
        lab.settings.blocks.some(b=>b.day===action.day&&b.court===court&&b.start<start+minutes&&start<b.end)){
        setError("That reservation is outside court hours or overlaps another reservation. Choose a different time.");return;
      }
      const block={day:action.day,court,start,end:start+minutes,name:label};
      proposeSchedule(replaceSettings(lab,{...lab.settings,blocks:[...lab.settings.blocks,block]}),
        `Reserve ${fixture.courts[action.court].name} for ${label} on ${dayLabel(fixture.days[action.day])} at ${clock(start)} for ${minutes} minutes`);
    }catch{if(!controller.signal.aborted)setError(command.error);}
    finally{if(intent.current===controller)setAsking(false);}
  }

  function previewIssue(issue:IssueTarget){
    setGuidedFeedback(true);
    if(!lab||!fixture)return;
    const fix=checkedFix(lab,issue);
    if(!fix){setError("No clash-free fix was found with the current courts and rules. Try changing court hours or review the affected match.");return;}
    const label=(s:Slot)=>dayLabel(fixture.days[s.day])+" at "+clock(s.start)+" on "+fixture.courts[s.court-1].name;
    const game=lab.draw.byId.get(fix.after.game)!;
    const affected="conflict" in issue?" for "+playerLabel(fixture,issue.conflict.player):"";
    setError("");setReview({title:"Preview fix",details:`${nameOf(game.division)} · Match ${game.number}${affected}. ${fix.before?"Before: "+label(fix.before)+". ":"This match had no time. "}After: ${label(fix.after)}. Other fixtures, court reservations and rest rules stay the same.`,
      next:fix.state,tab:"schedule",day:fix.after.day});
  }
  async function saveToDraft(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!lab||!source||savingSettings||connected&&!connected.canKeepPlan)return;
    const form=new FormData(e.currentTarget),keep:KeepSettings={courts:form.has("courts"),windows:form.has("windows"),timing:form.has("timing")};
    if(!Object.values(keep).some(Boolean)){setError("Choose at least one setting to save.");return;}
    const book=mergeRehearsalSettings(source,lab.fixture,lab.settings,keep);
    if(!book){setError("Some settings can’t be saved to this draft. Check for overlapping reservations or invalid hours.");return;}
    setSavingSettings(true);setError("");
    try{
      const response=await fetch("/api/event-studio/schedule",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event:source.event.id,eventRevision:source.event.revision,revision:source.revision,book})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Couldn’t save your draft settings.");
      const plan=result.book.plans.find((p:{id:string})=>p.id===source.plan.id);
      setSource({...source,revision:result.revision,book:result.book,plan});
      setSavedLab(lab);setOffer(undefined);connected?.onKeepPlan();
    }catch(err){setError(err instanceof Error?err.message:"Couldn’t save your draft settings.");}
    finally{setSavingSettings(false);}
  }

  if((!lab||!current||!fixture)&&draft)return <RehearsalSetup draft={draft} event={event} onSaveEvent={onSaveEvent}
    initialPlan={initialPlan} previewTiming={initialPreview?.fixture.settings} useDivisionTiming={initialPreview?.useDivisionTiming} embedded={!!connected} destination={connected?.destination} savingEvent={savingEvent} eventError={eventError} onClose={onClose} onOpenSchedule={onOpenSchedule} onStart={(model,basis)=>start(()=>model,basis)} pending={pending} runError={error}/>;

  if(!lab||!current||!fixture)return <section className="es-rehearsal">
    <button className="es-back" type="button" onClick={onClose}>Back to Event Studio</button>
    <p className="es-kicker">Private practice</p><h1>Load a sample tournament</h1>
    <p>Move players and matches, see who advances, and try changes without touching a real tournament.</p>
    <div className="rh-start">
      <button className="es-template" type="button" disabled={pending} onClick={()=>start(()=>sample("small"))}><strong>Try a club tournament</strong><span>32 fictional players. A quick way to learn.</span></button>
      <button className="es-template" type="button" disabled={pending} onClick={()=>start(()=>sample("championship"))}><strong>Try the championship</strong><span>1,500 fictional players, four days and five formats.</span></button>
      <button className="es-template" type="button" disabled={pending} onClick={()=>start(()=>sample("championship",true))}><strong>Try too few courts</strong><span>Same championship, only four courts. See what can’t fit.</span></button>
    </div>
    {pending&&<p className="rh-panel" role="status">Making your private sample…</p>}
    {error&&<p role="alert" className="es-error">{error}</p>}
  </section>;

  const activeScore=scoreMatch?rehearsalMatchStatus(lab,scoreMatch):undefined;
  const openScore=(id:string)=>{setScoreError("");setScoreMatch(id);};
  const scoreAction=(g:Game)=>{
    const check=rehearsalMatchStatus(lab,g.id,played);
    if("error" in check)return <small>{check.error}</small>;
    if(g.group&&current.poolPlan?.certified)return <small>{ct("Pool scores locked")}</small>;
    return <div className="rh-actions">
      {!check.previous&&!lab.started?.has(g.id)&&<button type="button" className="es-secondary" onClick={()=>{
        const next=startRehearsalMatch(lab,g.id);
        if("error" in next){setError(next.error);return;}
        commit(next.state,"Match "+g.number+" marked in play.");
      }}>{ct("Start match")}</button>}
      <button type="button" className="es-secondary" onClick={()=>openScore(g.id)}>{ct(check.previous?"Correct score":"Enter score")}</button>
    </div>;
  };
  const formats=current.matchFormats??{pool:1,knockout:1};
  const formatsLocked=divisionHasStarted(lab,current.id)||!!current.poolPlan?.certified;
  const stages=current.format==="pools"?["pool","knockout"] as const:current.format==="round-robin"?["pool"] as const:["knockout"] as const;
  const formatSummary=stages.map(stage=>(stage==="pool"?"Pools":"Knockout")+" · "+seriesLabel(formats[stage])).join(" / ");
  const formatPanel=connected&&showMatchFormats&&current.unit!=="teams"&&<WorkspacePanel title={ct("Rehearsal match formats")} onClose={()=>setShowMatchFormats(false)}>
    {formatsLocked?<p>{ct("Formats are locked for this rehearsal. If you’ve only just started the match, close the scoring panels and use")} <strong>{ct("Undo last change")}</strong> {ct("before changing the format.")}</p>:
    <RehearsalMatchFormats key={current.id} current={formats} stages={stages} onSave={next=>{
      const result=setRehearsalMatchFormats(lab,current.id,next);
      if("error" in result){setError(result.error);return;}
      commit(result.state,ct("Rehearsal match format updated. Live is unchanged."));setShowMatchFormats(false);
    }}/>}
  </WorkspacePanel>;
  const scorePanel=connected&&!showMatchFormats&&scoreMatch&&activeScore&&!("error" in activeScore)&&<WorkspacePanel title={ct(activeScore.previous?"Correct a score":"Enter score")} onClose={()=>setScoreMatch(undefined)}>
    <div className="es-rehearsal-format-bar"><p>{ct("Private rehearsal · Match")} {activeScore.game.number}</p>
      <button className="es-secondary" type="button" onClick={()=>setShowMatchFormats(true)}>{ct(formatsLocked?"Why is the format locked?":"Change rehearsal format")}</button>
    </div>
    {scoreError&&<p className="es-error" role="alert">{scoreError}</p>}
    <ScoreEditor key={scoreMatch} names={[activeScore.a.name,activeScore.b.name]} format={activeScore.game.bestOf} gameRules={activeScore.game.gameRules} previous={activeScore.previous?(activeScore.previous.walkover?
      {kind:"walkover",winner:activeScore.previous.winner.id===activeScore.a.id?"a":"b"}:
      (activeScore.game.bestOf??1)>1?{kind:"series",games:activeScore.previous.scores}:
      {kind:"score",a:activeScore.previous.scores[0][0],b:activeScore.previous.scores[0][1]}):undefined} busy={false} onCancel={()=>setScoreMatch(undefined)}
      onSave={(outcome,reason)=>{
        const next=scoreRehearsalMatch(lab,scoreMatch,outcome,reason);
        if("error" in next){setScoreError(next.error);return;}
        const group=activeScore.game.group?lab.draw.groupById.get(activeScore.game.group):undefined;
        const complete=group?.games.filter(g=>g.round===activeScore.game.round&&g.id!==scoreMatch).every(g=>played.has(g.id));
        commit(next.state,group&&complete?group.name+" · Round "+activeScore.game.round+" complete.":ct("Score saved · Standings and progress updated."));
        setScoreGroup(group?.id);setScoreMatch(undefined);
      }}/>
  </WorkspacePanel>;
  const standingsAction=scoreGroup!==undefined&&tab!=="groups"&&<button type="button" className="es-secondary" onClick={()=>{openPools();requestAnimationFrame(()=>document.getElementById("es-practice-pool-"+groups.findIndex(g=>g.id===scoreGroup))?.scrollIntoView({block:"start"}));}}>{ct("View updated standings")}</button>;
  const poolGames=groups.flatMap(g=>g.games);
  const poolsScored=poolGames.filter(g=>played.has(g.id)).length;
  const poolsComplete=poolGames.length>0&&poolsScored===poolGames.length;
  const plan=current.poolPlan;
  const awaitingDraw=current.format==="pools"&&poolsComplete&&!plan?.certified;
  const knockoutGames=lab.draw.games.filter(g=>g.division===current.id&&!g.group);
  const knockoutReady=readyWave(lab.draw,current.id,played).some(g=>!g.group);
  const showKnockoutControls=!!connected&&!connected.preparing&&(current.format==="pools"||knockoutGames.length>0);
  const lockInputs=awaitingDraw&&plan?poolQualifiers(lab,current,played):null;
  const lockProblem=plan?.settings.mode==="seeded"&&lockInputs?.qualifiers.some(q=>q.place===1&&q.points===undefined)
    ?"Enter ranking points for the pool winners in More options (0 if unranked).":
    plan?.settings.mode==="manual"&&(!plan.manual||plan.issue)?"Finish placing the qualifier slots in the draw builder.":undefined;
  const poolStage=poolStages[current.id]??"pools";
  function setPoolStage(stage:BuilderView){setPoolStages(previous=>({...previous,[current!.id]:stage}));}
  function openPools(){if(connected){setPoolStage("pools");setTab("draws");}else setTab("groups");}
  function reviewKnockout(){
    if(current?.format==="pools"&&(poolsComplete||plan?.certified))setPoolStage("draw");
    setError("");setTab("draws");
    window.requestAnimationFrame(()=>focusEdit(knockoutControlsHeading.current));
  }
  function lockKnockout(){
    if(!lab||!current)return;
    const result=certifyPoolDraw(lab,current.id,"knockout:"+current.poolPlan?.settings.seed);
    if("error" in result){setError(result.error);return;}
    commit(result.state,"Draw locked in rehearsal. Live is unchanged.");
    focusEdit(knockoutControlsHeading.current);
  }
  function simulateFromBracket(remaining:boolean){
    if(!lab||!current)return;
    const next=simulateKnockout(lab,current.id,remaining);
    if(!next.count||!next.last)return;
    setSimulatedMatch({id:next.last,division:current.id});
    commit(next.state,remaining?plural(next.count,"knockout match")+" simulated.":next.stage+" · "+plural(next.count,"match")+" simulated.");
    focusEdit(knockoutControlsHeading.current);
  }
  if(connected&&tab==="players")return <section className="es-rehearsal" aria-label="Rehearsal player list">
    <RehearsalHeading title="Players" summary={current.name+" · "+current.entries.length+" rehearsal entries"}>
      <button className="es-secondary" type="button" onClick={connected.onManagePlayers}>Manage registration in Prepare</button>
    </RehearsalHeading>
    <p>{fixture.entryMode==="confirmed"?"Private copy of confirmed entries.":"Expected entries use sample players."} To change pool assignments, use Draw.</p>
    <ul className="es-rehearsal-players">{current.entries.map(entry=><li key={entry.id}><PlayerLabel name={entry.name}/></li>)}</ul>
  </section>;
  if(connected&&tab==="results")return connected.visible?<RehearsalResults key={current.id} fixture={fixture} draw={lab.draw} division={current} played={played}
    showDraw={reviewKnockout}/>:null;
  if(connected&&tab==="play"){
    const wave=readyWave(lab.draw,current.id,played);
    const completed=lab.draw.games.filter(g=>g.division===current.id&&played.has(g.id));
    return <section className="es-rehearsal es-play-board" aria-label="Rehearsal play">
      <RehearsalHeading title="Overview" summary={current.name}>
        {awaitingDraw?<button className="es-primary" type="button" onClick={reviewKnockout}>Review and lock knockout</button>:!wave.length&&completed.length?<button className="es-primary" type="button" onClick={()=>setTab("results")}>View rehearsal results</button>:<button className="es-primary" type="button" disabled={!wave.length} onClick={()=>{
          const next=nextRound(lab,current.id);
          commit(next.state,plural(next.count,"match")+" played. Standings and draw updated.");
        }}>Simulate scores</button>}
        {!awaitingDraw&&<button type="button" className="es-secondary" onClick={reviewKnockout}>View draw</button>}
        {!!undo.length&&<button type="button" className="es-back" onClick={undoLast}>Undo last change</button>}
      </RehearsalHeading>
      {current.unit!=="teams"&&<div className="es-rehearsal-format-bar"><p>{formatSummary}{formatsLocked?" · Locked":""}</p>
        <button className="es-secondary" type="button" onClick={()=>setShowMatchFormats(true)}>Match formats</button></div>}
      {scorePanel}{formatPanel}
      <div className="es-score-update"><p role="status">{error||(awaitingDraw?"Pools complete · "+poolsScored+" of "+poolGames.length+" results recorded.":notice)||plural(completed.length,"result")+" recorded in this rehearsal."}</p>{standingsAction}</div>
      <div className="es-connected-columns">
        <section className="es-connected-surface"><h2>Up next</h2>
          {wave.length?<ul className="es-play-fixtures">{wave.slice(0,8).map(g=><li key={g.id}><small>Match {g.number} · {g.stage}</small><strong><PlayerLabel name={sourceName(lab.draw,g.a,played)}/> vs <PlayerLabel name={sourceName(lab.draw,g.b,played)}/></strong>{scoreAction(g)}</li>)}</ul>:
            <p>{awaitingDraw?"Review and lock the rehearsal knockout before continuing.":"There are no more matches ready to play."}</p>}
          {wave.length>8&&<p>And {wave.length-8} more in this round.</p>}
        </section>
        <section className="es-connected-surface"><h2>Recent results</h2>
          {completed.length?<ul className="es-play-fixtures">{completed.slice(-8).reverse().map(g=>{
            const result=played.get(g.id)!;
            return <li key={g.id}><small>Match {g.number} · {g.stage}</small><MatchWinner name={result.winner.name} detail={result.walkover?"Walkover":((g.bestOf??1)>1&&!g.team?Math.max(...gamesWon(result.scores))+"–"+Math.min(...gamesWon(result.scores))+" in games · ":"")+result.scores.map(score=>score.join("–")).join(" · ")}/>{scoreAction(g)}</li>;
          })}</ul>:<p>No scores yet. Play the first round to see results here.</p>}
        </section>
      </div>
    </section>;
  }

  const activeSlots=[...lab.schedule.slots.values()].filter(s=>isActive(lab.draw.byId.get(s.game)!,played));
  const slotCount=lab.draw.games.reduce((n,g)=>n+(isActive(g,played)?gameLines(g):0),0);
  const changeTab=(value:Tab)=>{setTab(value);setEdit(null);setError("");setReview(null);};
  const taskBar=<div className="rh-overview-actions" aria-label="Choose what to work on">
    {([["schedule","Court schedule","Find or move a match"],["groups","Groups","See standings or move a pair"],["draws","Draws","Review who advances"]] as const).map(([key,title,detail])=>
      <button key={key} type="button" className="es-secondary" aria-pressed={tab===key&&(!source||showTools)} onClick={()=>{
        if(key==="groups"&&!groups.length&&lab.draw.groups.length)setDivision(lab.draw.groups[0].division);
        changeTab(key);if(source)openTools();else window.requestAnimationFrame(()=>focusEdit(toolsHeading.current));
      }}>
        <strong>{title}</strong><small>{detail}</small>
      </button>)}
  </div>;
  const guidePreview=!showTools&&step===3&&review?.title==="Preview fix"&&!!source;
  const feedback=(notice||error)&&<div className="rh-feedback" tabIndex={-1} ref={showTools||!source?actionFeedback:undefined} aria-live="polite">
    {error?<p className="es-error" role="alert">{error}</p>:<p>{notice}</p>}
    {!error&&notice.startsWith("Moved to ")&&undo.length>0&&<button type="button" className="es-secondary" onClick={undoLast}>Undo move</button>}
  </div>;
  const preview=review&&<div className="rh-panel rh-review" tabIndex={-1} ref={connected?undefined:focusEdit}><h2>{review.title}?</h2><p>{review.details}</p>
      <div className="rh-actions">
        <button className="es-primary" type="button" onClick={()=>{commit(review.next,review.title==="Preview fix"?"Fix applied in rehearsal. Nothing went live.":review.title+" applied.");if(review.tab)setTab(review.tab);if(review.day!==undefined)setDay(review.day);if(!showTools&&source&&step===3&&review.title==="Preview fix")focusEdit(guideHeading.current);}}>{review.title==="Preview fix"?"Apply in rehearsal":"Apply change"}</button>
        {review.copy&&<button className="es-secondary" type="button" onClick={()=>{
          setCopies(xs=>[...xs.slice(-3),{name:"Before the change "+(xs.length+1),lab}]);
          commit(review.next,"Change applied. The earlier rehearsal remains in Saved rehearsal copies.");
        }}>Try this in a copy</button>}
        <button className="es-back" type="button" onClick={()=>setReview(null)}>Cancel</button>
      </div></div>;
  const groupEditLocked=!!current.poolPlan?.certified||divisionHasStarted(lab,current.id);
  const poolTable=<GroupsPanel
    detailsOnly={connected&&groups.length>0?{index:poolDetails?.division===current.id?poolDetails.index:undefined,close:()=>setPoolDetails(undefined)}:undefined} compact={current.format==="pools"&&!connected} onGroupCount={current.format==="pools"?count=>{
      const previous=current.poolPlan?.settings??poolDefaults(current.id);
      previewPool(updatePoolDraw(lab,current.id,{...previous,method:previous.method==="manual"?"snake":previous.method},count,undefined,true),
        "Change the number of pools","Rebalance this division into "+count+" pools. The live draw stays as it is.");
    }:undefined} connected={!!connected} format={current.format} onReviewCourtImpact={connected?.onReviewCourtImpact} moved={connected?.onReviewCourtImpact?poolReceipt?.moves.map(move=>move.id):undefined} key={current.id} groups={groups} played={played} locked={groupEditLocked} keptGroups={lab.keptGroups} onKeepGroup={g=>commit(keepGroup(lab,g.id),lab.keptGroups.has(g.id)?g.name+" can be edited again.":g.name+" will keep its members.")} onEntrant={(entry,group)=>{setEdit({kind:"entrant",entry,group});setError("");}}
      players={entry=>entry.players.map(id=>playerLabel(fixture,id))} onDrop={(e,group,swap)=>{const id=readDrag(e,"entrant");const entry=id&&lab.draw.entries.get(id);if(entry){setError("");changeGroup(entry,group,swap);}}}
      onTimes={g=>{setTab("schedule");openMove(g.games.flatMap(m=>Array.from({length:gameLines(m)},(_,i)=>slotId(m,i))),g.name);}}/>;
  const knockoutControls=showKnockoutControls&&<section className="es-knockout-controls" aria-label="Rehearsal knockout controls">
      <div>
        <h2 tabIndex={-1} ref={knockoutControlsHeading}>{awaitingDraw?"Pools complete":current.format==="pools"&&!plan?.certified?"Pool matches in progress":knockoutReady?(plan?.certified?"Draw locked · Knockout ready":"Knockout ready to simulate"):knockoutGames.length&&knockoutGames.every(g=>played.has(g.id)||!isActive(g,played))?"Knockout complete":"Knockout not ready"}</h2>
        <p role="status">{awaitingDraw?poolsScored+" of "+poolGames.length+" pool matches scored. "+(lockProblem??(plan?"Review the bracket, then lock it to simulate the knockout.":"Open the draw builder below to set up the knockout.")):
          current.format==="pools"&&!plan?.certified?poolsScored+" of "+poolGames.length+" pool matches scored. Finish the pools before locking the draw.":
          (notice||"Rehearsal scores won’t change the live event.")}</p>
      </div>
      {error&&<p className="es-error" role="alert">{error}</p>}
      <div className="rh-actions">
        {awaitingDraw&&plan&&<button type="button" className="es-primary" disabled={!!lockProblem} onClick={lockKnockout}>Lock this rehearsal draw</button>}
        {current.format==="pools"&&!poolsComplete&&<button type="button" className="es-secondary" onClick={()=>setPoolStage("pools")}>Back to pool stage</button>}
        {knockoutReady&&(current.format!=="pools"||plan?.certified)&&<>
          <button type="button" className="es-primary" onClick={()=>simulateFromBracket(false)}>Simulate next knockout round</button>
          <button type="button" className="es-secondary" onClick={()=>simulateFromBracket(true)}>Simulate remaining knockout</button>
        </>}
        </div>
    </section>;
  const ladder=connected&&<RehearsalLadder lab={lab} division={current} played={played} scoreAction={scoreAction} revealMatch={simulatedMatch?.division===current.id&&played.has(simulatedMatch.id)?simulatedMatch.id:undefined}/>;

  const poolActions=<div className="es-pool-stage-actions">
    <p role="status">{(!poolGames.length?"No pool matches yet.":poolsComplete?"Pools complete · "+poolsScored+" matches scored.":poolsScored+" of "+poolGames.length+" pool matches scored.")}</p>
    <div className="rh-actions">
      {!connected?.preparing&&poolsComplete&&<button type="button" className="es-primary" onClick={()=>setPoolStage("draw")}>Review knockout draw</button>}
      {!connected?.preparing&&!poolsComplete&&poolGames.length>0&&<button type="button" className="es-primary" onClick={()=>{
        const pending=poolGames.filter(g=>!played.has(g.id));
        commit({...lab,played:new Set([...lab.played,...pending.map(g=>g.id)])},"Pool matches simulated.");
      }}>Simulate remaining pool matches</button>}
    </div>
  </div>;
  const groupBoard=!!connected&&tab==="groups";
  const scheduleReview=connected&&tab==="schedule"&&review?.tab==="schedule"?compareCourtSlots(describeSlots(lab),describeSlots(review.next)):undefined;
  const clearGroupEdit=()=>{setEdit(null);setReview(null);setError("");setRoom(null);setAlternatives([]);};
  const runLabel=connected?.preparing?"Private planning":source?fixture.entryMode==="confirmed"?"Rehearsal · Confirmed players":"Rehearsal · Expected entries":"Rehearsal · Sample players";
  const counts=plural(fixture.participants,"player")+" · "+lab.draw.entries.size+" entries · "+plural(lab.draw.divisions.length,"division");
  const undoControl=<button className="es-secondary" type="button" disabled={savingSettings} onClick={undoLast}>Undo</button>;
  const rerun=<button className="es-back" type="button" disabled={savingSettings} onClick={()=>{
    if(!undo.length||window.confirm("Run again? Unsaved changes to this rehearsal will be lost.")){
      setOffer(undefined);setLab(null);setSource(undefined);setNotice("");setError("");clearGroupEdit();connected?.onCourtImpact(undefined);
    }
  }}>Change inputs and rerun</button>;
  const poolWorkspace=connected&&<section aria-label={current.format==="round-robin"?"Round robin standings":"Pool stage standings"} className="es-rehearsal-rosters">
      {groups.length>0?<EditGroups key={current.id} entries={current.entries} prefix="Group" poolIdPrefix="es-practice-pool-"
        heading={current.format==="round-robin"?"Round robin":"All pools"}
        onViewPool={index=>setPoolDetails({division:current.id,index})}
        standing={(id,index)=>{
          const group=groups[index],row=standings(group,played).find(row=>row.entry.id===id);
          const advances=group.games.every(game=>played.has(game.id))&&eligibleStandings(group,played).slice(0,group.qualify).some(row=>row.entry.id===id);
          return row&&row.played>0?<small>{row.wins} wins{group.scoring?" · "+row.leaguePoints+" pts":""}{advances&&<> · <span>Advances</span></>}</small>:null;
        }}
        cards={groups.map(group=>({advances:group.qualify,played:group.games.filter(match=>played.has(match.id)).length,total:group.games.length}))} groups={current.groups.map(group=>group.map(entry=>entry.id))}
        counts={rehearsalPoolCounts(current)} revision={undo.length} locked={groupEditLocked} busy={false} maxSize={16}
        scoring={current.leagueScoring} rankByWins={current.format==="round-robin"} team={current.unit==="teams"} planning
        legacyRule={current.matchFormats?"Total point difference across all games, then seed order.":current.poolPlan?"Head-to-head or the tied group, then a recorded draw.":"Point difference, then seed order."}
        fixtures={groups.flatMap(group=>group.games.flatMap(game=>game.a.type==="entry"&&game.b.type==="entry"?
          [{a:game.a.id,b:game.b.id,active:!!lab.started?.has(game.id),courts:0}]:[]))}
        onApply={async(groups,_basis,scoring)=>{
          const result=editRehearsalGroups(lab,current.id,groups,scoring);
          if("error" in result)return result.error;
          commit(result.state,"Pool settings applied to this private draw.");
          connected.onCourtImpact(compareCourtSlots(describeSlots(lab),describeSlots(result.state)));
        }}/> : null}
      {poolTable}
      {poolReceipt&&connected?.onReviewCourtImpact&&!edit&&<PoolChangeReceipt change={poolReceipt} practice onUndo={undoLast}
        onReview={connected.onReviewCourtImpact} onDismiss={()=>{setPoolReceipt(undefined);setNotice("");}}/>}
      {!poolReceipt&&notice&&!edit&&<div className="es-group-feedback" role="status">{notice}{undo.length>0&&<button className="es-secondary" type="button" onClick={undoLast}>Undo</button>}</div>}
      {error&&!edit&&!review&&<p className="es-error" role="alert">{error}</p>}
      {tab==="groups"&&<details className="es-practice-settings"><summary>Practice settings</summary>
        {!connected.preparing&&<button className="es-secondary" type="button" onClick={()=>{
          const n=nextRound(lab,current.id);
          if(n.count)commit(n.state,plural(n.count,"match")+" played. Pool standings updated.");
          else setNotice("No more matches to play in this division.");
        }}>Play next practice round</button>}
        <p>Practice changes don’t affect real entries, schedules or results.</p>
        {fixture.notes.length>0&&<ul>{fixture.notes.map(note=><li key={note}>{note}</li>)}</ul>}
        {source&&<button className="es-secondary" type="button" disabled={savingSettings} onClick={()=>{
          if(!undo.length||window.confirm("Run again? Unsaved practice changes will be lost.")){
            setOffer(undefined);setLab(null);setSource(undefined);setNotice("");setError("");clearGroupEdit();connected?.onCourtImpact(undefined);
          }
        }}>Change inputs and rerun</button>}
        {copies.length>0&&<label className="es-pool-picker">Saved rehearsal copies<select value="" onChange={e=>{
          const copy=copies[Number(e.target.value)];if(copy)commit(copy.lab,"Opened "+copy.name+".");
        }}><option value="" disabled>Choose a copy</option>{copies.map((c,i)=><option key={i} value={i}>{c.name}</option>)}</select></label>}
      </details>}
      {(edit?.kind==="entrant"||review?.tab==="groups")&&<WorkspacePanel title={review?.title??"Move or swap a pair"} onClose={clearGroupEdit}>
        {error&&<p className="es-error" role="alert">{error}</p>}
        {review?.tab==="groups"?<><p>{review.details}</p><p>This will recheck the practice court plan. No real assignments will change.</p><div className="rh-actions">
          <button className="es-primary" type="button" onClick={()=>commit(review.next,review.title+". Practice updated.")}>Apply change</button>
          {review.copy&&<button className="es-secondary" type="button" onClick={()=>{
            setCopies(xs=>[...xs.slice(-3),{name:"Before the change "+(xs.length+1),lab}]);
            commit(review.next,"Change applied. The earlier rehearsal remains in Saved rehearsal copies.");
          }}>Try this in a copy</button>}
          <button className="es-secondary" type="button" onClick={()=>setReview(null)}>Back to selection</button>
        </div></>:edit?.kind==="entrant"&&<GroupEditor key={edit.entry.id} entry={edit.entry} origin={edit.group} groups={groups} initialTarget={edit.target} kept={lab.keptGroups} onMove={changeGroup}/>}
      </WorkspacePanel>}
     </section>;
  return <section className={"es-rehearsal"+(groupBoard?" es-rehearsal-rosters":"")}>
    {connected?.preparing&&lab.draw.divisions.length>1&&<label className="es-preview-division">
      Preview division <select value={current.id} onChange={e=>setDivision(e.target.value)}>
        {lab.draw.divisions.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
    </label>}
    {scorePanel}{formatPanel}{(tab==="schedule"||tab==="draws")&&standingsAction}
    {connected&&!groupBoard&&tab!=="schedule"&&<RehearsalHeading title={tab==="draws"?"Draw preview":"Courts"} label={runLabel} headingRef={toolsHeading}>
      {undo.length>0&&undoControl}
      <button className="es-back" type="button" aria-expanded={settingsOpen} onClick={()=>showSettings(v=>!v)}>Try a change</button>
      <details className="es-rehearsal-run-details"><summary>Run details</summary>
        <div><p>{counts}</p><p>Nothing here changes real entries, matches or results.</p>
          {fixture.notes.length>0&&<ul>{fixture.notes.map(note=><li key={note}>{note}</li>)}</ul>}
          {source&&rerun}
        </div>
      </details>
    </RehearsalHeading>}
    {!connected&&<RehearsalHeading title={fixture.name} label={runLabel} summary={counts}>
      <button className="es-back" type="button" disabled={savingSettings} onClick={exit}>Back to Event Studio</button>
      {undo.length>0&&undoControl}
    </RehearsalHeading>}
    {!connected&&taskBar}
    {source&&!showTools&&(!connected||tab==="schedule")&&<>
      <RehearsalProgress step={step}/>
      <section className="rh-panel rh-draft-overview" aria-labelledby="rh-guide-heading">
        <div className="rh-guide-intro">
          <p className="es-kicker">Step {step} of 4 · {source.plan.name}</p>
          <h2 tabIndex={-1} ref={guideHeading} id="rh-guide-heading">{step===2?
            blockedDraws.length?"Some knockout draws still need setup":missing||hard.length||locksWithIssues?"Doesn’t fit yet":maybe.length||fixture.entryMode==="confirmed"&&lab.draw.divisions.some(d=>d.entries.length<2)?"Fits in this run, with things to check":`Fits in ${fixture.days.length} ${fixture.days.length===1?"day":"days"}`:
            step===3?"Check what needs attention":"Choose settings to keep"}</h2>
        </div>
        {step!==4&&<ul className="rh-guide-counts" aria-label="Schedule check">
          <li><strong>{missing.toLocaleString("en-GB")}</strong> {missing===1?"match slot":"match slots"} waiting for court time</li>
          <li><strong>{hard.length.toLocaleString("en-GB")}</strong> {hard.length===1?"clash":"clashes"} in this run</li>
          <li><strong>{maybe.length.toLocaleString("en-GB")}</strong> possible if players advance</li>
          {locksWithIssues>0&&<li><strong>{locksWithIssues.toLocaleString("en-GB")}</strong> {locksWithIssues===1?"kept time to check":"kept times to check"}</li>}
        </ul>}
        {step===2&&<>
          <p>{fixture.days.map(dayLabel).join(", ")} · {plural(lab.settings.courtCount,"court")} · {source.event.draft.timezone}</p>
          <p>{fixture.entryMode==="confirmed"?"Uses a snapshot of confirmed entries. Scores and who advances are simulated.":"Uses expected entries and fictional players. This checks court time, not real player clashes."}</p>
          {!!blockedDraws.length&&<p className="rh-attention">{blockedDraws.map(d=>d.name).join(", ")} · Knockout matches are not included until there is a valid draw.</p>}
          {!showTools&&feedback}
          <div className="rh-actions">
            <button type="button" className="es-primary" onClick={()=>goToStep(remaining?3:4)}>{remaining?"Check the first issue":"Review settings to save"}</button>
            {!!(lab.draw.divisions.find(d=>d.poolPlan?.issue)??lab.draw.divisions.find(d=>d.format==="pools"&&d.groups.length))&&<button type="button" className="es-secondary" onClick={()=>{
              const drawDivision=blockedDraws[0]??lab.draw.divisions.find(d=>d.format==="pools"&&d.groups.length);
              if(drawDivision)setDivision(drawDivision.id);
              changeTab("draws");openTools();
            }}>Review knockout setup</button>}
            {remaining>0&&<button type="button" className="es-back" onClick={()=>goToStep(4)}>Go to draft settings</button>}
          </div>
        </>}
        {step===3&&<>
          {nextIssue?<div className="rh-panel rh-guide-issue">
            <IssueDescription lab={lab} issue={nextIssue}/>
            <div className="rh-actions">
              {"unplaced" in nextIssue&&lab.schedule.slots.get(nextIssue.unplaced.id)?.pinned?
                <button type="button" className="es-primary" onClick={()=>{
                  changeTab("schedule");setDay(lab.schedule.slots.get(nextIssue.unplaced.id)?.day??0);
                  const game=lab.draw.byId.get(nextIssue.unplaced.game);
                  if(game)setDivision(game.division);
                  openTools();
                }}>Open court schedule</button>:
                <button type="button" className="es-primary" onClick={()=>previewIssue(nextIssue)}>Find a checked fix</button>}
              <button type="button" className="es-secondary" onClick={()=>{setSkipped(previous=>new Set(previous).add(guideIssueKey(nextIssue)));setReview(null);setError("");focusEdit(guideHeading.current);}}>Check another issue</button>
            </div>
          </div>:<p>{remaining?"You’ve reached the end of this pass. Skipped issues are still counted above.":"No unresolved schedule issues in this run."}</p>}
          {remaining>0&&<div className="rh-actions">
            <button type="button" className="es-secondary" onClick={()=>setSelectedIssues(x=>!x)} aria-expanded={selectedIssues}>{selectedIssues?"Hide all issues":"See all issues"}</button>
            <button type="button" className="es-secondary" onClick={()=>openTools(true)}>Try different court hours</button>
            {skipped.size>0&&<button type="button" className="es-back" onClick={()=>{setSkipped(new Set());setReview(null);setError("");focusEdit(guideHeading.current);}}>Start issue review again</button>}
          </div>}
          {selectedIssues&&remaining>0&&<IssueList lab={lab} issues={issues} hard={hard} possible={maybe} preview={previewIssue}/>}
          {guidePreview&&preview}
          {(!showTools||guidedFeedback)&&feedback}
          <div className="rh-actions rh-guide-nav">
            <button type="button" className="es-back" onClick={()=>goToStep(2)}>Back to results</button>
            <button type="button" className={nextIssue?"es-back":"es-primary"} onClick={()=>goToStep(4)}>Review settings to save</button>
          </div>
        </>}
        {step===4&&<>
          {remaining>0&&<p className="rh-attention">{plural(remaining,"issue")} still {remaining===1?"needs":"need"} checking in this run. Saving settings doesn’t clear {remaining===1?"it":"them"}.</p>}
          {!settingsSaved&&<form className="rh-panel rh-save-draft" onSubmit={e=>void saveToDraft(e)}>
            <p>These replace the selected settings in {source.plan.name}. Match moves, practice draws, entries and scores stay in rehearsal.</p>
            <label className="rh-check"><input name="courts" type="checkbox" defaultChecked/> Courts, hours and reservations</label>
            <p>Open court windows: {source.plan.windows.length} → {lab.settings.windows?.filter(w=>w.court<=lab.settings.courtCount&&!lab.settings.blocks.some(b=>b.day===w.day&&b.court===w.court&&b.start===0&&b.end===1440)).length??0}. Reservations: {source.plan.bookings.length} → {lab.settings.blocks.filter(b=>!(b.start===0&&b.end===1440)).length}.</p>
            <label className="rh-check"><input name="windows" type="checkbox" defaultChecked/> Division scheduling windows</label>
            <p>{Object.keys(lab.settings.divisionWindows??{}).length} division windows in this rehearsal.</p>
            <label className="rh-check"><input name="timing" type="checkbox" defaultChecked/> Default match length and rest time</label>
            <p>{source.plan.timing?source.plan.timing.minutes+" min match / "+source.plan.timing.rest+" min rest":"No rehearsal defaults saved"} → {lab.settings.minutes} min match / {lab.settings.rest} min rest.</p>
            <p>Nothing is published and nobody is notified.</p>
            <button type="submit" className="es-primary" disabled={savingSettings}>{savingSettings?"Saving…":"Save to draft only"}</button>
          </form>}
          {feedback}
          {settingsSaved&&<p className="rh-feedback" role="status">Selected settings saved to Schedule in your tournament draft. Nothing went live.</p>}
          <div className="rh-actions rh-guide-nav">
            <button type="button" className="es-back" disabled={savingSettings} onClick={()=>goToStep(2)}>Back to results</button>
            {remaining>0&&<button type="button" className="es-secondary" disabled={savingSettings} onClick={()=>goToStep(3)}>Back to issue review</button>}
            {settingsSaved&&<button type="button" className="es-secondary" onClick={()=>{setSavedLab(null);focusEdit(guideHeading.current);}}>Choose more settings</button>}
            {settingsSaved&&<button type="button" className="es-primary" onClick={onClose}>{connected?"Return to Prepare":"Back to tournament"}</button>}
          </div>
        </>}
      </section>
    </>}
    {!connected&&<p className="rh-note">Changes stay in rehearsal. Nothing here publishes, changes entries or awards points.</p>}
    {!connected&&!!fixture.notes.length&&<details className="rh-panel"><summary>{source?"What this run uses":"Sample limits"}</summary><ul>{fixture.notes.map(note=><li key={note}>{note}</li>)}</ul></details>}
    {!source&&feedback}
    {!groupBoard&&!guidePreview&&(!connected||!review?.tab||review.tab===tab)&&!(connected&&tab==="schedule"&&review?.tab==="schedule")&&preview}
    {offer&&connected&&tab==="schedule"&&<aside className="es-connected-help"><h2>Try this on the real court board?</h2>
      <p>{offer.court} · {clock(offer.start)}. Live will check for an exact match and recheck the court and rest time. Nothing has been applied.</p>
      <button className="es-primary" type="button" onClick={()=>{connected.onProposal(offer);connected.onReviewLive();}}>Review in Live</button>
    </aside>}
    {source&&!connected&&<div className="rh-actions">
      <button className="es-secondary" type="button" aria-expanded={showTools} aria-controls="rh-optional-tools" onClick={()=>{if(showTools){setShowTools(false);setStep(2);setEdit(null);setReview(null);}else openTools();}}>
        {showTools?"Back to rehearsal summary":connected?"Back to court board":"Open rehearsal tools"}
      </button>
      {!connected&&rerun}
    </div>}
    <div className="rh-optional-tools" id={source?"rh-optional-tools":undefined} hidden={!!source&&!showTools&&(!connected||tab==="schedule")}>
    {!connected&&(!source||localViews)&&<h2 className="rh-tools-heading" tabIndex={-1} ref={toolsHeading}>{settingsOpen?"Rehearsal tools and settings":tab==="schedule"?"Court schedule":tab==="groups"?"Groups":"Draws"}</h2>}
    {!groupBoard&&source&&showTools&&!(connected&&tab==="draws"&&showKnockoutControls)&&feedback}
    {(!source||localViews)&&<>
    {!groupBoard&&<div className={"rh-toolbar rh-tools"+(connected?" es-compact-tools":"")}>
      {!connected&&<label>Division<select value={current.id} onChange={e=>{
        const value=e.target.value;setDivision(value);setError("");setEdit(null);setReview(null);
        if(!activeSlots.some(s=>s.day===day&&lab.draw.byId.get(s.game)?.division===value)){
          const first=activeSlots.find(s=>lab.draw.byId.get(s.game)?.division===value);if(first)setDay(first.day);
        }
      }}>{lab.draw.divisions.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
      {!connected?.preparing&&!(connected&&tab==="schedule")&&!(tab==="draws"&&showKnockoutControls)&&<div className="rh-actions"><button className="es-primary" type="button" onClick={()=>{
        const n=nextRound(lab,current.id);
        if(!n.count){setNotice("No more matches to play in this division.");return;}
        commit(n.state,plural(n.count,"match")+" played in "+current.name+".");
      }}>Play next round</button>
      <button className="es-secondary" type="button" onClick={()=>{const next=runAll(lab);commit(next,unlockedPools?"Available matches played. Open Draws to lock any remaining pool draws.":"Rehearsal finished. See who advanced in Draws.");}}>{unlockedPools?"Run available matches":"Run whole tournament"}</button>
      {awaitingDraw&&connected&&<button className="es-primary" type="button" onClick={reviewKnockout}>Pools complete · Review and lock knockout</button>}
      {played.size>0&&<button className="es-back" type="button" onClick={()=>commit(replay(lab),"Unlocked results reset. Locked pool standings stay in place.")}>Replay results</button>}</div>}
    </div>}
    {!connected&&<p className="rh-note">{plural(played.size,"result")} played. Simulated games use a repeatable result pattern.</p>}
    {!groupBoard&&(!connected||copies.length>0)&&<div className="rh-actions">{!connected&&<button className="es-secondary" type="button" aria-expanded={assistantOpen} onClick={()=>showAssistant(!assistantOpen)}>Ask Newton</button>}
      {!connected&&<button className="es-secondary" type="button" aria-expanded={settingsOpen} onClick={()=>showSettings(v=>!v)}>Try a change</button>}
      {copies.length>0&&<label>Saved rehearsal copies<select value="" onChange={e=>{
        const copy=copies[Number(e.target.value)];
        if(copy)commit(copy.lab,"Opened "+copy.name+".");
      }}><option value="" disabled>Choose a copy</option>{copies.map((c,i)=><option key={i} value={i}>{c.name}</option>)}</select></label>}</div>}
    {assistantOpen&&connected&&remaining>0&&<aside className="es-connected-help"><h2>Check a court issue</h2>
      <p>Newton can preview a checked fix without moving the real tournament.</p>
      <button className="es-secondary" type="button" onClick={()=>{const issue=nextGuideIssue(hard,issues,maybe,new Set());
        if(issue)previewIssue(issue);}}>Preview the next fix</button></aside>}
    {assistantOpen&&<form className="rh-panel rh-inputs" onSubmit={e=>void askNewton(e)}>
      <div><h2>Ask Newton</h2><p>Ask for one scheduling change at a time. Newton proposes the change, and the schedule checks it.</p></div>
      <label>What should change?<input name="newton" required maxLength={180} placeholder="Move Group B to 1 pm"/></label>
      <button className="es-primary" type="submit" disabled={asking}>{asking?"Checking…":"Check my request"}</button>
      <p>Try “Keep Seniors Doubles on Saturday” or “Move Group B after lunch”. The selected division is {current.name}. If Newton needs AI to interpret your request, it sends only your text and rehearsal labels, not player records or scores.</p>
    </form>}
    {settingsOpen&&<SettingsPanel key={current.id+":"+day} lab={lab} division={current} day={day} propose={proposeSchedule} onUpset={()=>{const next=forceUpset(lab,current.id);if(next)proposeSchedule(next,"Try an upset in the next round");else setError("No new match is ready for an upset in this division.");}}
      onWithdraw={entry=>{const next=withdraw(lab,entry);if(next)proposeSchedule(next,"Rehearse a withdrawal");else setError("Replay from the start before adding a withdrawal.");}}/>}
    {groupBoard&&poolWorkspace}
    {connected&&tab==="schedule"&&(edit?.kind==="slot"||!guidePreview&&review?.tab==="schedule")&&<WorkspacePanel title={review?.title??"Move match"} onClose={clearGroupEdit}>
      {review?.tab==="schedule"?<>
        {!!scheduleReview?.changes.length&&<div className="es-court-change-review">
          <ul>{scheduleReview.changes.map((line,i)=><li key={i}>{line}</li>)}</ul>
          {scheduleReview.total>scheduleReview.changes.length&&<p>{scheduleReview.total-scheduleReview.changes.length} more court slots will change.</p>}
        </div>}
        {preview}
      </>:<>
        {error&&<p className="es-error" role="alert">{error}</p>}
        {edit?.kind==="slot"&&<SlotEditor key={edit.ids.join(",")} fixture={fixture} settings={lab.settings} schedule={lab.schedule} ids={edit.ids} target={edit.target} name={edit.name} onMove={(ids,target)=>move(ids,target,false,true)} alternatives={alternatives}/>}
        {room&&<button className="es-secondary" type="button" onClick={()=>{setEdit(null);setReview(room);setError("");}}>Preview making room</button>}
      </>}
    </WorkspacePanel>}
    {edit&&!groupBoard&&!(connected&&edit.kind==="slot")&&(!connected||(edit.kind==="slot"?tab==="schedule":edit.kind==="entrant"?tab==="groups":tab==="draws"))&&<div className="rh-panel rh-review" tabIndex={-1} ref={focusEdit}>
      {edit.kind==="entrant"&&<GroupEditor key={edit.entry.id} entry={edit.entry} origin={edit.group} groups={groups} initialTarget={edit.target} kept={lab.keptGroups} onMove={changeGroup}/>}
      {edit.kind==="lineup"&&<LineupEditor fixture={fixture} division={current} onSwap={(team,a,b)=>askDrawEdit(changeTeamLineup(lab,current.id,team.id,a,b),
        "Change "+team.name+"’s lineup",playerLabel(fixture,team.players[a])+" and "+playerLabel(fixture,team.players[b])+" will swap places.",current,"draws")}/>}
      {edit.kind==="seeds"&&<SeedEditor key={edit.entry?.id??"seed"} division={current} entry={edit.entry} onSwap={seedSwap}/>}
      {edit.kind==="slot"&&<SlotEditor key={edit.ids.join(",")} fixture={fixture} settings={lab.settings} schedule={lab.schedule} ids={edit.ids} target={edit.target} name={edit.name} onMove={move} alternatives={alternatives}/>}
      {edit.kind==="slot"&&room&&<button className="es-secondary" type="button" onClick={()=>{setEdit(null);setReview(room);setError("");}}>Preview making room</button>}
      <button className="es-back" type="button" onClick={()=>{setEdit(null);setError("");setRoom(null);setAlternatives([]);}}>Close editor</button>
    </div>}
    {tab==="groups"&&!connected&&poolTable}
    {tab==="draws"&&current.format!=="pools"&&(current.format==="round-robin"&&connected?poolWorkspace:<>{knockoutControls}{ladder}</>)}
    {tab==="draws"&&current.format==="pools"&&<PoolDrawBuilder key={current.id} stageView={connected?poolStage:undefined} onStageView={connected?setPoolStage:undefined} lockAboveBracket={showKnockoutControls} lab={lab} division={current} groups={groups} played={played}
      onStart={()=>previewPool(startPoolBuilder(lab,current.id),"Open pool draw builder","This starts a private knockout preview.")}
      poolTable={connected?poolWorkspace:poolTable} poolActions={connected?poolActions:undefined}
      knockoutContent={connected?<>{knockoutControls}{ladder}</>:undefined}
      onUpdate={(settings,count,seats,reseed)=>previewPool(updatePoolDraw(lab,current.id,settings,count,seats,reseed),
        "Apply pool draw settings","Changing draw rules starts a fresh rehearsal of this division. The knockout is recalculated.")}
      onLock={lockKnockout}
      onWithdraw={entry=>previewPool(rehearsePoolWithdrawal(lab,current.id,entry),"Rehearse a withdrawal",
        current.poolPlan?.certified?"The bracket stays put. The relevant knockout match becomes a walkover.":"Only this rehearsal is changed. The pool standings and eligible qualifiers are checked again.")}/>}
    {tab==="draws"&&<details open={!connected&&current.format!=="pools"||undefined} className="rh-draw-details"><summary>Match list and draw tools</summary><DrawPanel key={current.id} lab={lab} division={current} played={played} onSeed={entry=>setEdit({kind:"seeds",entry})} onLineup={()=>setEdit({kind:"lineup"})} onSeedDrop={(e,target)=>{const id=readDrag(e,"seed");if(id&&id!==target.id)seedSwap(id,target.id);}}
      onTimes={(games,label)=>{setTab("schedule");openMove(games.flatMap(m=>Array.from({length:gameLines(m)},(_,i)=>slotId(m,i))),label);}}/></details>}
    {tab==="schedule"&&<SchedulePanel courtNavigation={source?navigation:undefined} courtIds={source?.plan.courts.map(c=>c.id)} scoreAction={connected?scoreAction:undefined} allCourts={connected?.allCourts} onAllCourts={connected?.onAllCourts} connected={!!connected} lab={lab} day={day} division={current} played={played} slots={activeSlots} setDay={setDay} slotCount={slotCount}
      hard={hard} possible={maybe} missing={missing} locksWithIssues={locksWithIssues} onMove={openMove} onKeep={keep} onApplyDelay={commit} onDelay={s=>{
        const settings={...lab.settings,extraMinutes:{...lab.settings.extraMinutes,[s.id]:(lab.settings.extraMinutes?.[s.id]??0)+15}};
        proposeSchedule(replaceSettings(lab,settings),"Rehearse this match finishing 15 minutes late");
      }} onDrop={dropMatch}/>}
    {connected&&source&&showTools&&!connected.preparing&&tab==="schedule"&&<details className="es-rehearsal-inline-details"><summary>{ct("Keep settings in the private court plan")}</summary>
      <p>{ct("Only the settings you choose are copied. Practice matches, draw positions and scores stay here.")}</p>
      {!connected.canKeepPlan?<p>{ct("Save your current court plan in Prepare before replacing its settings.")}</p>:
      <form onSubmit={e=>void saveToDraft(e)} className="es-fields">
        <label className="rh-check"><input type="checkbox" name="courts"/>{ct("Court hours and reservations")}</label>
        <label className="rh-check"><input type="checkbox" name="windows"/>{ct("Division court windows")}</label>
        <label className="rh-check"><input type="checkbox" name="timing"/>{ct("Timing and rest defaults")}</label>
        <button className="es-secondary" disabled={savingSettings} type="submit">{savingSettings?ct("Saving…"):ct("Save selected settings")}</button>
        {settingsSaved&&<p role="status">{ct("Selected settings saved to the private plan.")}</p>}
      </form>}
    </details>}
    {tab==="schedule"&&source&&connected&&<div className="rh-actions">
      <button className="es-secondary" type="button" onClick={onOpenSchedule}>{ct("Edit court hours or timing")}</button>
      {undo.length>0&&undoControl}
      <details className="rh-schedule-diagnostics"><summary>{ct("Adjust settings")}</summary>
        {rerun}
        <button className="es-back" type="button" aria-expanded={settingsOpen} onClick={()=>showSettings(v=>!v)}>{settingsOpen?ct("Hide rehearsal settings"):ct("Try a court change")}</button>
      </details>
    </div>}
    </>}
    </div>
  </section>;
}

function IssueDescription({lab,issue}:{lab:Rehearsal;issue:IssueTarget}){
  const name=(id:string)=>{const game=lab.draw.byId.get(id);return (lab.draw.divisions.find(d=>d.id===game?.division)?.name??"Division")+" · Match "+game?.number;};
  const when=(s:Slot)=>dayLabel(lab.fixture.days[s.day])+" at "+clock(s.start)+" on "+(lab.fixture.courts[s.court-1]?.name??"Court "+s.court);
  if("unplaced" in issue){
    const {unplaced}=issue,slot=lab.schedule.slots.get(unplaced.id);
    return <><h3>{slot?"Kept time needs attention":"No court time yet"}</h3>
      <p>{name(unplaced.game)}{slot?" · "+when(slot):""}. {unplaced.reason}</p></>;
  }
  const {conflict:c}=issue,possible=c.kind==="possible";
  return <><h3>{playerLabel(lab.fixture,c.player)} {possible?"could have a clash":c.rest?"needs more rest":"is booked twice"}</h3>
    <p>{name(c.a.game)} ({when(c.a)}) and {name(c.b.game)} ({when(c.b)}).</p>
    {possible&&<p>This depends on who advances. It may not happen on the day.</p>}</>;
}

function IssueList({lab,issues,hard,possible,preview}:{lab:Rehearsal;issues:Schedule["unplaced"];
  hard:Attention;possible:Attention;preview:(issue:IssueTarget)=>void}){
  const [more,setMore]=useState(6);
  return <div className="rh-issue-cards">
    {!issues.length&&!hard.length&&!possible.length&&<p>No issues found for this rehearsal.</p>}
    {hard.slice(0,more).map(c=><article className="rh-card" key={guideIssueKey({conflict:c})}>
      <IssueDescription lab={lab} issue={{conflict:c}}/>
      <button type="button" className="es-secondary" onClick={()=>preview({conflict:c})}>Find checked fix</button>
    </article>)}
    {issues.slice(0,more).map(u=><article className="rh-card" key={u.id}>
      <IssueDescription lab={lab} issue={{unplaced:u}}/>
      {lab.schedule.slots.get(u.id)?.pinned?<p>Review this kept time in Schedule to move it yourself.</p>:
        <button type="button" className="es-secondary" onClick={()=>preview({unplaced:u})}>Find checked fix</button>}
    </article>)}
    {possible.length>0&&<details><summary>Possible if players advance ({possible.length})</summary>
      {possible.slice(0,more).map(c=><article className="rh-card" key={guideIssueKey({conflict:c})}>
        <IssueDescription lab={lab} issue={{conflict:c}}/>
        <button type="button" className="es-secondary" onClick={()=>preview({conflict:c})}>Find checked fix</button>
      </article>)}</details>}
    {Math.max(hard.length,issues.length,possible.length)>more&&<button type="button" className="es-secondary" onClick={()=>setMore(n=>n+6)}>Show more issues</button>}
  </div>;
}
function GroupEditor({entry,origin,groups,initialTarget,kept,onMove}:{entry:Entry;origin:number;groups:Group[];initialTarget?:number;kept:Set<string>;onMove:(entry:Entry,to:number,swap?:string)=>void}) {
  const [to,setTo]=useState(initialTarget??-1);
  const target=groups[to];
  const needsSwap=(groups[origin]?.entries.length??0)<=2||(target?.entries.length??0)>=16;
  return <form className="rh-inputs" onSubmit={e=>{
    e.preventDefault();if(!target)return;
    const swap=String(new FormData(e.currentTarget).get("swap")??"");
    onMove(entry,to,swap||undefined);
  }}><div><h2>Move {entry.name}</h2><p>Change groups, or swap places with an entry to keep both groups the same size.</p></div>
    <label>Move to<select value={to} onChange={e=>setTo(Number(e.target.value))} required><option value={-1} disabled>Choose a group</option>{groups.map((g,i)=>i!==origin&&!kept.has(g.id)&&<option value={i} key={g.id}>{g.name} · {g.entries.length} entries</option>)}</select></label>
    {target&&<label>{needsSwap?"Choose who to swap with":"Swap with someone (optional)"}<select key={to} name="swap" required={needsSwap}><option value="">{needsSwap?"Choose an entry":"Move without swapping"}</option>{target.entries.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>}
    <button className="es-primary" type="submit" disabled={!target}>Review group change</button>
  </form>;
}
function SeedEditor({division,entry,onSwap}:{division:Division;entry?:Entry;onSwap:(a:string,b:string)=>void}) {
  const entries=[...division.entries].sort((a,b)=>a.seed-b.seed);
  return <form className="rh-inputs" onSubmit={e=>{
    e.preventDefault();const fields=new FormData(e.currentTarget);
    onSwap(String(fields.get("first")),String(fields.get("second")));
  }}><div><h2>Swap seed positions</h2><p>Change where two eligible entries begin. Players who advance still follow the draw rules.</p></div>
    {["first","second"].map((name,i)=><label key={name}>{i?"Swap with":"Entry"}<select name={name} required defaultValue={!i?entry?.id??"":"."}><option value="">Choose an entry</option>{entries.map(e=><option key={e.id} value={e.id}>{e.seed} · {e.name}</option>)}</select></label>)}
    <button className="es-primary" type="submit">Review seed swap</button>
  </form>;
}
function LineupEditor({fixture,division,onSwap}:{fixture:Fixture;division:Division;onSwap:(team:Entry,a:number,b:number)=>void}) {
  const [id,setId]=useState(division.entries[0]?.id??"");
  const team=division.entries.find(x=>x.id===id);
  return <form className="rh-inputs" onSubmit={e=>{
    e.preventDefault();const data=new FormData(e.currentTarget);
    if(team)onSwap(team,Number(data.get("a")),Number(data.get("b")));
  }}><div><h2>Change a team lineup</h2><p>Each tie has three doubles matches. Swap players between lines, or bring in a reserve.</p></div>
    <label>Team<select value={id} onChange={e=>setId(e.target.value)}>{division.entries.map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
    {team&&["a","b"].map((key,i)=><label key={id+key}>{i?"Swap with":"Player"}<select name={key} defaultValue="" required><option value="">Choose a player</option>
      {team.players.map((p,n)=><option value={n} key={p}>{playerLabel(fixture,p)} · {n<6?"Line "+(Math.floor(n/2)+1):"Reserve"}</option>)}</select></label>)}
    <button className="es-primary" type="submit">Review lineup change</button>
  </form>;
}
function SlotEditor({fixture,settings,schedule,ids,target,name,onMove,alternatives}:{fixture:Fixture;settings:Settings;schedule:Schedule;ids:string[];target?:Picked;name:string;onMove:(ids:string[],target:Picked)=>void;alternatives:Picked[]}) {
  const first=ids.map(id=>schedule.slots.get(id)).filter((s):s is Slot=>!!s).sort((a,b)=>absolute(a)-absolute(b))[0];
  const group=ids.length>1;
  return <form className="rh-inputs" onSubmit={e=>{
    e.preventDefault();const data=new FormData(e.currentTarget);
    const court=Number(data.get("court")),start=minute(String(data.get("time")));
    if(Number.isFinite(start))onMove(ids,{day:Number(data.get("day")),court:court||undefined,start});
  }}><div><h2>Move {name}</h2><p>{group?"Choose a new start for the whole selection. The gaps between its matches stay the same.":"Pick a new court and time. Other matches stay where they are."}</p></div>
    {alternatives.length>0&&<div className="rh-actions rh-checked-times"><strong>Checked times</strong>{alternatives.map(a=><button key={[a.day,a.court,a.start].join(":")} className="es-secondary" type="button" onClick={()=>onMove(ids,a)}>{dayLabel(fixture.days[a.day])} · {clock(a.start)}{a.court?" · "+fixture.courts[a.court-1]?.name:""}</button>)}</div>}
    <label>Day<select name="day" defaultValue={target?.day??first?.day??0}>{fixture.days.map((d,i)=><option value={i} key={d}>{dayLabel(d)}</option>)}</select></label>
    <label>Court<select name="court" defaultValue={group?0:target?.court??first?.court??1}>{group&&<option value={0}>Keep current courts</option>}{fixture.courts.slice(0,settings.courtCount).map(c=><option key={c.id} value={c.id}>{c.name} · {c.venue}</option>)}</select></label>
    <label>Start time<TimeSelect name="time" defaultValue={clock(target?.start??first?.start??settings.opening)} required/></label>
    <button className="es-primary" type="submit">Check and move</button>

  </form>;
}

function GroupsPanel({groups,played,onEntrant,onDrop,onTimes,keptGroups,onKeepGroup,locked,compact=false,connected=false,format,onReviewCourtImpact,moved,players,onGroupCount,detailsOnly}:{detailsOnly?:{index?:number;close:()=>void};onGroupCount?:(count:number)=>void;players:(entry:Entry)=>string[];moved?:string[];compact?:boolean;onReviewCourtImpact?:()=>void;connected?:boolean;format?:Division["format"];groups:Group[];played:Map<string,Result>;keptGroups:Set<string>;locked:boolean;onKeepGroup:(g:Group)=>void;onEntrant:(entry:Entry,i:number)=>void;onDrop:(e:DragEvent,i:number,swap?:string)=>void;onTimes:(g:Group)=>void}) {
  const [page,setPage]=useState(0);
  const [pool,setPool]=useState(0);
  const [allPools,setAllPools]=useState(false);
  const [poolFocus,setPoolFocus]=useState("");
  const guided=useContext(GuidedStudioContext)&&connected;
  const [editing,setEditing]=useState(false);
  const maxPools=Math.floor(groups.reduce((sum,group)=>sum+group.entries.length,0)/3);
  const canChangeCount=!!onGroupCount&&!locked&&maxPools>1&&!groups.some(group=>keptGroups.has(group.id));
  const canEdit=!locked&&(canChangeCount||groups.filter(g=>!keptGroups.has(g.id)).length>1);
  const editOverview=!guided||canEdit&&editing;
  const poolLabels=groups.map(g=>g.name);
  const current=Math.min(detailsOnly?.index??(connected&&poolFocus?Number(poolFocus):pool),Math.max(0,groups.length-1)), group=groups[current];
  let detail:ReactNode=null;
  if(group&&(detailsOnly?detailsOnly.index!==undefined:connected?poolFocus!=="":compact&&!allPools)){
    const rows=standings(group,played), complete=group.games.every(g=>played.has(g.id)), kept=keptGroups.has(group.id);
    const advances=new Set(eligibleStandings(group,played).slice(0,group.qualify).map(r=>r.entry.id));
    detail=<section className={connected?"es-pool-board":"rh-panel rh-pool-table"}>
      <div className="rh-toolbar">{!connected&&<h3>Pool standings</h3>}{!connected&&<label>Pool<select value={current} onChange={e=>setPool(Number(e.target.value))}>
        {groups.map((g,i)=><option key={g.id} value={i}>{g.name} · {g.entries.length} entries</option>)}</select></label>}
        {!connected&&groups.length>1&&<button type="button" className="es-secondary" onClick={()=>setAllPools(true)}>Compare pools</button>}</div>
      <p>{group.entries.length} entries · {group.games.length} matches{group.qualify?" · "+group.qualify+" advance":""}{locked?" · Locked":""}</p>
      <LeagueTable rows={rows} scoring={group.scoring} title={group.name+" standings"} complete={complete} advances={advances} ineligible={group.ineligible}
        action={detailsOnly?undefined:row=><div className="rh-pair-move">
          {!locked&&!kept&&<span className="rh-drag-label" aria-hidden="true" draggable onDragStart={e=>startDrag(e,"entrant",row.entry.id)}>⋮⋮ Drag</span>}
          {(!connected||groups.length>1)&&<button type="button" className="es-secondary" disabled={locked||kept} onClick={()=>onEntrant(row.entry,current)} aria-label={"Move "+row.entry.name}>Move</button>}
        </div>}
        drag={detailsOnly?undefined:row=>({draggable:!locked&&!kept,className:"rh-pool-entry",onDragStart:e=>startDrag(e,"entrant",row.entry.id)})}/>
      {!detailsOnly&&!locked&&groups.length>1&&<div className="rh-pool-targets" aria-label="Drop an entry into a different pool">
        <p>Use <strong>Move</strong> in the table, or use the drag handle to drop the entry onto another pool below.</p>
        <div className="rh-actions">{groups.slice(Math.floor(current/8)*8,Math.floor(current/8)*8+8).map((g,j)=>{
          const i=Math.floor(current/8)*8+j;
          return <button type="button" key={g.id} className="es-secondary" disabled={keptGroups.has(g.id)}
            onClick={()=>(connected?setPoolFocus(String(i)):setPool(i))} aria-pressed={i===current} onDragOver={keptGroups.has(g.id)?undefined:e=>markDrop(e,"entrant")} onDragLeave={clearDrop}
            onDrop={keptGroups.has(g.id)?undefined:e=>{delete e.currentTarget.dataset.dropReady;onDrop(e,i);}}>{g.name}</button>;
        })}</div>
      </div>}
      <details><summary>Pool matches and controls</summary><ul className="rh-matches">{group.games.map(m=>{const result=played.get(m.id);return <li key={m.id}>
        <strong>Match {m.number} · Round {m.round}</strong>{result?<MatchWinner name={result.winner.name}/>:<small>Not played</small>}</li>;})}</ul>
        <div className="rh-actions"><button type="button" className="es-secondary" onClick={()=>onTimes(group)}>Move pool match times</button>
          {!locked&&<button type="button" className="es-secondary" onClick={()=>onKeepGroup(group)}>{kept?"Allow pool edits":"Keep this pool"}</button>}
        </div></details>
    </section>;
    if(!connected)return detail;
  }
  if(detailsOnly)return detail&&group?<WorkspacePanel title={group.name} onClose={detailsOnly.close}>
    {detail}
    {onReviewCourtImpact&&<button className="es-secondary" type="button" onClick={onReviewCourtImpact}>Review court impact</button>}
  </WorkspacePanel>:null;
  const n=8;
  return <section className={connected?"es-pool-board":"rh-panel"}><div className="rh-toolbar"><h2>{connected?(format==="round-robin"?"One round-robin group":"All pools"):"Groups"}</h2>{connected&&groups.length>0&&<PoolPicker pools={poolLabels} selected={poolFocus} onSelect={setPoolFocus}/>} {guided&&canEdit&&<button type="button" className="es-secondary es-pool-edit" aria-pressed={editing} onClick={()=>setEditing(v=>!v)}>{editing?"Done editing":"Edit groups"}</button>} {compact&&<button type="button" className="es-secondary" onClick={()=>setAllPools(false)}>Show one pool</button>}</div>
    {canChangeCount&&(editing||!guided)&&<label>Number of pools<select value={groups.length} onChange={e=>onGroupCount?.(Number(e.target.value))}>
      {groups.length>maxPools&&<option value={groups.length}>{groups.length} (current)</option>}
      {Array.from({length:maxPools},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}
    </select></label>}
    {!groups.length?<p>{format==="pools"||format==="round-robin"?"There aren’t enough entries to form a group yet. Check the rehearsal entries.":"This division goes straight into a knockout draw. Choose Draws to see it."}</p>:<>
      <p>{format==="round-robin"&&connected?"This division plays in one group. There are no separate pools.":locked?"Pool assignments are locked because play has started or the draw is locked.":guided?(editing?"Change the pool count or use Move to transfer an entry.":groups.some(g=>g.games.some(m=>played.has(m.id)))?"Compare standings across groups.":"See who is in each pool."):connected?"Compare standings across groups. Select Move to transfer or swap an entry.":"Move or swap entries from the list. Drag onto another pool to move, or onto another entry to swap."}</p>
      {groups[0]?.scoring&&(!guided||groups.some(g=>g.games.some(m=>played.has(m.id))))&&<p className="es-pool-summary-note">{poolPointsRule(groups[0].scoring)}</p>}
      {connected&&<PoolJumps pools={poolLabels} prefix="es-practice-pool"/>}
      <div className="rh-group-grid">{(connected?groups:groups.slice(page*n,(page+1)*n)).map((g,i)=>{
        const rows=standings(g,played),complete=g.games.every(m=>played.has(m.id)), advances=new Set(eligibleStandings(g,played).slice(0,g.qualify).map(r=>r.entry.id));
        return <article className={"rh-card"+(connected?" es-pool-card":"")} key={g.id} id={connected?"es-practice-pool-"+i:undefined} tabIndex={connected?-1:undefined} onDragOver={locked||keptGroups.has(g.id)?undefined:e=>markDrop(e,"entrant")} onDragLeave={clearDrop} onDrop={locked||keptGroups.has(g.id)?undefined:e=>{delete e.currentTarget.dataset.dropReady;onDrop(e,(connected?0:page*n)+i);}}>
          {connected?<><PoolCardHeading name={g.name} entries={g.entries.length} advances={g.qualify} played={g.games.filter(m=>played.has(m.id)).length} total={g.games.length} simplified={guided}/>
            <PoolStandingsSummary name={g.name} rows={rows} simplified={guided} players={players} leaguePoints={!!g.scoring} advances={complete?advances:undefined} provisional={!complete?new Set(rows.filter(r=>r.entry.id!==g.ineligible&&r.place<=g.qualify&&rows.filter(x=>x.entry.id!==g.ineligible&&x.place<=r.place).length<=g.qualify).map(r=>r.entry.id)):undefined} ineligible={g.ineligible}
              action={editOverview&&!locked&&!keptGroups.has(g.id)&&groups.length>1?row=><button type="button" className="es-secondary" onClick={()=>onEntrant(row.entry,i)} aria-label={"Move "+row.entry.name}>Move</button>:undefined}
              dragRow={row=>({className:moved?.includes(row.entry.id)?"es-connected-picked":undefined,draggable:!locked&&!keptGroups.has(g.id),onDragStart:e=>startDrag(e,"entrant",row.entry.id),
                onDragOver:locked||keptGroups.has(g.id)?undefined:e=>{e.stopPropagation();markDrop(e,"entrant");},onDragLeave:clearDrop,
                onDrop:locked||keptGroups.has(g.id)?undefined:e=>{e.stopPropagation();delete e.currentTarget.dataset.dropReady;onDrop(e,i,row.entry.id);}})}/>
          </>:<><h3>{g.name}</h3><p>{g.entries.length} entries{g.qualify?" · "+g.qualify+" advance":""}</p><ol className="rh-entries">{rows.map(row=><li key={row.entry.id} draggable={!locked&&!keptGroups.has(g.id)} onDragStart={e=>startDrag(e,"entrant",row.entry.id)}
            onDragOver={locked||keptGroups.has(g.id)?undefined:e=>{e.stopPropagation();markDrop(e,"entrant");}} onDragLeave={clearDrop} onDrop={locked||keptGroups.has(g.id)?undefined:e=>{delete e.currentTarget.dataset.dropReady;onDrop(e,page*n+i,row.entry.id);}}>
            <div><strong>{row.entry.name}</strong><span>{row.played?(g.scoring?row.leaguePoints+" pts · ":"")+row.wins+" wins · "+row.played+" played":"Seed "+row.entry.seed}{row.entry.id===g.ineligible?" · Withdrawn":complete&&advances.has(row.entry.id)?" · Advances":""}</span></div>
            <button type="button" className="es-secondary" disabled={locked||keptGroups.has(g.id)} onClick={()=>onEntrant(row.entry,page*n+i)} aria-label={"Move "+row.entry.name}>Move</button>
          </li>)}</ol></>}
          {connected?<button type="button" className="es-secondary es-pool-open" onClick={()=>setPoolFocus(String(i))}>View {g.name}</button>:<details><summary>See group matches</summary><ul className="rh-matches">{g.games.map(m=><li key={m.id}><strong>Match {m.number} · Round {m.round}</strong><small>{played.get(m.id)?played.get(m.id)!.winner.name+" won":"Not played"}</small></li>)}</ul></details>}
          {!connected&&<div className="rh-actions"><button className="es-secondary" type="button" onClick={()=>onTimes(g)}>Move all {g.name} matches</button>
            <button className="es-secondary" type="button" onClick={()=>onKeepGroup(g)}>{keptGroups.has(g.id)?"Allow group edits":"Keep this group"}</button></div>}
        </article>;
      })}</div>
      {!connected&&groups.length>n&&<Pagination page={page} total={groups.length} per={n} setPage={setPage}/>}
      {!connected&&<p className="rh-note">{groups[0]?.scoring?"Pool points rank the entries first. ":"Match wins rank the entries first. "}{groups[0]?.totalPointTieBreak?"Ties use total point difference across all games.":groups.some(g=>g.tieLot)?"Ties use head-to-head or the mini-table, then a recorded lot.":"Ties use point difference, then seed."}</p>}
      {connected&&detail&&group&&<WorkspacePanel title={group.name} onClose={()=>setPoolFocus("")}>{detail}{onReviewCourtImpact&&<button className="es-secondary" type="button" onClick={onReviewCourtImpact}>Review court impact</button>}</WorkspacePanel>}
    </>}
  </section>;
}
function Pagination({page,total,per,setPage}:{page:number;total:number;per:number;setPage:(page:number)=>void}){
  return <div className="rh-toolbar" aria-label="Pages"><button className="es-secondary" type="button" onClick={()=>setPage(page-1)} disabled={page<1}>Previous</button>
    <span>{Math.min(page*per+1,total)}–{Math.min((page+1)*per,total)} of {total.toLocaleString("en-GB")}</span>
    <button className="es-secondary" type="button" onClick={()=>setPage(page+1)} disabled={(page+1)*per>=total}>Next</button></div>;
}
function sourceName(draw:Draw,s:Source,results:Map<string,Result>){
  const resolved=resolve(draw,s,results);
  if(resolved)return resolved.name;
  if(s.type==="qualifier")return (s.position===0?"Winner of ":"Runner-up of ")+(draw.groupById.get(s.id)?.name??"group");
  return (s.type==="loser"?"Loser of ":"Winner of ")+"Match "+(draw.byId.get(s.id)?.number??"TBD");
}
function gameText(draw:Draw,g:Game,results:Map<string,Result>){
  if(g.pendingDraw)return "Provisional · "+sourceName(draw,g.a,new Map())+" vs "+sourceName(draw,g.b,new Map());
  return sourceName(draw,g.a,results)+" vs "+sourceName(draw,g.b,results);
}
function RehearsalLadder({lab,division,played,scoreAction,revealMatch}:{lab:Rehearsal;division:Division;played:Map<string,Result>;scoreAction:(game:Game)=>ReactNode;revealMatch?:string}){
  const plan=division.poolPlan,qualifiers=plan&&!plan.certified?poolQualifiers(lab,division,played):null;
  const drawSeed=plan?.certified?.seed??"knockout:"+plan?.settings.seed;
  const actual=qualifiers&&plan&&plan.settings.mode!=="manual"?buildBracket(qualifiers.qualifiers,plan.settings.mode,drawSeed):undefined;
  const actualLayout=actual?.layout;
  if(actual?.reason&&!actualLayout)return <p className="rh-attention" role="status">{actual.reason}</p>;
  const ranked=plan?.certified?.qualifiers??qualifiers?.qualifiers;
  const ranks=plan?.settings.mode==="seeded"&&ranked?seededRanks(ranked,drawSeed):undefined;
  const seedsByEntry=new Map((plan?.certified??qualifiers)?.qualifiers.flatMap((q,i)=>{
    const entry=(plan?.certified??qualifiers)?.entries[i], rank=ranks?.get(q.pool+":"+q.place);
    return entry&&rank&&q.place===1?[[entry,rank] as const]:[];
  })??[]);
  const draw=actualLayout&&plan?makeDraw(lab.draw.divisions.map(d=>d.id===division.id?{...d,poolPlan:{...plan,layout:actualLayout}}:d)):lab.draw;
  const games=draw.games.filter(g=>g.division===division.id&&!g.group);
  if(!games.length)return null;
  const seats=actualLayout?.seats??plan?.layout?.seats??[];
  const byes=openingByes(seats);
  const qualifierKey=(source:Source)=>source.type==="qualifier"?source.id.split("-").at(-1)+":"+(source.position+1):undefined;
  const qualifyingSource=(key:string):Source=>{
    const [pool,place]=key.split(":").map(Number);
    return {type:"qualifier",id:division.id+"-group-"+pool,position:place-1};
  };
  const lastRound=games.reduce((last,g)=>Math.max(last,g.round),0);
  const matches: LadderMatch[]=games.map(game=>{
    const result=played.get(game.id);
    const slot=lab.schedule.slots.get(slotId(game,0));
    const active=isActive(game,played);
    const timing=!game.team&&active?slot?ladderTiming({date:lab.fixture.days[slot.day],time:clock(slot.start),court:lab.fixture.courts[slot.court-1]?.name},"UTC"):{}:undefined;
    const makeSide=(source:Source,index:0|1):LadderSide=>{
      const known=resolve(draw,source,game.pendingDraw&&!qualifiers?new Map():played);
      const side=index===0?result?.a:result?.b;
      const reference=source.type==="winner"||source.type==="loser"?draw.byId.get(source.id):undefined;
      const bye=game.round===2?byes.find(b=>b.qualifier===qualifierKey(source)):undefined;
      const origin=source.type==="entry"?undefined:source.type==="qualifier"?(bye?"Advanced by bye · ":"")+sourceName(lab.draw,source,new Map()):
        (source.type==="winner"?"Winner of ":"Loser of ")+"Match "+(reference?.number??"—");
      return {name:side?.name??known?.name??(source.type==="qualifier"?"Pool place pending":"To be decided"),
        seed:seedsByEntry.get((side??known)?.id??""),source:origin,from:reference?.id??(bye?"opening-bye-"+bye.index:undefined),score:result&&!result.walkover&&!game.team?result.scores.map(g=>g[index]).join(" · "):undefined,won:!!side&&result?.winner.id===side.id};
    };
    const remainingRounds=lastRound-game.round;
    const round=game.stage==="Winners’ bracket"||game.stage==="Losers’ bracket"?game.stage+" · Round "+game.round:
      game.stage==="Knockout"?(remainingRounds===1?"Semifinals":remainingRounds===2?"Quarterfinals":"Round "+game.round):game.stage;
    const seat=game.round===1?seats.findIndex(k=>k===qualifierKey(game.a)):-1;
    return {id:game.id,position:seat>=0?Math.floor(seat/2):undefined,label:"Match "+game.number,round,sides:[makeSide(game.a,0),makeSide(game.b,1)],
      timing,status:result?result.walkover?"Walkover":"Complete":game.pendingDraw?"Provisional":!active?"Not needed":game.onlyIfBWon?"If needed":"Not played",
      action:game.pendingDraw?undefined:scoreAction(game),meta:result&&!result.walkover?(game.team?result.scores.map(s=>s.join("–")).join(" · "):(game.bestOf??1)>1?Math.max(...gamesWon(result.scores))+"–"+Math.min(...gamesWon(result.scores))+" in games":undefined):undefined};
  });
  const round=matches.find(m=>m.position!==undefined)?.round??(seats.length===4?"Semifinals":"Round of "+seats.length);
  const opening:LadderMatch[]=byes.map(({index,qualifier})=>{
    const source=qualifyingSource(qualifier),name=plan?.certified||qualifiers?resolve(draw,source,played)?.name:undefined;
    return {id:"opening-bye-"+index,position:index,label:(actualLayout??plan?.layout)?.byePolicy==="seeded-priority"&&ranks?.has(qualifier)?"Seed "+ranks.get(qualifier)+" · Bye":"Opening position "+(index+1),round,status:"Bye",
      sides:[{name:name??sourceName(lab.draw,source,new Map())},{name:"No opponent",source:"Advances automatically"}]};
  });
  const all=byes.length?[...matches.filter(m=>m.position!==undefined),...opening].sort((a,b)=>a.position!-b.position!).concat(matches.filter(m=>m.position===undefined)):matches;
  return <DrawLadder slots={seats.length||undefined} matches={all} revealMatch={revealMatch} note={(games.some(g=>g.pendingDraw)?"Provisional draw. Lock the knockout before scoring. ":"")+"Proposed times use the private court plan. Rehearsal does not record actual starts."}/>;
}
function DrawPanel({lab,division,played,onSeed,onSeedDrop,onTimes,onLineup}:{lab:Rehearsal;division:Division;played:Map<string,Result>;onLineup:()=>void;onSeed:(entry?:Entry)=>void;onSeedDrop:(e:DragEvent,entry:Entry)=>void;onTimes:(games:Game[],label:string)=>void}) {
  const [stage,setStage]=useState("all");
  const [round,setRound]=useState(0);
  const [bracket,setBracket]=useState(false);
  const [page,setPage]=useState(0);
  const matches=lab.draw.games.filter(m=>m.division===division.id);
  const stages=[...new Set(matches.map(m=>m.group?"Groups":m.stage))];
  const filtered=matches.filter(m=>(stage==="all"||(m.group?"Groups":m.stage)===stage)&&(!round||m.round===round));
  const rounds=[...new Set(matches.filter(m=>stage==="all"||(m.group?"Groups":m.stage)===stage).map(m=>m.round))].sort((a,b)=>a-b);
  const entries=[...division.entries].sort((a,b)=>a.seed-b.seed);
  const [seedPage,setSeedPage]=useState(0);
  const rows=filtered.slice(page*showN,(page+1)*showN);
  const columns=[...new Set(rows.map(g=>g.stage+" · Round "+g.round))];
  return <section className="rh-panel"><div className="rh-toolbar"><div><h2>Draws</h2><p>{formatLabels[division.format]}{division.unit==="teams"?" · Team ties":""}</p></div>
      <div className="rh-actions">{!division.groups.length&&<button className="es-secondary" type="button" onClick={()=>onSeed()}>Swap seed positions</button>}{division.unit==="teams"&&!division.poolPlan?.certified&&<button className="es-secondary" type="button" onClick={onLineup}>Change team lineup</button>}</div></div>
    {!division.groups.length&&<details><summary>See and move seeds</summary><ul className="rh-entries">{entries.slice(seedPage*showN,(seedPage+1)*showN).map(e=><li key={e.id} draggable
      onDragStart={ev=>startDrag(ev,"seed",e.id)} onDragOver={ev=>markDrop(ev,"seed")} onDragLeave={clearDrop} onDrop={ev=>{delete ev.currentTarget.dataset.dropReady;onSeedDrop(ev,e);}}>
      <span><strong>{e.seed} · {e.name}</strong></span><button className="es-secondary" type="button" onClick={()=>onSeed(e)}>Swap</button></li>)}</ul>
      {entries.length>showN&&<Pagination page={seedPage} total={entries.length} per={showN} setPage={setSeedPage}/>}</details>}
    <div className="rh-inputs"><label>Part of the draw<select value={stage} onChange={e=>{setStage(e.target.value);setRound(0);setPage(0);}}><option value="all">Full draw</option>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Round<select value={round} onChange={e=>{setRound(Number(e.target.value));setPage(0);}}><option value={0}>All rounds</option>{rounds.map(n=><option key={n} value={n}>Round {n}</option>)}</select></label>
      <button className="es-secondary" type="button" aria-pressed={bracket} onClick={()=>setBracket(!bracket)}>{bracket?"Show match list":"Show bracket columns"}</button>
      {stage!=="all"&&round>0&&filtered.length>0&&<button className="es-secondary" type="button" onClick={()=>onTimes(filtered,"Round "+round)}>Move this round’s matches</button>}</div>
    {bracket?<div className="rh-bracket" aria-label="Bracket columns">{columns.map(label=><div key={label}><h3>{label}</h3><ul className="rh-matches">
      {rows.filter(g=>g.stage+" · Round "+g.round===label).map(g=><DrawCard key={g.id} lab={lab} game={g} played={played} onTimes={onTimes}/>)}</ul></div>)}</div>:
      <ul className="rh-matches">{rows.map(g=><DrawCard key={g.id} lab={lab} game={g} played={played} onTimes={onTimes}/>)}</ul>}
    {filtered.length>showN&&<Pagination page={page} total={filtered.length} per={showN} setPage={setPage}/>}
  </section>;
}
function DrawCard({lab,game,played,onTimes}:{lab:Rehearsal;game:Game;played:Map<string,Result>;onTimes:(g:Game[],label:string)=>void}) {
  const r=played.get(game.id);
  const a=game.pendingDraw?undefined:resolve(lab.draw,game.a,played),b=game.pendingDraw?undefined:resolve(lab.draw,game.b,played);
  const next=lab.draw.games.find(g=>g.a.type==="winner"&&g.a.id===game.id||g.b.type==="winner"&&g.b.id===game.id);
  return <li className="rh-match">
    <div><small>{game.stage} · Round {game.round} · Match {game.number}</small>
      <strong>{gameText(lab.draw,game,played)}</strong><small>{r?r.winner.name+" won"+(r.walkover?" by withdrawal":game.team?"":" · "+r.scores[0]?.join("–")):
      !isActive(game,played)?"Not needed":game.onlyIfBWon?"Only if the lower-bracket entry wins the grand final":next?"Winner goes to Match "+next.number:game.group?"Results count in the group standings":"Not played"}</small>
      {game.team&&<details><summary>See team lineup and matches</summary><ol>{Array.from({length:3},(_,i)=><li key={i}>{a?playersOnLine(a,i,true).map(id=>playerLabel(lab.fixture,id)).join(" / "):"Lineup to be decided"} vs {b?playersOnLine(b,i,true).map(id=>playerLabel(lab.fixture,id)).join(" / "):"Lineup to be decided"}{r?.scores[i]?" · "+r.scores[i].join("–"):""}</li>)}</ol></details>}</div>
    {!r&&!lab.started?.has(game.id)&&isActive(game,played)&&<button className="es-secondary" type="button" onClick={()=>onTimes([game],game.team?"team tie "+game.number:"match "+game.number)}>Move time</button>}
  </li>;
}

type Attention=ReturnType<typeof scanConflicts>;
function SchedulePanel({courtNavigation,courtIds,lab,day,division,played,slots,setDay,slotCount,hard,possible,missing,locksWithIssues,onMove,onKeep,onDelay,onApplyDelay,onDrop,connected,scoreAction,allCourts,onAllCourts}:{
 courtNavigation?:CourtBoardNavigation;courtIds?:string[];allCourts?:boolean;onAllCourts?:(enabled:boolean)=>void;
 scoreAction?:(game:Game)=>ReactNode;connected?:boolean;lab:Rehearsal;day:number;division:Division;played:Map<string,Result>;slots:Slot[];setDay:(day:number)=>void;slotCount:number;
 hard:Attention;possible:Attention;missing:number;locksWithIssues:number;onMove:(ids:string[],name:string,target?:Picked)=>void;
 onApplyDelay:(next:Rehearsal,message:string)=>void;onKeep:(id:string)=>void;onDelay:(slot:Slot)=>void;onDrop:(id:string,target:{day:number;court:number;start:number},end:number)=>void;
}){
  const {locale}=useStudioLocale();
  const ct=(value:string)=>rehearsalCourtText(locale,value);
  const {fixture,draw,settings}=lab;
  const [search,setSearch]=useState("");
  const [localAllCourts,setLocalAllCourts]=useState(false);
  const selectedOnly=!(allCourts??localAllCourts);
  const setAllCourts=onAllCourts??setLocalAllCourts;
  const [ownCourt,setOwnCourt]=useState(0);
  const court=courtNavigation&&courtIds?courtIds.indexOf(courtNavigation.court)+1:ownCourt;
  function setCourt(value:number){if(courtNavigation&&courtIds)courtNavigation.onCourt(courtIds[value-1]??"");else setOwnCourt(value);}
  const [grid,setGrid]=useState(false);
  const [showTimeline,setShowTimeline]=useState(!!connected);
  const [delayFor,setDelayFor]=useState<string>();
  const [page,setPage]=useState(0);
  const [inspect,setInspect]=useState("");
  const [capacity,setCapacity]=useState(false);
  const actualCourt=court<=settings.courtCount?court:0;
  const text=search.trim().toLowerCase();
  const daySlots=slots.filter(s=>{
    const g=draw.byId.get(s.game)!;
    return s.day===day&&(!selectedOnly||g.division===division.id)&&
      (!text||(gameText(draw,g,played)+" "+draw.divisions.find(d=>d.id===g.division)?.name+" "+fixture.courts[s.court-1]?.name+" "+g.stage)
        .toLowerCase().includes(text));
  }).sort((a,b)=>a.start-b.start||a.court-b.court);
  const filtered=daySlots.filter(s=>!actualCourt||s.court===actualCourt);
  const blocks=settings.blocks.filter(b=>b.day===day&&b.court<=settings.courtCount&&(!actualCourt||b.court===actualCourt));
  const allVisible=filtered.length===0?0:Math.min(page,Math.ceil(filtered.length/showN)-1);
  const isPlayed=(s:Slot)=>played.has(s.game)||!!lab.started?.has(s.game);
  const delaySlot=slots.find(s=>s.id===delayFor&&!isPlayed(s));
  function reviewDelay(anchor:Slot,minutes:number){
    const divisionId=draw.byId.get(anchor.game)?.division;
    const start=anchor.start+minutes;
    if(!Number.isInteger(minutes)||minutes<1||minutes>180||start>=1440)return {error:"Choose a delay that fits within this event day."};
    const group=slots.filter(s=>s.court===anchor.court&&s.day===anchor.day&&s.start>=anchor.start&&draw.byId.get(s.game)?.division===divisionId);
    if(group.some(s=>s.pinned||isPlayed(s)))return {error:"A later match in this group is locked or has a time you chose to keep. Move only the matches you can change."};
    const result=moveSlots(fixture,draw,lab.schedule,settings,projection(lab),group.map(s=>s.id),{day:anchor.day,court:anchor.court,start});
    if("error" in result)return {error:result.error};
    if(result.changed.some(s=>s.day!==anchor.day))return {error:"This delay would move a match to another day. Choose a shorter delay."};
    const moved=new Set(group.map(s=>s.id));
    const clashes=scanConflicts(draw,result.schedule,played,settings.rest).filter(c=>moved.has(c.a.id)||moved.has(c.b.id));
    const clash=clashes.find(c=>c.kind==="confirmed");
    if(clash)return {error:playerLabel(fixture,clash.player)+" has another match or needs more rest. Try a different delay."};
    const changes=[...result.changed].sort((a,b)=>a.start-b.start).map(s=>({
      id:s.id,label:gameText(draw,draw.byId.get(s.game)!,played),before:clock(lab.schedule.slots.get(s.id)!.start),after:clock(s.start),
    }));
    return {value:{changes,receipt:JSON.stringify(changes),note:clashes.length?"Some players could clash depending on who advances. Check the schedule again when results are known.":undefined},schedule:result.schedule};
  }
  function gameCard(s:Slot,compact=false):ReactNode{
    const g=draw.byId.get(s.game)!, other=draw.divisions.find(d=>d.id===g.division);
    const label=g.team?"Team tie "+g.number+" · Line "+(s.line+1):"Match "+g.number;
    return <li className="rh-match" key={s.id} draggable={!isPlayed(s)} onDragStart={e=>startDrag(e,"slot",s.id)}>
      <div><small>{clock(s.start)} · {fixture.courts[s.court-1]?.name??ct("Closed court")} · {other?.name}</small>
        <strong><PlayerLabel name={sourceName(draw,g.a,g.pendingDraw?new Map():played)}/> vs <PlayerLabel name={sourceName(draw,g.b,g.pendingDraw?new Map():played)}/></strong><small>{label}{s.pinned?" · Time kept":""}{played.has(s.game)?" · Played":lab.started?.has(s.game)?" · In play":""}{g.onlyIfBWon?" · If needed":""}</small></div>
      {scoreAction?.(g)}
      {!isPlayed(s)&&<div className="rh-actions">
        {compact&&<span className="rh-drag-label" aria-hidden="true" draggable onDragStart={e=>startDrag(e,"slot",s.id)}>⋮⋮ {ct("Drag")}</span>}
        <button className={compact?"es-secondary":"es-primary"} type="button" onClick={()=>onMove([s.id],label)} aria-label={ct("Move")+" "+label}>{ct("Move")}</button>
        {!compact&&<button className="es-secondary" type="button" aria-expanded={inspect===s.id} onClick={()=>setInspect(inspect===s.id?"":s.id)}>{ct("More")}</button>}
        {inspect===s.id&&<><button className="es-secondary" type="button" onClick={()=>onKeep(s.id)}>{ct(s.pinned?"Allow time to move":"Keep this time")}</button>
          <button className="es-secondary" type="button" onClick={()=>onDelay(s)}>{ct("Test a 15-minute delay")}</button></>}
      </div>}
    </li>;
  }
  const provisional=slots.filter(s=>draw.byId.get(s.game)?.pendingDraw).length;
  const dayCounts=new Map<number,{count:number;first:number;last:number}>();
  for(const s of slots){
    const prior=dayCounts.get(s.day);
    dayCounts.set(s.day,{count:(prior?.count??0)+1,first:Math.min(prior?.first??s.start,s.start),last:Math.max(prior?.last??0,s.start+s.minutes)});
  }
  const dayTime=dayCounts.get(day);
  const incompleteDraw=draw.divisions.some(d=>d.poolPlan?.issue);
  const needsAttention=!slotCount||!!(missing+locksWithIssues+hard.length||incompleteDraw);
  const placed=slots.length;
  return <section className="rh-panel" aria-label={ct("Schedule preview")}>
    <div className="rh-toolbar"><div><p className="es-kicker">{ct("Private preview · Nothing goes live")}</p><h2>{ct(needsAttention?"Schedule needs attention":possible.length?"Fits with possible player clashes":"Schedule fits")}</h2>
      <p>{rehearsalSlotSummary(locale,placed,slotCount,draw.divisions.length,fixture.days.length)}</p>
      {!slotCount&&<p>{ct("No matches were generated. Check the divisions and entry counts.")}</p>}
      {incompleteDraw&&<p>{ct("Some knockout slots need a valid draw. Check Draw before relying on these times.")}</p>}
      <details className="rh-schedule-diagnostics"><summary>{ct("Timing used")}</summary><ul>{draw.divisions.map(d=>{
        const rule=settings.divisionWindows?.[d.id];
        return <li key={d.id}>{d.name} · {locale==="zh-Hans"?`${rule?.minutes??settings.minutes} 分钟/场 · 最少休息 ${rule?.rest??settings.rest} 分钟`:`${rule?.minutes??settings.minutes} min per match · ${rule?.rest??settings.rest} min minimum rest`}</li>;
      })}</ul></details>
      {dayTime&&<p>{locale==="zh-Hans"?"当天安排：":"On this day: "}{clock(dayTime.first)}–{clock(dayTime.last)}</p>}
      {fixture.notes.filter(note=>note.includes("outdated round-robin pins")).map(note=><p key={note}>{note}</p>)}
      {provisional>0&&<p>{locale==="zh-Hans"?`${provisional} 个暂定淘汰赛场次。确定晋级球员后请重新检查。`:plural(provisional,"provisional knockout slot")+". Check again once qualifiers are known."}</p>}</div>
      <label>{ct("Day")}<select value={day} onChange={e=>{setDay(Number(e.target.value));setPage(0);}}>{fixture.days.map((d,i)=><option key={d} value={i}>{rehearsalDayOption(locale,d,dayCounts.get(i)?.count??0)}</option>)}</select></label></div>
    <div className="rh-actions"><label>{ct("Show")}<select aria-label={ct("Court scope")} value={selectedOnly?"division":"all"} onChange={e=>{setAllCourts(e.target.value==="all");setPage(0);}}><option value="division">{ct("Selected division")}</option><option value="all">{ct("All divisions")}</option></select></label></div>
    <details className="rh-schedule-diagnostics"><summary>{ct("Schedule tools")}</summary>
    <div className="rh-actions"><button className="es-secondary" type="button" aria-expanded={capacity} onClick={()=>setCapacity(x=>!x)}>{ct(capacity?"Hide player capacity":"Check player capacity")}</button></div>
    {capacity&&<PlayerCapacityPanel lab={lab} played={played}/>}
    <p className="rh-note">{ct("Times are based on one repeatable run. Later rounds can change when different players advance.")}</p>
    <div className="rh-schedule-mode">
      <div><strong>{ct(showTimeline?"Timeline":grid?"Court board":"Match list")}</strong><p>{ct(grid?"Drag a match into a court time block, or use Move.":"Use Move beside a match to see checked times.")}</p></div>
      <button className="es-secondary" type="button" aria-pressed={grid} onClick={()=>{setShowTimeline(false);setGrid(v=>!v);}}>{ct(grid?"Show match list":"Open court board")}</button>
      {connected&&<button className="es-secondary" type="button" aria-pressed={showTimeline} onClick={()=>setShowTimeline(x=>!x)}>{ct("Timeline")}</button>}
    </div>
    <div className="rh-inputs">
      <label>{ct("Find a player, division or court")}<input type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} placeholder={ct("Search this day")}/></label>
      {!showTimeline&&<label>{ct("Court")}<select value={actualCourt} onChange={e=>{setCourt(Number(e.target.value));setPage(0);}}><option value={0}>{ct("All courts")}</option>{fixture.courts.slice(0,settings.courtCount).map(c=><option key={c.id} value={c.id}>{c.name} · {c.venue}</option>)}</select></label>}
    </div>
    </details>
    {!!blocks.length&&<ul className="rh-reservations">{blocks.map((b,i)=><li key={b.name+":"+i}><strong>{b.name}</strong> · {fixture.courts[b.court-1]?.name} · {clock(b.start)}–{clock(b.end)}</li>)}</ul>}
    {showTimeline?<CourtTimeline courtFilter={String(actualCourt||"")} onCourtFilter={value=>{setCourt(Number(value)||0);setPage(0);}}
      courtChoices={fixture.courts.slice(0,settings.courtCount).map(c=>({id:String(c.id),name:c.name}))} items={daySlots.map(s=>{
      const g=draw.byId.get(s.game)!;
      return {id:s.id,time:clock(s.start),end:clock(s.start+s.minutes),court:fixture.courts[s.court-1]?.name??"Court "+s.court,courtId:String(s.court),title:g.pendingDraw?sourceName(draw,g.a,new Map())+" vs "+sourceName(draw,g.b,new Map()):gameText(draw,g,played),
        division:draw.divisions.find(d=>d.id===g.division)?.name,note:g.pendingDraw?ct("Provisional knockout"):undefined,
        state:played.has(g.id)?"Finished":lab.started?.has(g.id)?"In play":"Upcoming",delay:isPlayed(s)||s.pinned?undefined:()=>setDelayFor(s.id),action:<>
          {!isPlayed(s)&&<button className="es-secondary" type="button" onClick={()=>onMove([s.id],"match "+g.number)}>{ct("Move")}</button>}
          {scoreAction?.(g)}
        </>};
    })}/>:grid?<CourtBoard lab={lab} day={day} selectedCourt={actualCourt} slots={filtered} card={s=>gameCard(s,true)} onDrop={onDrop}/>:
    <>{filtered.length>0?<ul className="rh-matches">{filtered.slice(allVisible*showN,(allVisible+1)*showN).map(s=>gameCard(s))}</ul>:<p>{ct("No matches on this day and selection. Try another day or show all divisions.")}</p>}
      {filtered.length>showN&&<Pagination page={allVisible} total={filtered.length} per={showN} setPage={setPage}/>}</>}
    {delaySlot&&<CourtDelayPanel practice court={fixture.courts[delaySlot.court-1]?.name??"Court "+delaySlot.court} time={clock(delaySlot.start)}
      scope="This checks later matches in the same division on this court. Other divisions stay put."
      onClose={()=>setDelayFor(undefined)} preview={async minutes=>reviewDelay(delaySlot,minutes)}
      confirm={async(minutes,review)=>{
        const next=reviewDelay(delaySlot,minutes);
        if("error" in next||next.value.receipt!==review.receipt)return {error:"The rehearsal changed. Preview the delay again.",stale:true};
        onApplyDelay({...lab,schedule:next.schedule},next.value.changes.length+" "+(next.value.changes.length===1?"match moved":"matches moved")+" in rehearsal. Live is unchanged.");
        return {value:undefined};
      }}/>}
    <details className="rh-schedule-diagnostics" open={missing+hard.length+locksWithIssues+possible.length>0||undefined}><summary>{ct(missing+hard.length+locksWithIssues+possible.length?"Schedule issues and checks":"Schedule checks")}</summary>
    <div className={hard.length||missing||locksWithIssues?"rh-attention rh-urgent":"rh-attention"}><h3>{ct("Needs attention")}</h3>
      {missing||hard.length||locksWithIssues||possible.length?<ul>
        {missing>0&&<li><strong>{locale==="zh-Hans"?`${missing} 个场次未安排时间。`:plural(missing,"slot")+" without a time."}</strong> {locale==="zh-Hans"?"请尝试增加场地或延长开放时间。部分后续轮次正在等待前面的比赛。":"Try more courts or longer court hours. Some later rounds are waiting on earlier matches."}</li>}
        {locksWithIssues>0&&<li><strong>{locale==="zh-Hans"?`${locksWithIssues} 个保留时间已不适用。`:plural(locksWithIssues,"kept time")+" no longer fit."}</strong> {locale==="zh-Hans"?"这些场次尚未移动。":"They haven’t moved."}</li>}
        {hard.length>0&&<li><strong>{locale==="zh-Hans"?`${hard.length} 个已确认冲突。`:plural(hard.length,"confirmed clash")+" in this rehearsal."}</strong> {locale==="zh-Hans"?"已知球员比赛时间重叠或需要更多休息。":"These already-known players overlap or need more rest."}</li>}
        {possible.length>0&&<li><strong>{locale==="zh-Hans"?`${possible.length} 个可能冲突。`:plural(possible.length,"possible clash")+"."}</strong> {locale==="zh-Hans"?"取决于谁晋级，不是已确认的场地安排。":"These depend on who advances. They are not confirmed bookings."}</li>}
      </ul>:<p>{ct("No clashes found for the roster and results currently known in this rehearsal.")}</p>}
      {(lab.schedule.unplaced.length>0||hard.length>0||possible.length>0)&&<details><summary>{ct("See affected matches")}</summary>
        <ul>{lab.schedule.unplaced.filter(u=>{const match=draw.byId.get(u.game);return match&&isActive(match,played);}).map(u=><li key={u.id}>{draw.divisions.find(d=>d.id===draw.byId.get(u.game)?.division)?.name} · Match {draw.byId.get(u.game)?.number}. {u.reason}</li>)}
          {[...hard.slice(0,4),...possible.slice(0,4)].map(c=><li key={c.a.id+":"+c.b.id}><strong>{ct(c.kind==="possible"?"Could clash":"Clash")}</strong> · {playerLabel(fixture,c.player)} {c.rest?"could need more rest":"appears in two overlapping slots"} between {draw.divisions.find(d=>d.id===draw.byId.get(c.a.game)?.division)?.name} at {clock(c.a.start)} and {draw.divisions.find(d=>d.id===draw.byId.get(c.b.game)?.division)?.name} at {clock(c.b.start)}.</li>)}</ul></details>}
    </div>
    </details>
  </section>;
}

function CourtBoard({lab,day,selectedCourt,slots,card,onDrop}:{lab:Rehearsal;day:number;selectedCourt:number;slots:Slot[];card:(s:Slot)=>ReactNode;onDrop:(id:string,target:{day:number;court:number;start:number},end:number)=>void}){
  const {locale}=useStudioLocale();
  const ct=(value:string)=>rehearsalCourtText(locale,value);
  const [offset,setOffset]=useState(0);
  const available=lab.fixture.courts.slice(0,lab.settings.courtCount),per=3;
  const page=Math.min(offset,Math.ceil(available.length/per)-1);
  const courts=selectedCourt?available.filter(c=>c.id===selectedCourt):available.slice(page*per,(page+1)*per);
  return <div><p className="rh-note">{ct("We’ll look for a valid start inside the time block you drop into. If none fits, choose another time. We won’t move a different match to make room.")}</p>
    {!selectedCourt&&available.length>per&&<Pagination page={page} total={available.length} per={per} setPage={setOffset}/>}
    <div className="rh-court-board">{courts.map(c=>{
      const hours=courtHours(lab.settings,day,c.id);
      const times=hours?Array.from({length:Math.ceil((hours.end-hours.start)/30)},(_,i)=>hours.start+i*30):[];
      return <article className="rh-court" key={c.id}><h3>{c.name}</h3><small>{hours?clock(hours.start)+"–"+clock(hours.end):ct("Closed on this day")}</small>
        {times.map(t=>{
          const end=Math.min(t+30,hours!.end),matches=slots.filter(s=>s.court===c.id&&s.start>=t&&s.start<end);
          const reservations=lab.settings.blocks.filter(b=>b.day===day&&b.court===c.id&&b.start<end&&b.end>t);
          return <div className="rh-drop-slot" key={t} data-court={c.name} data-time={clock(t)} onDragOver={e=>markDrop(e,"slot")} onDragLeave={clearDrop} onDrop={e=>{
            delete e.currentTarget.dataset.dropReady;
            const id=readDrag(e,"slot");if(id)onDrop(id,{day,court:c.id,start:t},end);
          }}><strong>{clock(t)}–{clock(end)}</strong>{reservations.map((b,i)=><small key={i}>{locale==="zh-Hans"?"已预留":"Reserved"} {clock(b.start)}–{clock(b.end)} · {b.name}</small>)}{matches.length?<ul className="rh-matches">{matches.map(card)}</ul>:!reservations.length?<small>{locale==="zh-Hans"?"拖入此时段":"Drop into this time block"}</small>:null}</div>;
        })}
      </article>;
    })}</div>
  </div>;
}
function SettingsPanel({lab,division,day,propose,onUpset,onWithdraw}:{lab:Rehearsal;division:Division;day:number;propose:(next:Rehearsal,title:string)=>void;onUpset:()=>void;onWithdraw:(id:string)=>void}){
  const {settings,fixture}=lab;
  const [message,setMessage]=useState("");
  return <section className="rh-panel"><h2>Try a change</h2>
    {message&&<p role="alert" className="es-error">{message}</p>}
    <div className="rh-settings">
      {fixture.entryMode&&<form className="rh-inputs" onSubmit={e=>{
        e.preventDefault();const data=new FormData(e.currentTarget),minutes=Number(data.get("minutes")),rest=Number(data.get("rest"));
        if(!Number.isInteger(minutes)||minutes<5||minutes>120||!Number.isInteger(rest)||rest<0||rest>240){setMessage("Check the match length and minimum rest.");return;}
        setMessage("");propose(replaceSettings(lab,{...settings,minutes,rest}),"Change default match length and rest");
      }}><h3>Match length and rest</h3><p>These defaults apply where a division has no timing of its own.</p>
        <label>Minutes per match<input name="minutes" type="number" min={5} max={120} step={1} defaultValue={settings.minutes} required/></label>
        <label>Minimum rest in minutes<input name="rest" type="number" min={0} max={240} defaultValue={settings.rest} required/></label>
        <button className="es-secondary" type="submit">Check schedule</button></form>}
      <form className="rh-inputs" onSubmit={e=>{
        e.preventDefault();const data=new FormData(e.currentTarget),day=Number(data.get("day"));
        propose(changeRequiredDay(lab,division.id,day<0?undefined:day),"Change when "+division.name+" must play");
      }}><h3>Keep a division together</h3><label>{division.name} must play<select name="day" defaultValue={division.requiredDay??-1}><option value={-1}>Any day</option>{fixture.days.map((d,i)=><option value={i} key={d}>{dayLabel(d)}</option>)}</select></label>
        <button className="es-secondary" type="submit">Check schedule</button></form>
      <form className="rh-inputs" onSubmit={e=>{
        e.preventDefault();const data=new FormData(e.currentTarget),opening=minute(String(data.get("opening"))),closing=data.get("closing")==="24:00"?1440:minute(String(data.get("closing"))),courtCount=Number(data.get("courts"));
        if(!Number.isInteger(opening)||!Number.isInteger(closing)||closing-opening<settings.minutes||opening%5||closing%5||courtCount<1||courtCount>fixture.courts.length){setMessage("Choose valid hours on five-minute marks and at least one court.");return;}
        const windows=settings.windows?.map(w=>({...w,start:opening,end:closing}));
        setMessage("");propose(replaceSettings(lab,{...settings,opening,closing,courtCount,windows}),"Use the same hours for open courts");
      }}><h3>Change court hours</h3>{settings.windows&&<p>Apply these hours to all currently open courts. Closed courts stay closed.</p>}<label>Courts in use<input name="courts" type="number" min={1} max={fixture.courts.length} defaultValue={settings.courtCount} required/></label>
        <label>Open<TimeSelect name="opening" defaultValue={clock(settings.opening)} required/></label><label>Close<TimeSelect name="closing" midnight defaultValue={clock(settings.closing)} required/></label>
        <button className="es-secondary" type="submit">Check schedule</button></form>
      <form className="rh-inputs" onSubmit={e=>{
        e.preventDefault();const data=new FormData(e.currentTarget),court=Number(data.get("court"));
        const next=replaceSettings(lab,{...settings,blocks:[...settings.blocks,{day,court,start:0,end:1440,name:"Rehearsal court closure"}]});
        propose(next,"Test a court closure on "+dayLabel(fixture.days[day]));
      }}><h3>Test a court closure</h3><label>Court on {dayLabel(fixture.days[day])}<select name="court">{fixture.courts.slice(0,settings.courtCount).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <button className="es-secondary" type="submit">Check schedule</button></form>
      <form className="rh-inputs" onSubmit={e=>{
        e.preventDefault();const data=new FormData(e.currentTarget),court=Number(data.get("court")),start=minute(String(data.get("start"))),end=data.get("end")==="24:00"?1440:minute(String(data.get("end"))),name=String(data.get("name")).trim();
        const hours=courtHours(settings,day,court);
        if(!name||!Number.isInteger(start)||!Number.isInteger(end)||start%5||end%5||start>=end||!hours||start<hours.start||end>hours.end){setMessage("Give the reservation a name and choose times during court hours.");return;}
        if(settings.blocks.some(b=>b.day===day&&b.court===court&&b.start<end&&start<b.end)){setMessage("That reservation overlaps another blocked time.");return;}
        setMessage("");propose(replaceSettings(lab,{...settings,blocks:[...settings.blocks,{day,court,start,end,name}]}),"Reserve time for "+name);
      }}><h3>Reserve a court</h3><label>What for?<input name="name" maxLength={60} placeholder="Open final" required/></label><label>Court<select name="court">{fixture.courts.slice(0,settings.courtCount).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>From<TimeSelect name="start" required/></label><label>Until<TimeSelect name="end" midnight required/></label><button className="es-secondary" type="submit">Check schedule</button></form>
      <form className="rh-inputs" onSubmit={e=>{e.preventDefault();onWithdraw(String(new FormData(e.currentTarget).get("entry")));}}>
        <h3>Test a withdrawal</h3><label>Entry<select name="entry" required defaultValue=""><option value="">Choose an entry</option>{division.entries.map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
        <button className="es-secondary" type="submit">Try withdrawal</button><p>Set this before playing. Their remaining matches become walkovers. Court time remains reserved.</p></form>
      <div className="rh-inputs"><h3>Test an upset</h3><p>Make the lower seed win the next available match in this division.</p><button className="es-secondary" type="button" onClick={onUpset}>Try upset</button></div>
    </div>
  </section>;
}

