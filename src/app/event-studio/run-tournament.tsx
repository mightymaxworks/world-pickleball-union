
import {useLiveLocale} from "./live-locale";
import MatchFormatSettings from "./match-format-settings";
import { gameRuleLabel } from "@/lib/events/starting-score";
import { doubleEliminationPhases } from "@/lib/tournaments/double-elimination";
import type { StandaloneFormat } from "@/lib/events/competition";
import { isManagedPilotEvent } from "@/lib/events/tournament-test-event";
import {timeText} from "@/lib/scheduling/planner";
import { matchForCourtProposal, type CourtProposal } from "@/lib/tournaments/court-proposal.ts";
import { workspaceDivisionId, type CourtImpact, type LiveProgress, type LiveView, type WorkspaceDivision } from "@/lib/events/workspace.ts";
import { DEFAULT_POOL_SCORING } from "@/lib/tournaments/league";
import type { CourtChange, CourtEdit, CourtRehearsalProposal, CourtRehearsalSnapshot } from "@/lib/tournaments/court-board";
import MatchCourtEditor from "./match-court-editor";
import { CourtChangeList } from "./live-court-rehearsal";
import TimeSelect from "./time-select";
import { useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { GuidedStudioContext } from "./connected-workspace";
import {CountbackSummary} from "./pool-scoring-settings";
import CourtAdvisory from "./court-advisory";
import CourtTimeline, {type CourtBoardNavigation} from "./court-timeline";
import ManshiCourtBoard from "./manshi-court-board";
import CourtDelayPanel, {type DelayResult, type DelayReview} from "./court-delay-panel";
import {delayEdit,delayReview} from "./court-delay-run";
import {courtMatchLocked} from "@/lib/tournaments/court-board";
import RankingPreview from "./ranking-preview";
import EventCloseoutPanel from "./event-closeout";
import { MatchRankingPreview, RoundRankingLine, RoundRankingNote } from "./round-ranking-preview";
import ScoreEditor from "./score-editor";
import {reviewScoreCorrection} from "@/lib/tournaments/score-correction";
import ResultPodium from "./result-podium";
import {individualPodium,type PodiumEntry} from "@/lib/tournaments/result-podium";
import type {PlayerIdentity} from "@/lib/tournaments/player-avatar";
import OfficialMatchControls,{OfficialScoreReview} from "./official-match-controls";
import { canUpdateMatchRules, configuredMatchFormat, knockoutRuleKey, knockoutRuleLabels, matchBestOf, matchInPlay, officialFlagLabel, outcomeText, outcomeWinner, publicRun, standings, type Match, seriesLabel, type MatchFormats } from "@/lib/tournaments/round-robin";
import {nextScoreBooking,confirmedNextScoreBooking} from "@/lib/tournaments/rapid-score-queue";
import type { eventScheduleBoard, runWorkspace } from "@/lib/tournaments/service";
import { displayDate, type EventRecord } from "@/lib/events/model";
import CourtPlanHelper from "./court-plan-helper";
import SharedCourtPlacement from "./shared-court-placement";
import EventCourtRehearsal from "./event-court-rehearsal";
import DrawLadder from "./draw-ladder";
import { buildMatchLadder } from "./match-ladder";
import MatchWinner from "./match-winner";
import PlayerLabel from "./player-label";
import RunStandings from "./run-standings";
import LeagueTable from "./league-table";
import EditGroups from "./edit-groups";
import WorkspacePanel from "./workspace-panel";
import MatchActions,{QuickMatchActions,type MatchBoardActions} from "./match-actions";
import { WorkspaceNext, WorkspaceStatus } from "../workspace-ui/workspace";
import { matchReference, poolEntryLabels } from "@/lib/tournaments/match-reference";
import { formatClock, lastSlotEnd, knockoutMatches, checkLiveKnockout, canAdjustLiveKnockout, reviewLiveKnockoutAdjustment, liveKnockoutQualifiers, groupScoresLocked, livePoolCounts, livePoolTables, poolName, suggestedLivePoolCount, type LiveDrawMode } from "@/lib/tournaments/live-pools";

const standaloneName=(format:StandaloneFormat)=>format==="double-elimination"?"Double elimination":"Single elimination";
type Run=NonNullable<Awaited<ReturnType<typeof runWorkspace>>>;
export type ScoreFocus={division:string;nonce:number;filter:"pending"|"scored"|"all";matchId?:string;reason?:import("@/lib/events/attention-v6").AttentionReason};
type Choice={id:string;name:string;started:boolean;published:boolean;entrantKind:"doubles"|"singles";format?:StandaloneFormat};
const endpoint="/api/event-studio/run";
const describe=(m:Match)=>!m.outcome?"Not scored":m.outcome.kind!=="walkover"?outcomeText(m.outcome):"Walkover to "+(m.outcome.winner==="a"?"side A":"side B");
function RecordedWinner({match,pairs}:{match:Match;pairs:string[]}){
  const {t,locale,game:localGame,message:localMessage}=useLiveLocale();
  return match.outcome?<MatchWinner name={pairs[match[outcomeWinner(match.outcome)]]} detail={outcomeText(match.outcome)}/>:<small>{t("Not scored")}</small>;
}
type CheckCourt=(edit:CourtEdit)=>Promise<{changes:CourtChange[]}|{error:string}>;
type ScheduleDraft={stage?:"knockout";date:string;start:string;minutes:number;courtIds:string[]};
type CheckSchedule=(draft:ScheduleDraft)=>Promise<{changes:CourtChange[];receipt:string}|{error:string}>;
type Send=(action:Record<string,unknown>,onSaved?:()=>void|Promise<void>)=>Promise<DelayResult<undefined>>;

function CheckIn({run,send,busy}:{run:Run;send:Send;busy:boolean}) {
  const {t,locale,game:localGame,message:localMessage}=useLiveLocale();
  const entrants=run.entrantKind==="singles"?"players":"pairs";
  const entrantType=run.entrantKind==="singles"?"球员":"双打组合";
  const [ids,setIds]=useState(run.state.checkedIn.filter(id=>run.candidates.some(p=>p.id===id)));
  const [advance,setAdvance]=useState<1|2>(run.state.poolAdvance??2);
  const [poolCount,setPoolCount]=useState<number>();
  const [seeds,setSeeds]=useState<string[]>([]);
  const seedOrder=seeds.length===ids.length&&seeds.every(id=>ids.includes(id))?seeds:ids;
  function moveSeed(index:number,delta:number){
    const other=index+delta;if(other<0||other>=seedOrder.length)return;
    const next=[...seedOrder];[next[index],next[other]]=[next[other],next[index]];setSeeds(next);
  }
  const dirty=JSON.stringify(ids)!==JSON.stringify(run.state.checkedIn);
  const ready=!dirty&&ids.length>=run.minPairs&&ids.length<=run.maxPairs&&run.registrationClosed&&!run.activeOffers;
  const counts=run.format?[]:run.poolFormat?livePoolCounts(ids.length):[1,...livePoolCounts(ids.length)];
  const suggested=run.poolFormat?suggestedLivePoolCount(ids.length):1;
  const chosen=poolCount!==undefined&&counts.includes(poolCount)?poolCount:suggested;
  return <section className="es-run-card">
    <div className="es-run-section-head"><div><p className="es-kicker">{t("01 · Check-in")}</p><h2>{locale==="zh-Hans"?entrantType+"签到":"Check in your "+entrants}</h2></div>
      <span className="es-pill">{locale==="zh-Hans"?`已选 ${ids.length} / ${run.candidates.length}`:`${ids.length} of ${run.candidates.length} selected`}</span></div>
    <p>{locale==="zh-Hans"?`仅显示已确认的${entrantType}。请勾选到场参赛者，并在锁定签表前保存。`:`Only confirmed ${entrants} are listed. Select those who are present and save before locking the draw.`}</p>
    {!run.candidates.length?<p>{locale==="zh-Hans"?`暂无已确认${entrantType}。`:`No confirmed ${entrants} yet.`}</p>:<fieldset className="es-choice-set" disabled={busy}>
      <legend>{run.entrantKind==="singles"?t("Confirmed players"):t("Confirmed pairs")}</legend><div className="es-choice-grid">{run.candidates.map(p=><label key={p.id}>
        <input type="checkbox" checked={ids.includes(p.id)} onChange={e=>setIds(e.target.checked?[...ids,p.id]:ids.filter(id=>id!==p.id))}/>{p.label}
      </label>)}</div>
    </fieldset>}
    {run.format&&!!ids.length&&<details><summary>{t("Review seed order")}</summary>
      <p>{t("Check-in order sets the initial seeds. Move players or pairs up or down before locking the bracket.")}</p>
      <ol className="es-run-matches">{seedOrder.map((id,index)=><li key={id}><span>{run.candidates.find(c=>c.id===id)?.label}</span>
        <div className="es-reg-actions"><button type="button" className="es-secondary" disabled={busy||index===0} onClick={()=>moveSeed(index,-1)} aria-label={locale==="zh-Hans"?`上移种子 ${index+1}`:"Move seed "+(index+1)+" up"}>{t("Move up")}</button>
          <button type="button" className="es-secondary" disabled={busy||index===seedOrder.length-1} onClick={()=>moveSeed(index,1)} aria-label={locale==="zh-Hans"?`下移种子 ${index+1}`:"Move seed "+(index+1)+" down"}>{t("Move down")}</button></div>
      </li>)}</ol>
    </details>}
    {!run.format&&<fieldset className="es-fields" disabled={busy}>
      <legend>{t("Pool draw")}</legend>
      {counts.length>0&&<><label>{t("Number of pools")}<select value={chosen} onChange={e=>setPoolCount(Number(e.target.value))}>
        {counts.map(count=><option key={count} value={count}>{count}{count===suggested?(locale==="zh-Hans"?"（建议）":" (suggested)"):""}</option>)}
      </select></label>
      <p>{Array.from({length:chosen},(_,i)=>Math.floor(ids.length/chosen)+(i<ids.length%chosen?1:0)).join(", ")} {locale==="zh-Hans"?`${entrantType}，分为 ${chosen} 个小组。`:`${entrants} across ${chosen} pools.`}</p></>}
      {run.poolFormat?<label>{t("Who advances?")}<select value={advance} onChange={e=>setAdvance(e.target.value==="1"?1:2)}><option value={2}>{t("Top two per pool")}</option><option value={1}>{t("Pool winners only")}</option></select></label>:<p>{t("Each group finishes with its own standings.")}</p>}
    </fieldset>}
    <div className="es-reg-actions">
      <button className="es-secondary" type="button" disabled={busy||!dirty} onClick={()=>send({action:"check-in",ids})}>{t("Save check-in")}</button>
      <button className="es-primary" type="button" disabled={busy||!ready} onClick={()=>{
        if(run.format&&!window.confirm(locale==="zh-Hans"?`确认这 ${ids.length} 个${entrantType}并生成淘汰赛签表？`:"Confirm these "+ids.length+" "+entrants+" and create the knockout draw?"))return;
        send({action:"lock",...(run.poolFormat?{advance,poolCount:chosen}:run.format?{seedOrder,confirmed:true}:{poolCount:chosen})});
      }}>{run.poolFormat||chosen>1?t("Generate pools"):t("Generate draw")}</button>
    </div>
    <p className="es-comp-help">{dirty?t("Save your check-in changes first."):ids.length<run.minPairs?locale==="zh-Hans"?`至少需要 ${run.minPairs} 个已签到的${entrantType}。`:"At least "+run.minPairs+" checked-in "+entrants+" are needed.":
      !run.registrationClosed?t("Generate the draw after the entry deadline."):run.activeOffers?t("Wait for active waitlist offers to be claimed or expire."):run.format?locale==="zh-Hans"?`将生成${t(standaloneName(run.format))}签表。排名最高的种子优先获得轮空。`:"This creates the "+standaloneName(run.format).toLowerCase()+" bracket. The highest seeds receive available byes.":t("Generating the draw finalises check-in. Groups stay editable until the first score is saved.")}</p>
  </section>;
}




function LiveMatchFormat({run,busy,send}:{run:Run;busy:boolean;send:Send}){
  const {t,locale,game:localGame,message:localMessage}=useLiveLocale();
  const current:MatchFormats=run.state.matchFormats??{pool:1,knockout:1};
  const stages=run.poolFormat?["pool","knockout"] as const:run.format?["knockout"] as const:["pool"] as const;
  const setup=run.draftMatchFormats;
  const changed=setup&&run.draftRulesPending;
  const frozen=run.state.matches.filter(m=>!canUpdateMatchRules(m)).length;
  return <details className="es-run-card">
    <summary>{t("Match scoring rules")}</summary>
    <ul>{stages.map(stage=><li key={stage}>{stage==="pool"?t("Pools"):t("Knockout default")} · {t(seriesLabel(current[stage]))} · {localGame(current.rules?.[stage]??{target:run.state.startingScore?.gameTo??11})}</li>)}</ul>
    <p>{t("Saving applies these rules to upcoming matches.")} {frozen>0?(locale==="zh-Hans"?`${frozen} 场已计分或进行中的比赛保留原规则。`:frozen+" scored or in-progress matches keep their match rules."):t("Use a match’s score form for a one-match exception.")}</p>
    {changed&&<section className="es-connected-help">
      <strong>{t("Setup has different scoring rules")}</strong>
      <ul>{stages.map(stage=><li key={stage}>{stage==="pool"?t("Pools"):t("Knockout default")} · {t(seriesLabel(setup[stage]))} · {localGame(setup.rules?.[stage]??{target:run.state.startingScore?.gameTo??11})}</li>)}
        {Object.entries(setup.rounds??{}).map(([key,value])=><li key={key}>{t(knockoutRuleLabels[key as keyof typeof knockoutRuleLabels])} · {t(seriesLabel(value.bestOf))} · {localGame(value.settings)}</li>)}</ul>
      {setup.thirdPlace&&<p>{t("Includes a third-place playoff.")}</p>}
      <button type="button" className="es-secondary" disabled={busy} onClick={()=>void send({action:"set-match-formats",formats:setup,eventRevision:run.eventRevision})}>{t("Apply setup rules to upcoming matches")}</button>
    </section>}
    <MatchFormatSettings key={JSON.stringify(current)} current={current} stages={stages} busy={busy}
      handicapTarget={run.state.startingScore?.gameTo} allowKnockoutRounds={run.poolFormat||run.format==="single-elimination"}
      label={t("Save rules for upcoming matches")} onSave={formats=>void send({action:"set-match-formats",formats})}/>
  </details>;
}

type CheckRehearsal=(proposal:CourtRehearsalProposal)=>Promise<{changes:CourtChange[]}|{error:string}>;
function LiveRehearsalReview({proposal,run,busy,check,apply,dismiss}:{proposal:CourtRehearsalProposal;run:Run;busy:boolean;check:CheckRehearsal;apply:()=>void;dismiss:()=>void}){
  const {t,locale,game:localGame,message:localMessage}=useLiveLocale();
  const [changes,setChanges]=useState<CourtChange[]>();
  const [checking,setChecking]=useState(false);
  const [problem,setProblem]=useState("");
  const stale=proposal.revision!==run.revision;
  return <aside className="es-connected-help" aria-label={t("Review rehearsal court changes")}>
    <h3>{t("Review rehearsal court changes")}</h3>
    <p>{t("No changes have been applied. Only the court and start time of upcoming matches can change.")}</p>
    {stale?<p role="alert">{t("Live has changed since this copy was made. Start a new rehearsal from Live before applying moves.")}</p>:
      <CourtChangeList state={run.state} changes={changes??proposal.batch.slots.flatMap(move=>{
        const m=run.state.matches.find(m=>m.id===move.match);
        return m?[{id:m.id,a:m.a,b:m.b,before:m.court&&m.time?{court:m.court,time:m.time}:undefined,after:move}]:[];
      })}/>}
    {problem&&<p className="es-error" role="alert">{problem}</p>}
    {!stale&&<button className="es-primary" type="button" disabled={busy||checking} onClick={async()=>{
      if(changes){apply();return;}
      setChecking(true);setProblem("");
      try{
        const result=await check(proposal);
        if("error" in result)setProblem(result.error);else setChanges(result.changes);
      }catch{setProblem("Couldn’t check the live schedule. Try again.");}
      finally{setChecking(false);}
    }}>{changes?t("Confirm and apply to Live"):checking?t("Checking live schedule…"):t("Check against Live")}</button>}
    <button className="es-back" type="button" disabled={busy||checking} onClick={dismiss}>{t("Dismiss rehearsal changes")}</button>
  </aside>;
}

// Use the same consent-gated public projection as the spectator page. The
// provisional podium never requests it, and a changed revision clears the data.
function OrganiserResultPodium({event,run,entries}:{event?:string;run:Run;entries:readonly PodiumEntry[]}){
  const {t,locale,game:localGame,message:localMessage}=useLiveLocale();
  const revision=run.publishedRevision===run.revision?run.revision:null;
  const key=event+":"+run.divisionId+":"+revision;
  const [data,setData]=useState<{key:string;identities:Record<number,PlayerIdentity[]>}>();
  useEffect(()=>{
    if(!event||revision===null)return;
    const abort=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event,division:run.divisionId,view:"published-portraits",revision:String(revision)}),{signal:abort.signal,cache:"no-store"})
      .then(async response=>{if(!response.ok)return;const result=await response.json();if(!abort.signal.aborted&&result.revision===revision)setData({key,identities:result.identities});}).catch(()=>{});
    return ()=>abort.abort();
  },[event,run.divisionId,key,revision]);
  return <ResultPodium entries={entries} division={run.name} provisional={revision===null} identities={revision!==null&&data?.key===key?data.identities:undefined}/>;
}

function DrawWorkspace({courtNavigation,run,eventId,initialMatch,panelOnly=false,onPanelClose,boardActions,rankingPreview,busy,send,controlledView,onView,connected=false,proposal,onProposal,onReviewCourtImpact,error,checkCourt,checkSchedule,editVenue,sharedVenue=false,guidedAllocation=false,courtFocus,onCourtFocus,onRehearse,rehearsalProposal,onRehearsalDismiss,checkRehearsal,onRehearsalApplied,suppressOverviewPrompt,overviewScoringLocked,scoreFocus}:{courtNavigation?:CourtBoardNavigation;scoreFocus?:ScoreFocus;panelOnly?:boolean;onPanelClose?:()=>void;boardActions?:MatchBoardActions;suppressOverviewPrompt?:boolean;overviewScoringLocked?:boolean;eventId?:string;initialMatch?:string;rankingPreview?:boolean;onRehearse?:()=>void;rehearsalProposal?:CourtRehearsalProposal;onRehearsalDismiss?:()=>void;checkRehearsal:CheckRehearsal;onRehearsalApplied?:()=>void;checkCourt:CheckCourt;checkSchedule:CheckSchedule;editVenue?:()=>void;sharedVenue?:boolean;guidedAllocation?:boolean;courtFocus:boolean;onCourtFocus?:(open:boolean)=>void;run:Run;busy:boolean;send:Send;controlledView?:LiveView;onView?:(v:LiveView)=>void;connected?:boolean;proposal?:CourtProposal;onProposal?:()=>void;onReviewCourtImpact?:()=>void;error?:string}) {
  const {t,locale,game:localGame,message:localMessage}=useLiveLocale();
  const [ownView,setOwnView]=useState<LiveView>("matches");
  const [scheduleOpen,setScheduleOpen]=useState(false);
  const view=controlledView??ownView;
  const setView=onView??setOwnView;
  const [pool,setPool]=useState(0);
  const [poolFocus,setPoolFocus]=useState("");
  const [courtEdit,setCourtEdit]=useState<string>();
  const [ownCourtDay,setOwnCourtDay]=useState("");
  const courtDay=courtNavigation?.day??ownCourtDay,setCourtDay=courtNavigation?.onDay??setOwnCourtDay;
  const [delayFor,setDelayFor]=useState<string>();
  const [scorePool,setScorePool]=useState<number>();
  const [scoreTab,setScoreTab]=useState<"matches"|"standings">("matches");
  const [matchFeedback,setMatchFeedback]=useState("");
  const [editing,setEditing]=useState<string|null>(initialMatch??null);
  const [matchTask,setMatchTask]=useState<"score"|"court"|"official"|"summary">("score");
  const [panelResults,setPanelResults]=useState(false);
  const [inlineResults,setInlineResults]=useState(false);
  function closeMatch(){setEditing(null);setMatchTask("score");onPanelClose?.();}
  function finishScore(m:Match){
    if(panelOnly&&matches.every(other=>other.id===m.id||!!other.outcome)&&(!poolKnockout||!!pools?.knockout)){
      setEditing(null);setPanelResults(true);
    }else closeMatch();
  }
  const [review,setReview]=useState(false);
  const [verified,setVerified]=useState<number>();
  const [confirmDraw,setConfirmDraw]=useState(false);
  const [swappedSeats,setSwappedSeats]=useState<(string|null)[]>();
  const [swapping,setSwapping]=useState(false);
  const [swapPositions,setSwapPositions]=useState<[string,string]>(["",""]);
  const [swapIssue,setSwapIssue]=useState("");
  const [drawMode,setDrawMode]=useState<LiveDrawMode>(run.state.knockoutSeeding??"random");
  const [drawPoints,setDrawPoints]=useState<Record<string,string>>({});
  const [scoreFilter,setScoreFilter]=useState<"pending"|"scored"|"all">("pending");
  const [matchSearch,setMatchSearch]=useState("");
  const [matchPool,setMatchPool]=useState("all");
  const [lastScoreFocus,setLastScoreFocus]=useState<ScoreFocus>();
  const [lastExactFocus,setLastExactFocus]=useState<ScoreFocus>();
  if(lastScoreFocus!==scoreFocus){
    setLastScoreFocus(scoreFocus);
    if(scoreFocus){setScoreTab("matches");setScoreFilter(scoreFocus.filter);setMatchSearch("");setMatchPool("all");}
  }
  const scoreHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    if(!scoreFocus||scoreFocus.matchId||view!=="matches"||panelOnly)return;
    scoreHeading.current?.focus({preventScroll:true});
    scoreHeading.current?.scrollIntoView({block:"nearest"});
  },[scoreFocus,view,panelOnly]);
  const matches=run.state.matches,pairs=run.state.pairs.map(p=>p.label),pools=run.state.pools;
  const poolKnockout=!!pools&&!pools.poolOnly;
  const tabs: (readonly [LiveView,string])[]=[["matches","Matches"],["pools",pools?"Pools":"Standings"],
    ...((poolKnockout||run.format)?[["knockout","Knockout"] as const]:[]),["results","Results"]];
  const poolMatches=matches.filter(m=>m.stage!=="knockout");
  const knockout=matches.filter(m=>m.stage==="knockout");
  const guided=useContext(GuidedStudioContext);
  const groupsLocked=groupScoresLocked(run.state);
  const groupCounts=run.format?[]:run.poolFormat?livePoolCounts(pairs.length):[1,...livePoolCounts(pairs.length)];
  const complete=matches.filter(m=>m.outcome).length;
  const scheduled=poolMatches.every(m=>m.outcome||m.time&&m.court);
  const closeoutLink=(file:"csv"|"json")=>eventId?endpoint+"?"+new URLSearchParams({event:eventId,division:run.divisionId,entrantKind:run.entrantKind,
    view:"export",file,...(run.format?{format:run.format}:{})}):undefined;
  const correctionMode=run.publishedRevision!==null&&run.publishedRevision!==run.revision;
  const canPublish=matches.length>0&&complete===matches.length&&(!poolKnockout||!!pools?.knockout)&&run.publishedRevision!==run.revision;
  const roundPoints=run.roundPoints;
  const poolProjection=(row:{entry:{pair:number}})=><RoundRankingLine entry={roundPoints?.entries[row.entry.pair]} showNext={false}/>;
  const tables=livePoolTables(run.state),table=tables[pool]??tables[0];
  const focusedPool=poolFocus!==""?tables[Number(poolFocus)]:undefined;
  const allPoolDone=!!pools&&tables.every(t=>t.complete);
  const awaitingDraw=poolKnockout&&allPoolDone&&!pools?.knockout;
  const choosingDraw=view==="knockout"&&awaitingDraw;
  const poolLabels=poolEntryLabels(pools?.groups);
  const codeForMatch=(m:Match)=>matchReference(run.slug,run.divisionId,m.id);
  const poolMatchup=(m:Match)=>m.pool===undefined?"":poolLabels.get(m.a)+" vs "+poolLabels.get(m.b);
  const winners=choosingDraw?liveKnockoutQualifiers(run.state,tables).filter(q=>q.place===1):[];
  const seedingPoints=drawMode==="seeded"?Object.fromEntries(winners.flatMap(q=>{
    const id=run.state.pairs[q.pair].id, value=drawPoints[id];
    return value!==undefined&&/^\d+$/.test(value)?[[id,Number(value)]]:[];
  })):undefined;
  const drawCheck=choosingDraw?checkLiveKnockout(run.state,drawMode,seedingPoints,swappedSeats):undefined;
  const adjusting=view==="knockout"&&canAdjustLiveKnockout(run.state);
  const adjustment=adjusting&&swappedSeats?reviewLiveKnockoutAdjustment(run.state,swappedSeats):undefined;
  const preview=adjustment?.draw??pools?.knockout??drawCheck?.draw;
  const reports=matches.filter(match=>match.officialReport&&!match.outcome);
  const readyMatch=matches.filter(m=>m.court&&!m.outcome&&m.a>=0&&m.b>=0)
    .sort((a,b)=>(((a.date??run.eventDate)+(a.time??""))).localeCompare((b.date??run.eventDate)+(b.time??"")))[0];
  const currentMatch=matches.find(m=>m.id===editing);
  const query=matchSearch.trim().toLocaleLowerCase();
  const visible=matches.filter(m=>m.a>=0&&m.b>=0&&
    (scoreFilter==="all"||Boolean(m.outcome)===(scoreFilter==="scored")||m.id===editing)&&
    (matchPool==="all"||String(m.pool)===matchPool||matchPool==="knockout"&&m.stage==="knockout")&&
    (!query||query.split(/\s+/).every(word=>(pairs[m.a]+" "+pairs[m.b]+" "+codeForMatch(m)+" "+poolMatchup(m)).toLocaleLowerCase().includes(word))));
  const mayRecordCompleted=(m:Match)=>!m.startedAt&&!m.official&&!m.rally&&!m.officialReport&&(!m.outcome||m.completedResult===true);
  const completedEntry=(m:Match)=>m.completedResult===true||mayRecordCompleted(m)&&(!m.court||!!overviewScoringLocked);
  const canEnter=(m:Match)=>m.a>=0&&m.b>=0&&
    (m.outcome?!!m.court||m.completedResult===true:completedEntry(m)||!!m.court&&!overviewScoringLocked);
  const canManageOfficial=(m:Match)=>canEnter(m)&&!!m.court&&!!m.time&&!completedEntry(m)&&!m.outcome&&(!run.format||isManagedPilotEvent(eventId??""));
  if(scoreFocus?.matchId&&lastExactFocus!==scoreFocus){
    setLastExactFocus(scoreFocus);
    const m=matches.find(item=>item.id===scoreFocus.matchId);
    const reason=scoreFocus.reason;
    const bookingRisk=reason==="court-conflict"||reason==="player-conflict"||reason==="rest-conflict"||reason==="referee-conflict";
    const valid=m&&!m.outcome&&(reason==="official-report"?Boolean(m.officialReport):
      reason==="official-flag"?Boolean(m.officialFlag)&&!m.officialReport:
      reason==="finished-without-result"?Boolean(m.finishedAt)&&!m.officialReport&&!m.officialFlag:
      bookingRisk?m.a>=0&&m.b>=0&&Boolean(m.court&&m.time)&&!m.finishedAt&&!m.officialReport&&!m.officialFlag:
      reason==="plan-booking"?m.a>=0&&m.b>=0&&!m.startedAt&&!m.finishedAt&&!matchInPlay(m)&&!m.officialReport&&!m.officialFlag&&!(m.court&&m.time)&&!courtMatchLocked(run.state,m):false);
    if(!m||!valid){setEditing(null);setMatchFeedback("This task changed. Refresh Event attention to see the current list.");}
    else{setMatchFeedback("");setEditing(m.id);setMatchTask(bookingRisk?(courtMatchLocked(run.state,m)?"summary":"court"):reason==="plan-booking"?"court":reason==="official-flag"?(canManageOfficial(m)?"official":"summary"):"score");}
  }
  const scoreLabel=(m:Match)=>m.outcome?"Correct score":m.officialReport?"Review report":completedEntry(m)?"Record result":"Enter score";
  const result=knockout.filter(m=>!m.placement).at(-1);
  const standingsPool=matchPool!=="all"&&matchPool!=="knockout"?Number(matchPool):scorePool??0;
  const scoreTable=tables[standingsPool]??tables[0];
  function stageLabel(m:Match){
    const key=knockoutRuleKey(run.state,m);
    return key?knockoutRuleLabels[key]:m.bracketPhase??(m.stage==="knockout"?"Knockout":(m.pool===undefined?"Round robin":poolName(m.pool))+" · Round "+m.round);
  }
  const setup=run.draftMatchFormats;
  const scoringInSetup=currentMatch&&setup&&canUpdateMatchRules(currentMatch)?
    configuredMatchFormat({...run.state,matchFormats:setup},currentMatch):undefined;
  const setupDiffers=!!(currentMatch&&scoringInSetup&&(
    scoringInSetup.bestOf!==matchBestOf(run.state,currentMatch)||
    gameRuleLabel(scoringInSetup.settings??{target:run.state.startingScore?.gameTo??11})!==gameRuleLabel(currentMatch.gameRules)
  ));
  const proposedMatch=proposal&&matchForCourtProposal(run.state,proposal);
  function openScore(id:string){if(!connected)setView("matches");setScoreTab("matches");const m=matches.find(match=>match.id===id);setMatchTask(m&&!canEnter(m)&&!courtMatchLocked(run.state,m)?"court":"score");setEditing(id);}
  function openMatchCourt(id:string){setMatchTask("court");setEditing(id);}
  function score(m:Match){
    const completed=m.outcome?m.completedResult===true:completedEntry(m);
    const boardNext=panelOnly&&m.id===initialMatch&&!completed&&!m.outcome&&!m.official&&!m.rally&&!m.officialReport&&!m.officialFlag?boardActions?.nextScore:undefined;
    const next=connected&&!panelOnly&&!completed&&!m.outcome&&!m.official&&!m.rally&&!m.officialReport&&!m.officialFlag&&m.court&&m.time?matches.filter(other=>other.id!==m.id&&other.stage===m.stage&&(other.courtId??other.court)===(m.courtId??m.court)&&(other.date??run.eventDate)===(m.date??run.eventDate)&&!!other.time&&other.time>m.time!&&!other.outcome&&!other.official&&!other.officialReport&&!other.rally&&!other.officialFlag&&!other.finishedAt&&canEnter(other)).sort((a,b)=>a.time!.localeCompare(b.time!))[0]:undefined;
    if(m.officialReport)return <OfficialScoreReview key={m.officialReport.id} match={m} busy={busy} send={command=>void send(command,()=>{if(command.action==="score")finishScore(m);else closeMatch();setScorePool(m.pool);})}/>;
    return <ScoreEditor key={JSON.stringify([m.id,matchBestOf(run.state,m),m.gameRules,m.outcome])} finalResult names={[pairs[m.a],pairs[m.b]]} gameRules={m.gameRules} format={matchBestOf(run.state,m)} allowException={!m.rally&&!m.acceptedOfficialReceipt} recordedException={!!m.scoreException} previous={m.outcome} matchCode={codeForMatch(m)} reviewCorrection={m.outcome?outcome=>reviewScoreCorrection(run.state,m.id,outcome):undefined} publicRevision={run.publishedRevision!==null} onRequestReview={run.scoreReviewRequests!==undefined?(outcome,reason)=>void send({action:"request-score-review",match:m.id,outcome,reason},()=>{setMatchFeedback("Review request recorded. The score, draw and published results are unchanged.");if(connected)setMatchTask("summary");}):undefined} busy={busy} completedResult={completed} confirmCompletedResult={completed&&!run.state.completedResultsConfirmed} nextLabel={boardNext?.label??(next?pairs[next.a]+" vs "+pairs[next.b]+" · "+next.time:undefined)} onSave={(outcome,reason,confirmed,exception,advance)=>{setVerified(undefined);send({action:"score",match:m.id,outcome,reason,...(m.outcome?{confirmedCorrectionImpact:true}:{}),...(exception?{scoreException:exception.format,exceptionReason:exception.reason}:{}),...(completed?{completedResult:true,confirmCompletedResult:confirmed}:{})},async()=>{
      if(m.outcome){setMatchFeedback("Correction saved · Standings and the draw have been updated."+(run.publishedRevision!==null?" Published results are unchanged until verified again.":""));setScorePool(m.pool);if(connected)setMatchTask("summary");else closeMatch();return;}
      if(advance&&boardNext){if(!await boardNext.advance())setMatchFeedback("Score saved. The next booking changed or could not be loaded. Close to check the court board.");return;}
      if(advance&&next){setEditing(next.id);setMatchTask("score");}else finishScore(m);setScorePool(m.pool);
      const roundDone=m.pool!==undefined&&poolMatches.filter(x=>x.pool===m.pool&&x.round===m.round&&x.id!==m.id).every(x=>x.outcome);
      setMatchFeedback(roundDone?poolName(m.pool!)+" · Round "+m.round+" complete.":"Score saved · Standings and progress updated.");
      if(!connected&&poolKnockout&&!pools?.knockout&&poolMatches.filter(x=>!x.outcome).length===1){setView("knockout");setReview(true);}
    });}} onCancel={closeMatch}/>;
  }
  const delayMatch=matches.find(m=>m.id===delayFor&&m.court&&m.time&&!courtMatchLocked(run.state,m));
  const courtKey=(m:Match)=>m.courtId??m.court;
  const courtDays=[...new Set([...run.venueDays,...matches.filter(m=>m.court&&m.time).map(m=>m.date??run.eventDate)])].sort();
  const shownDay=courtDays.includes(courtDay)?courtDay:courtDays[0];
  const dateMatches=matches.filter(m=>(m.date??run.eventDate)===shownDay);
  const firstPlayable=new Map<string,Match>();
  const busyCourts=new Set(matches.filter(matchInPlay).map(courtKey));
  if(connected&&view==="courts")for(const m of [...dateMatches].sort((a,b)=>(a.time??"").localeCompare(b.time??""))){
    const court=courtKey(m);
    if(court&&m.time&&!m.startedAt&&!m.outcome&&m.a>=0&&m.b>=0&&!firstPlayable.has(court))firstPlayable.set(court,m);
  }
  const poolNext=(poolMatches.some(m=>!m.court&&!m.outcome)?<WorkspaceNext
      title={t("Plan court assignments")} detail={t("Schedule upcoming matches to run the court board. You can record completed results from Overview.")}
      action={<button className="es-primary" type="button" onClick={()=>sharedVenue&&!guidedAllocation?setScheduleOpen(true):setView("courts")}>{guidedAllocation?t("Open court board"):t("Assign court times")}</button>}/>:
      awaitingDraw?<WorkspaceNext title={t("Pool play complete")} detail={t("Check the qualifiers before locking the knockout.")}
        action={<button className="es-primary" type="button" onClick={()=>{setView("knockout");setReview(true);}}>{t("Review knockout draw")}</button>}/>:
      canPublish?<WorkspaceNext title={t("Results ready")} detail={t("Review the scores and publish the results.")}
        action={<button className="es-primary" type="button" onClick={()=>setView("results")}>{t("Review results")}</button>}/>:
      readyMatch&&<WorkspaceNext title={t("Courts are assigned")} detail={t("Open Courts to start the next match or enter its score.")}
        action={<button className="es-primary" type="button" onClick={()=>setView("courts")}>{t("Open courts")}</button>}/>);
  const activeBoardActions=currentMatch?.id===initialMatch&&currentMatch&&boardActions?{...boardActions,
    move:!courtMatchLocked(run.state,currentMatch)?boardActions.move:undefined,
    delay:!courtMatchLocked(run.state,currentMatch)?boardActions.delay:undefined,
    estimate:matchInPlay(currentMatch)?boardActions.estimate:undefined}:undefined;
  const matchPanel=connected&&currentMatch&&<WorkspacePanel title={t(matchTask==="summary"?(currentMatch.outcome?"Match result":"Match details"):matchTask==="official"&&canManageOfficial(currentMatch)?"Match official":matchTask==="court"?(currentMatch.court?"Move match":"Assign court"):currentMatch.outcome?(canEnter(currentMatch)?"Correct a score":"Match result"):currentMatch.officialReport?"Review reported score":canEnter(currentMatch)?"Enter score":"Match details")} className="es-match-desk" busy={busy} onClose={closeMatch}>
      {activeBoardActions?.previousScore&&<p className="es-message" role="status">{t("Score saved ·")} {activeBoardActions.previousScore}</p>}
      <div className="es-connected-surface es-match-context">
        <p className="es-match-context-stage">{run.name} · {stageLabel(currentMatch)}{poolMatchup(currentMatch)&&" · "+poolMatchup(currentMatch)}</p>
        <div className="es-matchup" role="group" aria-label={t("Match players")}>
          <div className="es-matchup-side"><PlayerLabel name={pairs[currentMatch.a]??"Earlier match winner"} position={currentMatch.a*2}/></div>
          <span className="es-matchup-vs">{t("vs")}</span>
          <div className="es-matchup-side"><PlayerLabel name={pairs[currentMatch.b]??"Earlier match winner"} position={currentMatch.b*2}/></div>
        </div>
        <p className="es-match-context-court">{displayDate(currentMatch.date??run.eventDate)} · <strong>{currentMatch.court&&currentMatch.time?currentMatch.time+" · "+currentMatch.court:t("Court unassigned")}</strong></p>
        {(matchTask!=="score"||!canEnter(currentMatch)||currentMatch.officialReport)&&<p>{t(seriesLabel(matchBestOf(run.state,currentMatch)))} · {localGame(currentMatch.gameRules??{target:run.state.startingScore?.gameTo??11})}</p>}
        {currentMatch.officialFlag&&<p>{officialFlagLabel[currentMatch.officialFlag.kind]}</p>}
        {currentMatch.outcome?<RecordedWinner match={currentMatch} pairs={pairs}/>:<WorkspaceStatus tone="neutral">{currentMatch.officialReport?t("Awaiting score verification"):matchInPlay(currentMatch)?t("In play"):t("Needs score")}</WorkspaceStatus>}
      </div>
      {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
      <div className="es-reg-actions es-match-actions" role="group" aria-label={t("Match actions")}>
        {canEnter(currentMatch)&&<button type="button" className="es-secondary" aria-pressed={matchTask==="score"||matchTask==="official"&&!canManageOfficial(currentMatch)} disabled={busy} onClick={()=>setMatchTask("score")}>{currentMatch.outcome?t("Correct score"):t("Score")}</button>}
        {!courtMatchLocked(run.state,currentMatch)&&<button type="button" className="es-secondary" aria-pressed={matchTask==="court"} disabled={busy} onClick={()=>setMatchTask("court")}>{currentMatch.court?t("Change court"):t("Assign court")}</button>}
        {canManageOfficial(currentMatch)&&<button type="button" className="es-secondary" aria-pressed={matchTask==="official"} disabled={busy} onClick={()=>setMatchTask("official")}>{t("Official")}</button>}
      </div>
      <QuickMatchActions board={activeBoardActions} busy={busy} close={closeMatch}/>
      {run.scoreReviewRequests?.filter(item=>item.match===currentMatch.id).map(item=><section key={item.id} className="es-connected-surface" aria-label={t("Recorded score review request")}>
        <strong>{t("Review requested · score unchanged")}</strong><p>{outcomeText(item.previous)} → {outcomeText(item.proposed)}</p>
        <p>{item.reason}</p><small>{t("Receipt")} {item.id.slice(0,8).toUpperCase()} · {item.revision===run.revision?t("Current source revision"):t("Earlier source revision; recheck before any decision")}</small>
      </section>)}
      {matchFeedback&&<p role="status">{matchFeedback}</p>}
      {matchTask==="summary"?null:matchTask==="court"&&!courtMatchLocked(run.state,currentMatch)?<MatchCourtEditor key={currentMatch.id+":"+run.revision} match={currentMatch} state={run.state} busy={busy} check={checkCourt}
        savedCourts={run.venueCourts.filter(court=>run.venueWindows.some(window=>window.date===(currentMatch.date??run.eventDate)&&window.court===court.id))} editVenue={editVenue}
        apply={edit=>void send({action:"match-court",...edit,confirmed:true},()=>{setMatchTask("score");setMatchFeedback("Court schedule updated · "+edit.time+" on "+edit.court+".");})}/>:matchTask==="official"&&canManageOfficial(currentMatch)?
      <OfficialMatchControls key={currentMatch.id} match={currentMatch} busy={busy} expanded send={command=>void send(command)}/>:canEnter(currentMatch)?<>
      {completedEntry(currentMatch)&&<p>{t("Enter the final score from a match that has already been played.")}</p>}
      {setupDiffers&&scoringInSetup&&setup&&<div className="es-connected-help">
        <strong>{t("Different rules are saved in Prepare")}</strong>
        <p>{t(seriesLabel(scoringInSetup.bestOf))} · {localGame(scoringInSetup.settings??{target:run.state.startingScore?.gameTo??11})}</p>
        <button type="button" className="es-secondary" disabled={busy}
          onClick={()=>void send({action:"set-match-formats",formats:setup,eventRevision:run.eventRevision})}>{t("Apply saved rules to upcoming matches")}</button>
      </div>}
      {roundPoints&&<MatchRankingPreview preview={roundPoints} match={currentMatch} names={pairs}/>}
      {isManagedPilotEvent(eventId??"")&&currentMatch.time&&currentMatch.court&&!completedEntry(currentMatch)&&!currentMatch.startedAt&&!currentMatch.outcome&&
        <button className="es-secondary" type="button" disabled={busy} onClick={()=>void send({action:"start-match",match:currentMatch.id})}>{t("Start match")}</button>}
      {score(currentMatch)}
      </>:<p>{currentMatch.a<0||currentMatch.b<0?t("Waiting for the players to qualify from earlier matches."):t("This match cannot be scored here. The draw or match is locked.")}</p>}
      <MatchActions key={currentMatch.id} code={codeForMatch(currentMatch)} board={activeBoardActions} busy={busy} close={closeMatch}/>
    </WorkspacePanel>;
  const completedPodium=matches.length>0&&complete===matches.length&&(!poolKnockout||!!pools?.knockout)?individualPodium(publicRun(run.state,pools?tables.map(table=>({name:table.name,advances:table.advances,rows:table.rows.map(({entry,...row})=>({pair:entry.pair,...row}))})):undefined)):[];
  const resultsPanel=<section className="es-run-card" id="es-selected-division-results" tabIndex={-1}>
      <h2>{correctionMode?t("Review corrected results"):t("Review final results")}</h2>
      {guided&&<dl className="es-studio-facts" aria-label={t("Results at a glance")}>
        <div><dt>{t("Matches scored")}</dt><dd>{complete} {t("of")} {matches.length}</dd></div>
        <div><dt>{t("Public record")}</dt><dd>{correctionMode?t("Previous results still public"):run.publishedRevision!==null?t("Results public"):t("Not published")}</dd></div>
        <div><dt>{t("Next step")}</dt><dd>{canPublish?t("Verify and publish"):run.publishedRevision!==null?t("Review closeout"):t("Finish competition")}</dd></div>
      </dl>}
      {connected&&correctionMode&&<div className="es-connected-columns">
        <section className="es-connected-surface"><h3>{t("Live record")}</h3><p>{t("Corrections saved, not public yet.")}</p>
          {result?.outcome&&<RecordedWinner match={result} pairs={pairs}/>}</section>
        <section className="es-connected-surface"><h3>{t("What players see")}</h3><p>{t("The last published version remains visible.")}</p>
          {run.publicFinal?.outcome&&<strong>{describe(run.publicFinal)}</strong>}</section>
      </div>}
      {run.publishedRevision!==null&&<Link href={"/events/"+run.slug+"/results/"+run.divisionId}>{t("View public results")}</Link>}
      {correctionMode&&<p>{t("The last verified version stays public until you publish these corrections.")}</p>}
      <OrganiserResultPodium event={eventId} run={run} entries={completedPodium}/>
      {result?.outcome&&!correctionMode&&!completedPodium.length&&<div><p>{t("Final")}</p><RecordedWinner match={result} pairs={pairs}/></div>}
      {canPublish&&<details><summary>{t("Review all")} {complete} {t("match results")}</summary>
        <ul className="es-run-matches">{matches.filter(m=>m.outcome).map(m=><li key={m.id}>
          <p>{stageLabel(m)} · {codeForMatch(m)}</p><strong>{pairs[m.a]} {t("vs")} {pairs[m.b]}</strong>
          <RecordedWinner match={m} pairs={pairs}/>
        </li>)}</ul>
      </details>}
      {!canPublish?<p>{!matches.length||complete<matches.length||poolKnockout&&!pools?.knockout?t("Finish the competition and record all scores before publishing."):t("This version is already public.")}</p>:<>
        <p>{t("Publishing shares display names, scores and standings.")} {isManagedPilotEvent(eventId??"")?" This pilot does not award ranking points or create official sporting records.":run.externalRoster?" Organiser-entered players can claim verified records on Passport. No ranking points are awarded.":" Eligible doubles results may show provisional points in Passport. This does not publish official rankings."}</p>
        <label className="es-run-toggle"><input type="checkbox" checked={verified===run.revision} disabled={busy} onChange={e=>setVerified(e.target.checked?run.revision:undefined)}/>{t("I’ve checked the match outcomes and standings.")}</label>
        <button className="es-primary" type="button" disabled={verified!==run.revision||busy} onClick={()=>{setVerified(undefined);send({action:"publish",confirmed:true},()=>setInlineResults(true));}}>
          {correctionMode?t("Publish corrected results"):t("Publish verified results")}</button>
      </>}
      {eventId&&rankingPreview&&<RankingPreview event={eventId} division={run.divisionId} revision={run.revision}/>}
      {!!run.provisionalPublications?.length&&<details><summary>{t("Provisional points history")}</summary>
        <p>{t("Recent published editions. Only the current edition counts. These are not official ranking points.")}</p>
        <ul>{run.provisionalPublications.map(({revision,replaces,edition})=><li key={revision}>
          <strong>{t("Revision")} {revision} · {revision===run.publishedRevision?t("Current"):t("Superseded")}</strong>
          <p>{edition.tier} · {edition.season} · {edition.fieldSize} {t("pairs")}{replaces!==null?" · Replaces revision "+replaces:""}</p>
          {Object.keys(edition.awards).length>0?<details><summary>{t("View pair estimates")}</summary><ul>
            {Object.entries(edition.awards).map(([pair,award])=><li key={pair}>{pairs[Number(pair)]} · {award.points} {t("points")}</li>)}
          </ul></details>:<p>{t("No provisional estimates for this edition.")}</p>}
        </li>)}</ul>
      </details>}
      {!!run.scoreReviewRequests?.length&&<section className="es-connected-surface" aria-label={t("Score review requests")}>
        <h3>{t("Score review requests")}</h3><p>{t("Requests are recorded for the tournament desk. They do not change sporting records or publish results.")}</p>
        <ul className="es-run-matches">{run.scoreReviewRequests.map(item=><li key={item.id}>
          <strong>{item.names.join(" vs ")}</strong><p>{outcomeText(item.previous)} → {outcomeText(item.proposed)} · {item.reason}</p>
          <small>{t("Receipt")} {item.id.slice(0,8).toUpperCase()} · {item.revision===run.revision?t("Recorded"):t("Source revision changed")}</small>
          {matches.some(m=>m.id===item.match)&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>{setPanelResults(false);openScore(item.match);}}>{t("Open match")}</button>}
        </li>)}</ul>
      </section>}
      {!!run.corrections.length&&<details><summary>{t("Recent corrections")}</summary><ul>{run.corrections.map(c=><li key={c.revision}>
        <strong>{t("Match")} {c.match}</strong> · {run.publishedRevision!==null&&c.revision<=run.publishedRevision?t("Recorded before latest publication"):t("Not published yet")}
        {c.previous&&c.outcome&&<p>{c.previous.kind==="walkover"?"Walkover · side "+c.previous.winner.toUpperCase():outcomeText(c.previous)} → {c.outcome.kind==="walkover"?"Walkover · side "+c.outcome.winner.toUpperCase():outcomeText(c.outcome)}</p>}
        <p>{c.reason} {t("· Revision")} {c.revision}</p>
      </li>)}</ul></details>}
      {run.publishedRevision!==null&&eventId&&<section className="es-run-closeout" aria-label={t("Division closeout")}>
        <h3>{t("Division closeout")}</h3><p>{t("CSV contains the verified matches. The private organiser audit includes corrections and publication history.")}</p>
        {correctionMode&&<p>{t("The CSV still contains the last verified results. Unpublished changes appear only in the organiser audit.")}</p>}
        <div className="es-reg-actions">
          <a className="es-secondary" href={closeoutLink("csv")} download>{t("Download verified matches (CSV)")}</a>
          <a className="es-secondary" href={closeoutLink("json")} download>{t("Download organiser audit (JSON)")}</a>
        </div>
      </section>}
    </section>;
  if(panelOnly)return panelResults?<WorkspacePanel title={t("Division results")} busy={busy} onClose={closeMatch}>{resultsPanel}</WorkspacePanel>:
    matchPanel||<WorkspacePanel title={t("Match unavailable")} onClose={closeMatch}><p>{t("This match is no longer available in the current draw.")}</p></WorkspacePanel>;
  return <>
    {connected&&matchFeedback&&view!=="pools"&&<div className="es-score-update"><p role="status">{matchFeedback}</p>
      {scorePool!==undefined&&<button className="es-secondary" onClick={()=>{setView("matches");setScoreTab("standings");requestAnimationFrame(()=>document.getElementById("es-score-standings")?.scrollIntoView({block:"nearest"}));}}>{t("View updated standings")}</button>}</div>}
    {matchPanel}
    {connected&&poolKnockout&&(view==="pools"||view==="knockout")&&<nav className="es-draw-stage-nav" aria-label={t("Draw stage")}>
      <button type="button" className="es-secondary" aria-pressed={view==="pools"} onClick={()=>setView("pools")}>{t("Pools")}</button>
      <button type="button" className="es-secondary" aria-pressed={view==="knockout"} onClick={()=>setView("knockout")}>{t("Knockout")}</button>
    </nav>}
    {!connected&&<nav className="es-studio-sections" aria-label={t("Live division views")}>{tabs.map(([key,label])=><button type="button" className="es-section-tab" key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{label}</button>)}</nav>}
    {connected&&(view==="matches"||view==="courts"||view==="results")&&reports.length>0&&<section className="es-run-card" aria-label={t("Scores to verify")}>
      <h2>{t("Scores to verify")}</h2>
      <ul className="es-run-matches">{reports.map(match=><li key={match.id}>
        <p>{match.court} · {pairs[match.a]} {t("vs")} {pairs[match.b]} · {outcomeText(match.officialReport!.outcome)}</p>
        <button type="button" className="es-secondary" onClick={()=>openScore(match.id)}>{t("Verify score")}</button>
      </li>)}</ul>
    </section>}
    {view==="matches"&&<>
      {connected&&(canPublish||inlineResults)&&resultsPanel}
      {connected&&!canPublish&&!inlineResults&&run.publishedRevision!==null&&<button className="es-secondary" type="button" onClick={()=>setInlineResults(true)}>{t("View verified results here")}</button>}
      {!connected&&currentMatch?<section className="es-run-card" aria-labelledby="es-score-heading"><h2 id="es-score-heading">{currentMatch.outcome?t("Correct a score"):t("Enter score")}</h2>
        <p>{currentMatch.pool===undefined?(currentMatch.bracketPhase??(currentMatch.stage==="knockout"?"Knockout":"Round robin")):poolName(currentMatch.pool)} · {currentMatch.time} · {currentMatch.court}</p>{score(currentMatch)}</section>:
      !suppressOverviewPrompt&&!(connected&&canPublish)&&<div className={connected&&awaitingDraw?"es-connected-milestone":undefined}><WorkspaceNext
        title={canPublish?t("Results ready"):awaitingDraw?t("Pool play complete"):readyMatch?t("Next score"):matches.some(m=>!m.court&&!m.outcome)?t("Assign courts"):t("Matches complete")}
        detail={canPublish?(connected?"Review the recorded scores above before making results public.":"Review the recorded scores before making results public."):awaitingDraw?t("Review who advances, then confirm the knockout draw."):
          readyMatch?pairs[readyMatch.a]+" vs "+pairs[readyMatch.b]+" · "+readyMatch.time+" · "+readyMatch.court:
          matches.some(m=>!m.court&&!m.outcome)?t("Give unscheduled matches a court and time before scoring."):t("The latest verified results are available in Results.")}
        action={canPublish?(connected?undefined:<button className="es-primary" onClick={()=>setView("results")}>{t("Review results")}</button>):
          awaitingDraw?<button className="es-primary" onClick={()=>{setView("knockout");setReview(true);}}>{connected?t("Review draw preview"):t("Review qualifiers")}</button>:
          readyMatch?<button className="es-primary" onClick={()=>openScore(readyMatch.id)}>{t("Enter score")}</button>:
          connected&&matches.some(m=>!m.court&&!m.outcome)?<button className="es-primary" onClick={()=>setView("courts")}>{t("Open courts")}</button>:
          connected&&run.publishedRevision!==null?<button className="es-primary" onClick={()=>setView("results")}>{t("View results")}</button>:undefined}/></div>}
      {!connected&&!complete&&<section className="es-run-card"><h2>{pools?t("Schedule pool matches"):t("Assign courts")}</h2>
        <RunSchedule key="pool" busy={busy} scheduled={scheduled} send={send} run={run} check={checkSchedule} editVenue={editVenue}/></section>}
      {scoreTable&&<div className="es-result-tabs es-score-mobile-tabs" role="group" aria-label={t("Match desk view")}>
        <button type="button" className="es-secondary" aria-pressed={scoreTab==="matches"} onClick={()=>setScoreTab("matches")}>{t("Matches")}</button>
        <button type="button" className="es-secondary" aria-pressed={scoreTab==="standings"} onClick={()=>setScoreTab("standings")}>{t("Standings")}</button>
      </div>}
      <div className={"es-score-workspace"+(scoreTable?" es-score-with-standings es-score-show-"+scoreTab:"")}>
      <section className="es-run-card es-result-desk" aria-labelledby="es-result-desk-heading">
        <div className="es-run-section-head"><h2 id="es-result-desk-heading" ref={scoreHeading} tabIndex={-1}>{t("Matches")}</h2><WorkspaceStatus>{complete} {t("of")} {matches.length} {t("scored")}</WorkspaceStatus></div>
        {(pools?.knockout||run.format)&&knockout.some(m=>!m.court&&!m.outcome)&&<p>{t("Use Draw to schedule upcoming knockout matches.")}</p>}
        <div className="es-result-filters">
          <label>{t("Find a match")}<input type="search" value={matchSearch} onChange={e=>setMatchSearch(e.target.value)} placeholder={t("Player, pool label or match code")}/></label>
          {!!tables.length&&<label>{t("Pool or stage")}<select value={matchPool} onChange={e=>setMatchPool(e.target.value)}>
            <option value="all">{t("All pools and rounds")}</option>{tables.map((t,i)=><option key={t.name} value={i}>{t.name}</option>)}
            {!!knockout.length&&<option value="knockout">{t("Knockout")}</option>}
          </select></label>}
          <div className="es-result-tabs" role="group" aria-label={t("Filter match results")}>
            {([["pending","Needs score"],["scored","Scored"],["all","All matches"]] as const).map(([value,label])=>
              <button key={value} type="button" className="es-secondary" aria-pressed={scoreFilter===value} onClick={()=>setScoreFilter(value)}>{label}</button>)}
          </div>
        </div>
        {!visible.length&&<p role="status">{t("No matches in this view.")}</p>}
        <ul className="es-result-matches">{visible.map(m=><li key={m.id} data-match-id={m.id}>
          <div className="es-result-match-top"><span>{stageLabel(m)}{poolMatchup(m)&&" · "+poolMatchup(m)}</span>
            <WorkspaceStatus tone={m.outcome?"ready":"neutral"}>{m.outcome?t("Scored"):m.officialReport?t("Awaiting verification"):t("Needs score")}</WorkspaceStatus>
          </div>
          <div className="es-result-match-main"><div className="es-result-sides">
            {connected?<button type="button" className="es-match-title" disabled={busy} onClick={()=>openScore(m.id)}><strong><PlayerLabel name={pairs[m.a]} position={m.a*2}/></strong><strong><PlayerLabel name={pairs[m.b]} position={m.b*2}/></strong></button>:<><strong><PlayerLabel name={pairs[m.a]} position={m.a*2}/></strong><strong><PlayerLabel name={pairs[m.b]} position={m.b*2}/></strong></>}
            {m.outcome&&<RecordedWinner match={m} pairs={pairs}/>}
          </div>
          <div className="es-reg-actions">
            {canEnter(m)&&<button className={m.outcome?"es-secondary":"es-primary"} type="button" disabled={busy} onClick={()=>openScore(m.id)}>{scoreLabel(m)}</button>}
            {connected&&!courtMatchLocked(run.state,m)&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>openMatchCourt(m.id)}>{m.court?t("Change court"):t("Assign court")}</button>}
          </div></div>
          <div className="es-result-match-footer">
            <span>{codeForMatch(m)}</span>
            <span>{m.court&&m.time?(m.date?displayDate(m.date)+" · ":"")+m.time+" · "+m.court:t("Court unassigned")}</span>
            <span>{t(seriesLabel(matchBestOf(run.state,m)))} · {localGame(m.gameRules)}{m.scoreException?" · Match exception":""}</span>
            {m.officialFlag&&<span>{officialFlagLabel[m.officialFlag.kind]}</span>}
            {!canEnter(m)&&!m.outcome&&overviewScoringLocked&&<span>{t("Court scoring locked")}</span>}
          </div>
        </li>)}</ul>
      </section>
      {scoreTable&&<aside className="es-run-card es-score-standings" id="es-score-standings" aria-label={t("Standings next to scoring")}>
        <h2>{t("Standings")}</h2>
        <label>{t("Pool standings")}<select value={tables.indexOf(scoreTable)} onChange={e=>setMatchPool(e.target.value)}>
          {tables.map((t,i)=><option key={t.name} value={i}>{t.name}</option>)}
        </select></label>
        <p>{scoreTable.played} {t("of")} {scoreTable.total} {t("matches scored")}{scoreTable.advances>0?" · Top "+scoreTable.advances+" advance":""}</p>
        <LeagueTable compactGames rows={scoreTable.rows} scoring={run.state.scoring??DEFAULT_POOL_SCORING} complete={scoreTable.complete}
          title={scoreTable.name+" standings"} advances={new Set(scoreTable.rows.slice(0,scoreTable.advances).map(r=>r.entry.id))}/>
      </aside>}
      </div>
    </>}
    {view==="courts"&&<section className="es-run-card es-live-court-board"><h2>{t("Court board")}</h2>
      <p>{run.eventDate} · {run.timezone}</p>
      {onRehearse&&<button className="es-secondary" type="button" disabled={busy} onClick={onRehearse}>{t("Rehearse from current live state")}</button>}
      {rehearsalProposal&&<LiveRehearsalReview key={rehearsalProposal.revision+":"+JSON.stringify(rehearsalProposal.batch)} proposal={rehearsalProposal}
        run={run} busy={busy} check={checkRehearsal} dismiss={()=>onRehearsalDismiss?.()}
        apply={()=>send({action:"rehearsal-courts",sourceRevision:rehearsalProposal.revision,batch:rehearsalProposal.batch,confirmed:true},onRehearsalApplied)}/>}
      {proposal&&<aside className="es-connected-help" aria-label={t("Rehearsal court proposal")}>
        <h3>{t("Review the rehearsal move")}</h3>
        <p>{proposedMatch?pairs[proposedMatch.a]+" vs "+pairs[proposedMatch.b]:t("No matching live pool fixture.")}</p>
        <p>{proposal.date} · {proposal.court} · {formatClock(proposal.start)}{t(". No live change has been applied.")}</p>
        <button className="es-primary" type="button" disabled={busy||!proposedMatch||!scheduled||complete>0}
          onClick={()=>send({action:"proposed-court-move",proposal,confirmed:true},onProposal)}>{t("Check and apply to live schedule")}</button>
        <button className="es-back" type="button" onClick={onProposal}>{t("Dismiss proposal")}</button>
      </aside>}
      {connected&&<div className="es-court-board-control">
        {(courtFocus||matches.some(m=>!m.outcome&&(!m.court||!m.time)))&&<button className="es-secondary" type="button" onClick={()=>onCourtFocus?.(!courtFocus)}>
          {courtFocus?t("Back to court timeline"):"Needs a court · "+matches.filter(m=>!m.outcome&&(!m.court||!m.time)).length}
        </button>}
        {awaitingDraw&&<button className="es-primary" type="button" onClick={()=>{setView("knockout");setReview(true);}}>{t("Review draw")}</button>}
      </div>}
      {connected&&courtFocus&&<ul className="es-run-matches es-unassigned-matches">{matches.filter(m=>!m.outcome&&(!m.court||!m.time)).map(m=><li key={m.id}>
        <strong><PlayerLabel name={pairs[m.a]??"Earlier match winner"}/> {t("vs")} <PlayerLabel name={pairs[m.b]??"Earlier match winner"}/></strong>
        <button className="es-secondary" type="button" onClick={()=>{setScorePool(undefined);setMatchFeedback("");setCourtEdit(m.id);}}>{t("Assign court")}</button>
      </li>)}</ul>}
      {connected&&courtFocus&&matches.every(m=>m.outcome||m.court&&m.time)&&<p>{t("All remaining matches have a court and time.")}</p>}
      {connected&&!courtFocus&&courtDays.length>1&&<label>{t("Division match day")} <select value={shownDay} onChange={e=>setCourtDay(e.target.value)}>
        {courtDays.map(d=><option key={d} value={d}>{displayDate(d)}</option>)}</select></label>}
      {connected&&!courtFocus&&<CourtTimeline courtFilter={courtNavigation?.court} onCourtFilter={courtNavigation?.onCourt} courtChoices={run.venueCourts} items={dateMatches.flatMap(m=>m.time&&m.court?[{id:m.id,time:m.time,court:m.court,courtId:m.courtId??run.venueCourts.find(c=>c.name===m.court)?.id,matchCode:codeForMatch(m),
        title:(pairs[m.a]??"Earlier match winner")+" vs "+(pairs[m.b]??"Earlier match winner"),state:m.outcome?"Finished" as const:m.finishedAt?"Awaiting score" as const:matchInPlay(m)?"In play" as const:"Upcoming" as const,
        delay:!busy&&!courtMatchLocked(run.state,m)?()=>{setMatchFeedback("");setDelayFor(m.id);}:undefined,
        note:m.officialFlag?officialFlagLabel[m.officialFlag.kind]:m.officialReport?"Score awaiting verification":undefined,
        open:()=>openScore(m.id),
        action:<div className="es-court-fixture-actions">
          {!courtMatchLocked(run.state,m)&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>setCourtEdit(m.id)}>{t("Move")}</button>}
          {m===firstPlayable.get(courtKey(m)!)&&!busyCourts.has(courtKey(m))&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>send({action:"start-match",match:m.id},()=>{setScorePool(undefined);setMatchFeedback("Match marked in play.");})}>{t("Start match")}</button>}
          {m.a>=0&&m.b>=0&&(!m.outcome||m.stage==="knockout"||!pools?.knockout)&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>openScore(m.id)}>{m.outcome?t("Correct score"):m.officialReport?t("Review report"):t("Enter score")}</button>}
          {m.outcome&&<RecordedWinner match={m} pairs={pairs}/>}
        </div>}]:[])}/>}
      {delayMatch&&<CourtDelayPanel key={delayMatch.id+":"+run.revision} court={delayMatch.court!} time={delayMatch.time!}
        scope="This checks later matches on this court in the selected division. Other divisions stay put."
        onClose={()=>setDelayFor(undefined)}
        preview={async minutes=>{
          const edit=delayEdit(run.state,delayMatch,minutes);
          if("error" in edit)return edit;
          const result=await checkCourt(edit.value);
          return "error" in result?result:{value:delayReview(run.state,result.changes)};
        }}
        confirm={async(minutes,review)=>{
          const edit=delayEdit(run.state,delayMatch,minutes);
          if("error" in edit)return edit;
          return send({action:"match-court",...edit.value,confirmed:true},()=>{
            setDelayFor(undefined);setMatchFeedback("Live schedule updated. "+review.changes.length+" "+(review.changes.length===1?"match moved.":"matches moved."));
          });
        }}/>}
      {!connected&&<div className="es-connected-courts">{[...new Set(matches.flatMap(m=>m.court?[m.court]:[]))].sort().map(court=>{
        const fixtures=matches.filter(m=>m.court===court).sort((a,b)=>(a.time??"").localeCompare(b.time??""));
        return <article className={"es-connected-court"+(proposal?.court===court?" es-connected-picked":"")} key={court}><h3>{court}</h3><ol>
        {fixtures.map(m=><li key={m.id} className="es-court-fixture">
          <strong>{m.time} · {m.pool!==undefined?poolName(m.pool):m.bracketPhase??(m.stage==="knockout"?"Knockout":"Round robin")}</strong>
          <p><PlayerLabel name={pairs[m.a]??"Earlier match winner"}/> {t("vs")} <PlayerLabel name={pairs[m.b]??"Earlier match winner"}/></p>
          {m.outcome&&<RecordedWinner match={m} pairs={pairs}/>}
          <div className="es-court-fixture-actions">
            {m.a>=0&&m.b>=0&&(!m.outcome||m.stage==="knockout"||!pools?.knockout)&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>openScore(m.id)}>{m.outcome?t("Correct score"):m.officialReport?t("Review report"):t("Enter score")}</button>}
          </div>
        </li>)}</ol></article>;})}</div>}
      {connected&&matches.every(m=>!m.court)&&!courtFocus&&<p>{t("No court times yet. Open")} <strong>{t("Needs a court")}</strong> {t("to assign individual matches, or generate the schedule below.")}</p>}
      {courtEdit&&matches.find(m=>m.id===courtEdit)&&<WorkspacePanel title={matches.find(m=>m.id===courtEdit)?.court?t("Move match"):t("Assign court")} busy={busy} onClose={()=>setCourtEdit(undefined)}>
        {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
        <MatchCourtEditor key={courtEdit+":"+run.revision} match={matches.find(m=>m.id===courtEdit)!} state={run.state} busy={busy} check={checkCourt}
          savedCourts={run.venueCourts.filter(court=>run.venueWindows.some(window=>window.date===(matches.find(m=>m.id===courtEdit)?.date??run.eventDate)&&window.court===court.id))} editVenue={editVenue}
          apply={edit=>send({action:"match-court",...edit,confirmed:true},()=>{setCourtEdit(undefined);setMatchFeedback("Court schedule updated · "+edit.time+" on "+edit.court+".");})}/>
      </WorkspacePanel>}
      {!run.format&&!poolMatches.some(m=>m.startedAt||m.outcome&&!m.completedResult)&&!pools?.knockout&&<details open={!connected&&!scheduled||undefined}><summary>{scheduled?t("Change court assignments"):t("Assign courts")}</summary>
        <RunSchedule busy={busy} scheduled={scheduled} send={send} run={run} check={checkSchedule} editVenue={editVenue}/></details>}
      {(pools?.knockout||run.format)&&knockout.some(m=>!m.court)&&<button type="button" className="es-primary" onClick={()=>setView("knockout")}>{t("Schedule the knockout")}</button>}
    </section>}
    {view==="pools"&&groupCounts.length>0&&<EditGroups entries={pairs.map((name,i)=>({id:String(i),name,...(groupsLocked?{code:poolLabels.get(i)}:{})}))}
      groups={(groupsLocked&&pools?tables.map(table=>table.rows.map(row=>row.entry.pair)):pools?.groups??[pairs.map((_,i)=>i)]).map(group=>group.map(String))}
      counts={groupCounts} maxSize={16} revision={run.revision} locked={groupsLocked} busy={busy}
      key={run.divisionId} heading={pools?t("All pools"):t("Round robin")} cards={tables} poolIdPrefix="es-live-pool-"
      onViewPool={connected&&pools?index=>setPoolFocus(String(index)):undefined} next={connected?poolNext:undefined}
      standing={(id,index)=>{
        const table=tables[index],place=table?.rows.findIndex(row=>row.entry.pair===Number(id))??-1;
        const row=table?.rows[place];
        return row&&row.played>0?<small>{row.wins} {t("wins ·")} {row.leaguePoints} {t("pts")}{table.complete&&place<table.advances&&<> · <span>{t("Advances")}</span></>}</small>:null;
      }}
      scoring={run.state.scoring} rankByWins={!pools&&!run.poolFormat}
      legacyRule={!pools&&!run.poolFormat?t("Overall point difference. Equal records share a place."):run.state.matchFormats?
        t("Overall point difference, then a recorded draw."):t("Head-to-head, then capped point difference between tied entries, then a recorded draw.")}
      fixtures={matches.map(match=>({a:String(match.a),b:String(match.b),active:!!(match.startedAt||match.finishedAt),
        courts:match.court?1:0,hasSetup:!!match.official}))}
      onApply={async(groups,basis,poolScoring)=>{
        const result=await send({action:"edit-groups",groups,basis,poolScoring},()=>{setPoolFocus("");setPool(0);});
        return "error" in result?result.error:undefined;
      }}/>}
    {view==="pools"&&sharedVenue&&scheduleOpen&&!poolMatches.some(m=>m.startedAt||m.outcome&&!m.completedResult)&&!pools?.knockout&&<section className="es-run-card">
      <RunSchedule busy={busy} scheduled={scheduled} send={(command)=>send(command,()=>setScheduleOpen(false))} run={run} check={checkSchedule} editVenue={editVenue}/>
    </section>}
    {view==="pools"&&connected&&pools&&<>
      <RoundRankingNote preview={roundPoints} awaitingDraw={awaitingDraw}/>
      {focusedPool&&<WorkspacePanel title={focusedPool.name} onClose={()=>setPoolFocus("")}>
        <p>{focusedPool.rows.length} {run.entrantKind==="singles"?t("players"):t("pairs")}{focusedPool.advances>0?" · "+focusedPool.advances+" advance":""}</p>
        <RoundRankingNote preview={roundPoints} awaitingDraw={awaitingDraw}/>
        <LeagueTable projection={roundPoints?poolProjection:undefined} rows={focusedPool.rows} title={focusedPool.name+" standings"} scoring={run.state.scoring??DEFAULT_POOL_SCORING} complete={focusedPool.complete}
          advances={new Set(focusedPool.rows.slice(0,focusedPool.advances).map(r=>r.entry.id))}/>
        <details><summary>{t("Pool matches")}</summary><ul className="es-run-matches">{poolMatches.filter(m=>m.pool===Number(poolFocus)).map(m=><li key={m.id}>
          <p>{poolMatchup(m)} · {codeForMatch(m)}</p><button type="button" className="es-match-title" disabled={busy} onClick={()=>{setPoolFocus("");openScore(m.id);}}><PlayerLabel name={pairs[m.a]} position={m.a*2}/> {t("vs")} <PlayerLabel name={pairs[m.b]} position={m.b*2}/></button><RecordedWinner match={m} pairs={pairs}/>
          {m.court&&m.time&&!pools.knockout&&<button className="es-secondary" type="button" disabled={busy}
            onClick={()=>{setPoolFocus("");openScore(m.id);}}>{m.outcome?t("Correct score"):m.officialReport?t("Review report"):t("Enter score")}</button>}
        </li>)}</ul></details>
        {onReviewCourtImpact&&<button className="es-secondary" type="button" onClick={onReviewCourtImpact}>{t("Review court impact")}</button>}
      </WorkspacePanel>}
      {!!complete&&<details><summary>{t("Scoring and tie-breaks")}</summary>{run.state.scoring?.countback?<CountbackSummary scoring={run.state.scoring}/>:<p>{run.state.matchFormats?t("League points or match wins come first, then total point difference across all games. If still tied, use the recorded draw."):t("League points or match wins come first. A two-way tie uses head-to-head. Larger ties use results between tied pairs.")}</p>}</details>}
    </>}
    {view==="pools"&&connected&&run.format&&<WorkspaceNext title={standaloneName(run.format)} detail={t("This division starts in a knockout bracket, with no pool stage.")} action={<button type="button" className="es-primary" onClick={()=>setView("knockout")}>{t("Open knockout bracket")}</button>}/>}
    {view==="pools"&&connected&&!pools&&!run.format&&groupsLocked&&<section className="es-pool-board">
      <h2>{t("Standings")}</h2>
      <RunStandings rows={standings(pairs.length,matches,run.state.scoring,run.state.scoringSeed)} pairs={pairs} scoring={run.state.scoring}/>
    </section>}
    {view==="pools"&&!connected&&groupsLocked&&(pools&&table?<section className="es-run-card">
      <div className="es-run-section-head"><h2>{t("Pool standings")}</h2><label>{t("Choose a pool")}<select value={pool} onChange={e=>setPool(Number(e.target.value))}>
        {tables.map((t,i)=><option value={i} key={i}>{t.name} · {t.played} {t("of")} {t.total} {t("played")}</option>)}</select></label></div>
      <p>{table.played} {t("of")} {table.total} {t("matches complete")}{table.advances>0?(table.advances===1?" · Pool winner advances":" · Top "+table.advances+" advance"):""}</p>
      <RoundRankingNote preview={roundPoints} awaitingDraw={awaitingDraw}/>
      <LeagueTable projection={roundPoints?poolProjection:undefined} rows={table.rows} title={table.name+" standings"} scoring={run.state.scoring??DEFAULT_POOL_SCORING} complete={table.complete}
        advances={new Set(table.rows.slice(0,table.advances).map(r=>r.entry.id))}/>
      {poolKnockout&&allPoolDone&&<button className="es-primary" onClick={()=>{setView("knockout");setReview(true);}}>{pools.knockout?t("View official knockout"):t("Review qualifiers")}</button>}
      <details><summary>{t("Scoring and tie-breaks")}</summary>{run.state.scoring?.countback?<CountbackSummary scoring={run.state.scoring}/>:<p>{run.state.matchFormats?t("Match wins or league points, then total point difference, then the recorded draw."):t("Match wins or league points, then the legacy head-to-head and mini-table rules.")} {t("Walkovers add no score points.")}</p>}</details>
    </section>:<RunStandings rows={standings(pairs.length,matches,run.state.scoring,run.state.scoringSeed)} pairs={pairs} scoring={run.state.scoring}/>)}
    {view==="knockout"&&run.state.standaloneKnockout&&<section className="es-run-card"><h2>{run.format==="double-elimination"?t("Double-elimination bracket"):t("Single-elimination bracket")}</h2>
      {run.format==="double-elimination"?<>
        <p>{t("Players or pairs move to the losers’ bracket after their first loss. A final reset is played if the winner of the losers’ bracket wins the grand final.")}</p>
        {doubleEliminationPhases.map(phase=>{
          const fixtures=knockout.filter(m=>m.bracketPhase===phase);
          return fixtures.length>0&&<section key={phase}><h3>{phase}</h3>
            <ul className="es-run-matches">{fixtures.map(m=><li key={m.id}>
              <p className="es-kicker">{t("Match")} {m.bracketNumber}{m.time?" · "+(m.date?displayDate(m.date)+" · ":"")+m.court+" · "+m.time:""}</p>
              <button type="button" className="es-match-title" disabled={busy} onClick={()=>openScore(m.id)}>{m.a<0?t("Awaiting earlier result"):pairs[m.a]} {t("vs")} {m.b<0?t("Awaiting earlier result"):pairs[m.b]}</button>
              {m.outcome&&<RecordedWinner match={m} pairs={pairs}/>}
              {m.court&&m.a>=0&&m.b>=0&&<button type="button" className="es-secondary" onClick={()=>openScore(m.id)}>{m.outcome?t("Correct score"):m.officialReport?t("Review report"):t("Enter score")}</button>}
            </li>)}</ul>
          </section>;
        })}
      </>:<DrawLadder onOpenMatch={connected?openScore:undefined} slots={run.state.standaloneKnockout.seats.length} matches={buildMatchLadder(pairs,run.state.standaloneKnockout,knockout,true,{date:run.eventDate,timezone:run.timezone},m=>
        m.court&&m.a>=0&&m.b>=0?<button type="button" className="es-secondary" onClick={()=>openScore(m.id)}>{m.outcome?t("Correct score"):t("Enter score")}</button>:undefined)}/>}
      {!knockout.some(m=>m.startedAt||m.outcome&&!m.completedResult)&&<RunSchedule busy={busy} scheduled={knockout.every(m=>m.time&&m.court)} send={send}
        stage="knockout" run={run} check={checkSchedule} editVenue={editVenue}/>}
    </section>}
    {view==="knockout"&&!poolKnockout&&!run.format&&connected&&<WorkspaceNext title={t("No knockout for this division")} detail={t("This round robin finishes with league standings.")} action={<button className="es-primary" onClick={()=>setView("pools")}>{t("View standings")}</button>}/>}
    {view==="knockout"&&pools&&!pools.poolOnly&&<section className="es-run-card"><h2>{t("Knockout draw")}</h2>
      <RoundRankingNote preview={roundPoints} awaitingDraw={awaitingDraw}/>
      {choosingDraw&&<fieldset className="es-fields es-league-settings es-live-knockout-seeding" disabled={busy}>
        <legend>{t("Knockout seeding")}</legend>
        <label>{t("Draw mode")}<select value={drawMode} onChange={e=>{setDrawMode(e.target.value==="seeded"?"seeded":e.target.value==="crossover"?"crossover":"random");setSwappedSeats(undefined);setReview(false);setConfirmDraw(false);}}>
          <option value="random">{t("Full Random")}</option><option value="seeded">{t("Seeded + Random")}</option>
          {pools.groups.length===4&&pools.advance===2&&<option value="crossover">{t("Fixed A–D / B–C crossover")}</option>}
        </select></label>
        {drawMode==="seeded"?<><p>{t("Enter frozen seeding points, not pool points. Use 0 for an unranked pair. The highest knockout seeds get the available byes.")}</p>
          <div className="es-comp-edit-row">{winners.map(q=>{
            const pair=run.state.pairs[q.pair];
            return <label key={pair.id}>{poolName(q.pool)} {t("winner ·")} {pair.label}<input type="number" min={0} step={1} inputMode="numeric" value={drawPoints[pair.id]??""}
              onChange={e=>{setDrawPoints({...drawPoints,[pair.id]:e.target.value});setSwappedSeats(undefined);setReview(false);setConfirmDraw(false);}}/></label>;
          })}</div></>:drawMode==="crossover"?<p>{t("A first plays D second. B first plays C second. C first plays B second. D first plays A second.")}</p>:<p>{t("Byes are drawn among pool winners first.")}</p>}
      </fieldset>}
      {!allPoolDone?<p>{t("Finish pool play to confirm the qualifiers.")} {poolMatches.filter(m=>!m.outcome).length} {t("pool matches still need scores.")}</p>:!preview?
        <p role="status">{drawCheck?.error??"No valid draw could be created for these pools."} {t("No knockout has been locked.")}</p>:<>
        <WorkspaceStatus tone={pools.knockout&&!adjustment?.draw?"ready":"attention"}>{pools.knockout&&!adjustment?.draw?t("Official draw"):t("Preview only")}</WorkspaceStatus>
        {pools.knockout?.receipt&&<details><summary>{t("Knockout draw receipt")}</summary><pre>{JSON.stringify(pools.knockout.receipt,null,2)}</pre></details>}
        <p>{Object.keys(preview.entries).length} {t("qualifiers ·")} {preview.seats.length} {t("places ·")} {preview.seats.filter(x=>!x).length} {t("byes")}</p>
        <details open={review||undefined}><summary>{t("Who advances")}</summary><ul className="es-run-matches">{tables.map((t,i)=><li key={t.name}><strong>{poolName(i)}</strong><p>{t.rows.slice(0,t.advances).map(r=>r.entry.name).join(" · ")}</p></li>)}</ul></details>
        {connected?<DrawLadder onOpenMatch={connected&&!!pools.knockout&&!adjustment?.draw?openScore:undefined} slots={preview.seats.length} note={"Times shown in "+run.timezone+". Actual start appears when the match is started in Live."} matches={buildMatchLadder(pairs,preview,pools.knockout&&!adjustment?.draw?knockout:knockoutMatches({...run.state,pools:{...pools,knockout:preview}}),!!pools.knockout&&!adjustment?.draw,{date:run.eventDate,timezone:run.timezone},m=>
          m.court&&m.a>=0&&m.b>=0?<button type="button" className="es-secondary" onClick={()=>openScore(m.id)}>{m.outcome?t("Correct score"):m.officialReport?t("Review report"):t("Enter score")}</button>:undefined,(m,pair)=>{
            const entry=roundPoints?.entries[pair];
            return entry?.match===m.id?<RoundRankingLine entry={entry}/>:undefined;
          },codeForMatch)}/>:
        <details><summary>{t("View opening draw")}</summary><ul className="es-run-matches">{Array.from({length:preview.seats.length/2},(_,i)=>{
          const [a,b]=preview.seats.slice(i*2,i*2+2);return <li key={i}>{a&&b?pairs[preview.entries[a]]+" vs "+pairs[preview.entries[b]]:a||b?pairs[preview.entries[(a??b)!]]+" · Bye":t("No match")}</li>;
        })}</ul></details>}
        {(choosingDraw&&drawMode!=="crossover"||adjusting)&&<button type="button" className="es-secondary" onClick={()=>{
          setSwapPositions(["",""]);setSwapIssue("");setSwapping(true);
        }}>{t("Swap qualifiers")}</button>}
        {swapping&&(choosingDraw||adjusting)&&<WorkspacePanel title={t("Swap qualifiers")} onClose={()=>setSwapping(false)}>
          <p>{t("Choose two opening positions. Check the new pairings before locking the draw.")}</p>
          <form className="es-fields" onSubmit={e=>{
            e.preventDefault();
            const [first,second]=swapPositions.map(Number);
            if(first===second){setSwapIssue("Choose two different positions.");return;}
            const candidate=[...preview.seats];
            [candidate[first],candidate[second]]=[candidate[second],candidate[first]];
            const checked=adjusting?reviewLiveKnockoutAdjustment(run.state,candidate):checkLiveKnockout(run.state,drawMode,seedingPoints,candidate);
            if(!checked.draw){setSwapIssue(checked.error??"These positions cannot be swapped.");return;}
            setSwappedSeats(candidate);setConfirmDraw(false);setSwapping(false);
          }}>
            {(["First position","Second position"] as const).map((label,i)=><label key={label}>{label}
              <select required value={swapPositions[i]} onChange={e=>{
                const value=e.currentTarget.value;
                setSwapPositions(i===0?[value,swapPositions[1]]:[swapPositions[0],value]);setSwapIssue("");
              }}><option value="">{t("Choose a position")}</option>
                {preview.seats.map((key,position)=><option key={position} value={position}>
                  {"Match "+(Math.floor(position/2)+1)+" · "+(key?pairs[preview.entries[key]]:"Bye")}
                </option>)}
              </select>
            </label>)}
            {swapIssue&&<p role="alert">{swapIssue}</p>}
            <button type="submit" className="es-primary">{t("Preview swap")}</button>
          </form>
        </WorkspacePanel>}
        {adjustment?.draw&&<div className="es-reg-actions">
          <button type="button" className="es-secondary" onClick={()=>setSwappedSeats(undefined)}>{t("Discard swap")}</button>
          <button type="button" className="es-primary" disabled={busy} onClick={()=>send({action:"adjust-knockout",confirmed:true,seats:swappedSeats},()=>setSwappedSeats(undefined))}>{t("Save knockout draw")}</button>
        </div>}
        {!pools.knockout?<div className="es-reg-actions">
          {!review?<button className="es-primary" onClick={()=>setReview(true)}>{t("Review qualifiers")}</button>:<>
            {connected&&<label className="es-run-toggle"><input type="checkbox" checked={confirmDraw} onChange={e=>setConfirmDraw(e.target.checked)}/>{t("I’ve checked the qualifiers. Pool scores will be locked.")}</label>}
            <button className="es-primary" disabled={busy||connected&&!confirmDraw} onClick={()=>{
              if(connected||window.confirm(t("Confirm these qualifiers and lock the official draw? Pool scores can no longer be changed here.")))
                send({action:"lock-knockout",confirmed:true,mode:drawMode,seedingPoints,seats:swappedSeats},()=>{setSwappedSeats(undefined);setReview(false);setConfirmDraw(false);});
            }}>{t("Confirm and lock draw")}</button></>}
        </div>:<>
          {!adjustment?.draw&&!knockout.some(m=>m.startedAt||m.outcome&&!m.completedResult)&&<RunSchedule key="knockout" busy={busy} scheduled={knockout.every(m=>m.time&&m.court)} send={send} stage="knockout" run={run} check={checkSchedule} editVenue={editVenue} initialDay={poolMatches.map(m=>m.date??run.eventDate).sort().at(-1)}
            initial={Math.max(0,lastSlotEnd(poolMatches,pools.minutes??20))}/>}
          {!connected&&<ul className="es-run-matches">{knockout.map(m=><li key={m.id}><strong>{m.a<0?t("Earlier match winner"):pairs[m.a]} {t("vs")} {m.b<0?t("Earlier match winner"):pairs[m.b]}</strong>
            <p>{t("Round")} {m.round}{m.time?" · "+(m.date?displayDate(m.date)+" · ":"")+m.time+" · "+m.court:""} · {describe(m)}</p>
            {m.a>=0&&m.b>=0&&m.court&&<button className="es-secondary" onClick={()=>openScore(m.id)}>{m.outcome?t("Review score"):t("Enter score")}</button>}</li>)}</ul>}
        </>}
      </>}
    </section>}
    {view==="results"&&resultsPanel}

  </>;
}

function RunSchedule({busy,scheduled,send,stage,run,check,editVenue,initialDay,initial}:{
  busy:boolean;scheduled:boolean;send:Send;stage?:"knockout";run:Run;check:CheckSchedule;editVenue?:()=>void;initialDay?:string;initial?:number;
}){
  const {t,locale,game:localGame,message:localMessage}=useLiveLocale();
  const days=run.venueDays;
  const [date,setDate]=useState(days.includes(initialDay??run.eventDate)?initialDay??run.eventDate:days[0]??run.eventDate);
  const [selections,setSelections]=useState<Record<string,string[]>>({});
  const [starts,setStarts]=useState<Record<string,string>>({});
  const [minutes,setMinutes]=useState(run.state.courtMinutes?.[stage?"knockout":"play"]??run.venueMatchMinutes??20);
  const [review,setReview]=useState<{draft:ScheduleDraft;changes:CourtChange[];receipt:string;revision:number}>();
  const [checking,setChecking]=useState(false);
  const [error,setError]=useState("");
  const windows=run.venueWindows.filter(window=>window.date===date);
  const open=run.venueCourts.filter(court=>windows.some(window=>window.court===court.id));
  const chosen=selections[date]??open.map(court=>court.id);
  const courtIds=open.filter(court=>chosen.includes(court.id)).map(court=>court.id);
  const earliest=Math.min(...windows.filter(window=>courtIds.includes(window.court)).map(window=>window.start));
  const defaultStart=Math.max(Number.isFinite(earliest)?earliest:540,date===(initialDay??run.eventDate)?initial??0:0);
  const start=starts[date]??formatClock(Math.min(defaultStart,1435));
  const disabled=busy||checking;
  if(!run.venueCourts.length)return <section className="es-run-card" aria-label={t("Assign matches")}>
    <h3>{t("Set up venue courts first")}</h3>
    <p>{t("Add courts and opening hours in Get ready. The same courts will be available to all divisions.")}</p>
    {editVenue&&<button className="es-primary" type="button" onClick={editVenue}>{t("Set up venue courts")}</button>}
  </section>;
  return <form className="es-fields es-run-timing" onSubmit={async e=>{
    e.preventDefault();
    if(disabled)return;
    setError("");
    if(review){
      if(review.revision!==run.revision){setReview(undefined);setError("The division changed. Review the schedule again.");return;}
      const result=await send({action:"schedule",...review.draft,confirmed:true,receipt:review.receipt});
      if("error" in result){setReview(undefined);setError(result.error);}
      else setReview(undefined);
      return;
    }
    const draft={stage,date,start,minutes,courtIds};
    setChecking(true);
    try{
      const result=await check(draft);
      if("error" in result)setError(result.error);
      else setReview({...result,draft,revision:run.revision});
    }catch{setError("Couldn’t check this schedule. Try again.");}
    finally{setChecking(false);}
  }}>
    {review?<section className="es-court-change-review" aria-label={t("Schedule preview")}>
      <h3>{t("Review court assignments")}</h3>
      <p>{review.changes.length} {t("matches ·")} {displayDate(review.draft.date)} · {review.draft.minutes} {t("minutes per match")}</p>
      <CourtChangeList state={run.state} changes={review.changes.slice(0,6)}/>
      {review.changes.length>6&&<details><summary>{t("Show all")} {review.changes.length} {t("matches")}</summary>
        <CourtChangeList state={run.state} changes={review.changes.slice(6)}/>
      </details>}
      <button type="button" className="es-secondary" disabled={disabled} onClick={()=>{setReview(undefined);setError("");}}>{t("Change choices")}</button>
    </section>:<fieldset className="es-fields es-setup-fields" disabled={disabled}>
      <legend>{scheduled?t("Update court assignments"):t("Assign courts from your venue plan")}</legend>
      {days.length>1&&<label>{t("Schedule day")}<select value={date} onChange={e=>{setDate(e.target.value);setError("");}}>
        {days.map(day=><option key={day} value={day}>{displayDate(day)}</option>)}
      </select></label>}
      {open.length?<fieldset className="es-choice-set"><legend>{t("Courts to use")}</legend>
        <div className="es-choice-grid">{open.map(court=>{
          const hours=windows.find(window=>window.court===court.id)!;
          return <label key={court.id}><input type="checkbox" checked={courtIds.includes(court.id)} onChange={e=>{
            setSelections({...selections,[date]:e.target.checked?[...courtIds,court.id]:courtIds.filter(id=>id!==court.id)});
            setError("");
          }}/><span>{court.name}<small>{formatClock(hours.start)}–{formatClock(hours.end)}</small></span></label>;
        })}</div></fieldset>:<p>{t("No saved courts are open on this day. Choose another day or update venue hours.")}</p>}
      {!!open.length&&<div className="es-comp-edit-row">
        <label>{t("First start time")}<TimeSelect required value={start} onChange={value=>setStarts({...starts,[date]:value})}/></label>
        <label>{t("Minutes per match")}<input type="number" required min={5} max={120} value={Number.isNaN(minutes)?"":minutes}
          onChange={e=>setMinutes(e.target.valueAsNumber)}/></label>
      </div>}
      {!open.length&&editVenue&&<button type="button" className="es-secondary" onClick={editVenue}>{t("Edit venue hours")}</button>}
    </fieldset>}
    {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
    <button className="es-primary" type="submit" disabled={disabled||!courtIds.length}>{review?t("Save court assignments"):checking?t("Checking schedule…"):t("Preview court assignments")}</button>
  </form>;
}

export default function RunTournament({courtNavigation,event,active=true,division,view,onView,onProgress,proposal,onProposal,onDivisions,onCourtImpact,onReviewCourtImpact,courtFocus=false,onCourtFocus,onSelectDivision,onRehearse,rehearsalProposal,onRehearsalDismiss,onRehearsalApplied,onManagePlayers,onMilestone,onLaunchChange,unavailable,allCourts=false,onAllCourts,integratedCourts=false,harbourTools=false,teamSelected=false,teamRefresh=0,onOpenTeamMatch,onCloseTeamMatch,onEditVenue,overviewInHeader=false,suppressOverviewPrompt,overviewScoringLocked,scheduleJourney=false,guidedAllocation=false,beforePlay=false,onCheckDraw,onReviewProgramme,redesignedCourtBoard=false,scoreFocus}:{courtNavigation?:CourtBoardNavigation;scoreFocus?:ScoreFocus;onReviewProgramme?:()=>void;redesignedCourtBoard?:boolean;scheduleJourney?:boolean;guidedAllocation?:boolean;beforePlay?:boolean;onCheckDraw?:()=>void;overviewInHeader?:boolean;suppressOverviewPrompt?:boolean;overviewScoringLocked?:boolean;onEditVenue?:()=>void;onOpenTeamMatch?:(division:string,fixture:string,line:string,actions?:MatchBoardActions)=>void;onCloseTeamMatch?:()=>void;integratedCourts?:boolean;harbourTools?:boolean;teamSelected?:boolean;teamRefresh?:number;onMilestone?:()=>void;onLaunchChange?:()=>void;unavailable?:React.ReactNode;allCourts?:boolean;onAllCourts?:(enabled:boolean)=>void;onManagePlayers?:()=>void;onRehearse?:(snapshot:CourtRehearsalSnapshot)=>void;rehearsalProposal?:CourtRehearsalProposal;onRehearsalDismiss?:()=>void;onRehearsalApplied?:()=>void;courtFocus?:boolean;onCourtFocus?:(open:boolean)=>void;event:EventRecord|null;active?:boolean;division?:string;view?:LiveView;onView?:(v:LiveView)=>void;onProgress?:(p:LiveProgress|undefined)=>void;proposal?:CourtProposal;onProposal?:()=>void;onDivisions?:(d:WorkspaceDivision[])=>void;onSelectDivision?:(id:string)=>void;onCourtImpact?:(value:CourtImpact|undefined)=>void;onReviewCourtImpact?:()=>void}) {
  const {t,locale,game:localGame,message:localMessage}=useLiveLocale();
  const connected=view!==undefined;
  const managedShared=isManagedPilotEvent(event?.id??"")&&(event?.draft.divisions.filter(d=>d.kind!=="team").length??0)>1;
  const sharedTimeline=(scheduleJourney||integratedCourts||managedShared)&&view==="courts";
  const [fromCourt,setFromCourt]=useState<{division:string;match:string;direct:boolean;actions?:MatchBoardActions}>();
  const [boardRefresh,setBoardRefresh]=useState(0);
  const [lastLocation,setLastLocation]=useState({active,view});
  if(lastLocation.active!==active||lastLocation.view!==view){
    setLastLocation({active,view});
    if((!active||view!=="courts")&&fromCourt?.direct)setFromCourt(undefined);
  }
  const [divisions,setDivisions]=useState<Choice[]>();
  const [ownSelected,setSelected]=useState("");
  const courtPanelOpen=active&&view==="courts"&&!beforePlay&&fromCourt?.direct===true;
  const selected=courtPanelOpen?fromCourt!.division:connected?(integratedCourts?division??"":workspaceDivisionId(divisions??[],division??"")):ownSelected;
  const choice=divisions?.find(d=>d.id===selected);
  const kind=choice?.entrantKind??"doubles";
  const format=choice?.format;
  const exactFocusKey=scoreFocus?.matchId&&scoreFocus.division===selected?selected+":"+scoreFocus.nonce+":"+scoreFocus.matchId:"";
  const [loaded,setLoaded]=useState<{id:string;run:Run;focusKey?:string}>();
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const [retryDivision,setRetryDivision]=useState(false);
  const focusResults=useRef<string>(undefined);
  const lock=useRef(false);
  const snapshotRequest=useRef<AbortController|null>(null);
  const [copying,setCopying]=useState(false);
  const id=event?.id, published=event?.publishedRevision;
  useEffect(()=>{
    if(!active||!id)return;
    if(published==null){onDivisions?.([]);return;}
    const abort=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event:id,view:"desk"}),{signal:abort.signal}).then(async r=>{
      const data=await r.json();if(abort.signal.aborted)return;
      if(!r.ok){setRetryDivision(true);setError(data.error||"Couldn’t load divisions.");return;}
      setDivisions(data.divisions);onDivisions?.(data.divisions);setSelected(current=>current||data.divisions[0]?.id||"");
    }).catch(()=>{if(!abort.signal.aborted){setRetryDivision(true);setError("Couldn’t load divisions.");}});
    return ()=>abort.abort();
  },[active,id,published,reload,onDivisions]);
  useEffect(()=>{
    if(!active||!id||((teamSelected||sharedTimeline)&&!courtPanelOpen)||!selected||published==null||(connected&&!divisions?.some(d=>d.id===selected)))return;
    const abort=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event:id,division:selected,entrantKind:kind,...(format?{format}:{})}),{signal:abort.signal}).then(async r=>{
      const data=await r.json();if(abort.signal.aborted)return;
      if(!r.ok){setRetryDivision(true);setError(data.error||"Couldn’t load the division.");return;}
      setLoaded({id:selected,run:data.run,focusKey:exactFocusKey});
    }).catch(()=>{if(!abort.signal.aborted){setRetryDivision(true);setError("Couldn’t load the division.");}});
    return ()=>abort.abort();
  },[active,id,selected,reload,connected,divisions,published,kind,format,teamSelected,sharedTimeline,courtPanelOpen,event?.revision,exactFocusKey]);
  const run=(!(teamSelected||sharedTimeline)||courtPanelOpen)&&published!=null&&loaded?.id===selected&&loaded.run.eventRevision>=(event?.revision??0)&&(!connected||!!divisions?.some(d=>d.id===selected))?loaded.run:undefined;
  useEffect(()=>{
    if(!active||!id||!run?.state.matches.some(m=>m.official)||!selected)return;
    const abort=new AbortController();
    const poll=async()=>{
      if(document.hidden||lock.current)return;
      try{
        const response=await fetch(endpoint+"?"+new URLSearchParams({event:id,division:selected,entrantKind:kind,...(format?{format}:{})}),{signal:abort.signal,cache:"no-store"});
        if(!response.ok)return;
        const {run:next}=await response.json() as {run:Run};
        if(!abort.signal.aborted&&!lock.current)setLoaded(current=>current?.id===selected&&next.revision>current.run.revision?{id:selected,run:next,focusKey:current.focusKey}:current);
      }catch{/* Keep the current view usable during short connection drops. */}
    };
    const timer=window.setInterval(()=>void poll(),9000);
    return ()=>{abort.abort();window.clearInterval(timer);};
  },[active,id,run,selected,kind,format]);
  useEffect(()=>{
    if(!active||!onProgress||courtPanelOpen)return;
    if(!run){onProgress(undefined);return;}
    const state=run.state,tables=livePoolTables(state);
    onProgress({checked:state.checkedIn.length,pairs:state.pairs.length,pools:tables.length,
      matches:state.matches.length,scheduled:state.matches.filter(m=>m.court).length,unscheduled:state.matches.filter(m=>!m.court&&!m.outcome).length,scored:state.matches.filter(m=>m.outcome).length,
      qualifiers:tables.length&&tables.every(t=>t.complete)?tables.reduce((n,t)=>n+t.advances,0):0,
      published:run.publishedRevision!==null,correction:run.publishedRevision!==null&&run.revision!==run.publishedRevision,
      awaitingKnockout:!!state.pools&&!state.pools.poolOnly&&!state.pools.knockout&&tables.length>0&&tables.every(t=>t.complete)});
  },[active,onProgress,run,courtPanelOpen]);
  useEffect(()=>()=>snapshotRequest.current?.abort(),[active,id,selected]);
  useEffect(()=>{
    if(!active||view!=="results"||!focusResults.current||run?.divisionId!==focusResults.current)return;
    const node=document.getElementById("es-selected-division-results");
    if(node){node.focus();focusResults.current=undefined;}
  },[active,view,run]);
  async function openRehearsal(){
    if(!id||!run||!onRehearse||lock.current||snapshotRequest.current&&!snapshotRequest.current.signal.aborted)return;
    const abort=new AbortController();
    snapshotRequest.current=abort;setCopying(true);setError("");
    try{
      const response=await fetch(endpoint+"?"+new URLSearchParams({event:id,division:selected,entrantKind:kind,...(format?{format}:{}),view:"rehearsal"}),{cache:"no-store",signal:abort.signal});
      const data=await response.json();
      if(abort.signal.aborted)return;
      if(!response.ok||!data.snapshot){setError(data.error??"Couldn’t copy the live division.");return;}
      if(snapshotRequest.current===abort)snapshotRequest.current=null;
      onRehearse(data.snapshot);
    }catch{if(!abort.signal.aborted)setError("Couldn’t copy the live division. Try again.");}
    finally{if(!snapshotRequest.current||snapshotRequest.current===abort){snapshotRequest.current=null;setCopying(false);}}
  }
  const checkRehearsal:CheckRehearsal=async p=>{
    if(!run||!id||p.revision!==run.revision)return {error:"Start a new rehearsal from the latest live schedule."};
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action:"rehearsal-courts",event:id,division:selected,entrantKind:kind,...(format?{format}:{}),revision:run.revision,sourceRevision:p.revision,batch:p.batch,preview:true})});
    const data=await response.json();
    return response.ok&&Array.isArray(data.preview)?{changes:data.preview}:{error:data.error??"Couldn’t check this change against Live."};
  };
  const checkSchedule:CheckSchedule=async draft=>{
    if(!run||!id)return {error:"This division isn’t ready."};
    const result=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action:"schedule",...draft,preview:true,event:id,division:selected,entrantKind:kind,...(format?{format}:{}),revision:run.revision})});
    const data=await result.json();
    return result.ok&&Array.isArray(data.preview)&&typeof data.receipt==="string"?
      {changes:data.preview,receipt:data.receipt}:{error:data.error??"Couldn’t preview the court assignments."};
  };
  const checkCourt:CheckCourt=async edit=>{
    if(!run||!id)return {error:"This division isn’t ready."};
    const result=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action:"match-court",...edit,preview:true,event:id,division:selected,entrantKind:kind,...(format?{format}:{}),revision:run.revision})});
    const data=await result.json();
    return result.ok&&Array.isArray(data.preview)?{changes:data.preview}:{error:data.error??"Couldn’t check this change."};
  };
  async function send(command:Record<string,unknown>,onSaved?:()=>void|Promise<void>):Promise<DelayResult<undefined>>{
    if(lock.current||!id||!run)return {error:"A change is already in progress."};
    lock.current=true;setBusy(true);setError("");setRetryDivision(false);setMessage("");
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...command,event:id,division:selected,entrantKind:kind,...(format?{format}:{}),revision:run.revision})});
      const data=await r.json();
      if(!r.ok){
        const error=r.status===409?(data.error||"This division changed.")+" Reload the division before trying again.":data.error||"Couldn’t save the change.";
        setRetryDivision(r.status===409);
        setError(error);return {error,stale:r.status===409};
      }
      setLoaded({id:selected,run:data.run,focusKey:exactFocusKey});
      if(courtPanelOpen)setBoardRefresh(n=>n+1);
      if(!connected)setDivisions(values=>values?.map(d=>d.id===selected?{...d,started:true,published:data.run.publishedRevision!==null}:d));
      if(command.action==="edit-groups"||command.action==="schedule"||command.action==="proposed-court-move"||command.action==="rehearsal-courts"||command.action==="match-court")onCourtImpact?.(undefined);
      if(command.action==="lock"||command.action==="publish")onMilestone?.();
      onLaunchChange?.();
      await onSaved?.();
      setMessage(command.action==="request-score-review"?"Review request recorded. Score, draw and published results unchanged.":command.action==="edit-groups"?"Groups updated. Court bookings were kept for unchanged matchups.":command.action==="move-pool"?(command.swap!==undefined?"Swap saved. Pool sizes are unchanged.":"Pair moved. Pool sizes are updated.")+
        (run.state.matches.some(m=>m.court)?" Assign court times again.":""):(command.action==="rehearsal-courts")?"Rehearsal court changes applied to Live.":(command.action==="schedule"||command.action==="proposed-court-move")?"Court times saved. The match list is up to date.":command.action==="publish"?"Verified results published.":command.action==="match-court"?"Court schedule updated.":command.action==="set-match-formats"?"Scoring rules updated for upcoming matches.":command.action==="start-match"?"Match marked in play.":command.action==="score"?"Score saved. Standings or the draw have been updated.":command.action==="lock-knockout"?"Knockout draw locked. Schedule the knockout to start play.":command.action==="adjust-knockout"?"Knockout draw updated.":"Tournament changes saved.");
      return {value:undefined};
    }catch{
      const error="Couldn’t confirm the change. Reload the division before trying again.";
      setRetryDivision(true);
      setError(error);return {error,stale:true};
    }
    finally{setBusy(false);lock.current=false;}
  }
  const hasSharedBoard=(divisions?.length??0)>1||(run?.venueDays.length??0)>1;
  const showSharedBoard=active&&connected&&view==="courts"&&!!id&&(sharedTimeline||allCourts&&hasSharedBoard);
  return <section className="es-comp es-run-workspace">
    {!overviewInHeader&&!showSharedBoard&&!(redesignedCourtBoard&&view==="courts")&&<header className="es-reg-head"><p className="es-kicker">{t("Event day")}</p><h1>{connected?view==="matches"?t("Overview"):view==="players"?t("Players"):view==="courts"?t("Courts"):view==="knockout"||view==="pools"?t("Draw"):t("Results"):t("Live desk")}</h1><p>{connected?view==="courts"&&allCourts?t("Confirmed changes affect the real event schedule."):t("Changes here affect this real division. Publishing is a separate action."):t("Check in pairs, schedule matches, score play and publish verified results.")}</p></header>}
    {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}{message&&!(connected&&view==="courts"&&/^(Score saved|Court schedule updated|Match marked in play)/.test(message))&&!(connected&&view==="pools"&&/^(Swap saved|Pair moved)/.test(message))&&<p className="es-message" role="status">{localMessage(message)}</p>}
    {error&&retryDivision&&<button className="es-secondary" type="button" disabled={busy} onClick={()=>{
      setError("");setRetryDivision(false);setMessage("");setReload(n=>n+1);
    }}>{t("Reload division")}</button>}
    {active&&connected&&view==="results"&&id&&published!=null&&<EventCloseoutPanel key={id} event={id} timezone={event.draft.timezone}
      draftDivisionIds={event.draft.divisions.map(division=>division.id)} reviewProgramme={onReviewProgramme}
      refreshKey={JSON.stringify([published,reload,selected,run?.revision,teamRefresh])} canOpen={division=>!!divisions?.some(d=>d.id===division)}
      openDivision={(division,destination)=>{
        if(!divisions?.some(d=>d.id===division)&&destination==="knockout"){if(integratedCourts)onSelectDivision?.(division);onView?.(destination);return;}
        focusResults.current=destination==="results"&&run?.divisionId!==division?division:undefined;
        onSelectDivision?.(division);onView?.(destination);
        if(destination==="results"&&run?.divisionId===division)document.getElementById("es-selected-division-results")?.focus();
      }}/>}
    {(teamSelected||sharedTimeline)?null:!id||published==null?unavailable??<p>{t("Publish the event and open registration for an eligible division first.")}</p>:
      !divisions&&!error?<p role="status">{t("Loading divisions…")}</p>:
      (!divisions?.length||integratedCourts&&!divisions.some(d=>d.id===selected))&&!error?unavailable??<p>{t("No eligible divisions yet. Open registration for a supported division. Doubles supports round robin and pools into knockout. Singles appears when enabled for Live.")}</p>:
      !connected&&!!divisions?.length&&<div className="es-run-card"><div className="es-run-section-head">
        <label>{t("Division")}<select value={selected} disabled={busy} onChange={e=>{setError("");setRetryDivision(false);setMessage("");setSelected(e.target.value);}}>
          {divisions.map(d=><option key={d.id} value={d.id}>{d.name}{d.published?" · Results published":d.started?" · In progress":""}</option>)}</select></label>
      </div></div>}
    {!teamSelected&&!sharedTimeline&&selected&&!run&&!error&&divisions?.some(d=>d.id===selected)&&<p role="status">{t("Loading division…")}</p>}
    {guidedAllocation&&view==="matches"&&run?.draftRulesPending&&run.draftMatchFormats&&<WorkspaceNext
      title={t("Apply saved scoring rules")} detail={run.name+" has upcoming matches using earlier settings. Started and scored matches keep their rules."}
      action={<button className="es-secondary" type="button" disabled={busy} onClick={()=>void send({
        action:"set-match-formats",formats:run.draftMatchFormats,eventRevision:run.eventRevision,
      })}>{t("Apply saved rules")}</button>}/>}
    {run&&(!connected||view==="players"&&!run.state.pairs.length||view==="pools"||view==="knockout")&&<LiveMatchFormat key={selected+":"+run.state.matchFormats?.pool+":"+run.state.matchFormats?.knockout}
      run={run} busy={busy} send={send}/>}
    {view==="players"&&run&&onManagePlayers&&<button type="button" className="es-secondary" onClick={onManagePlayers}>{t("Manage registration in Prepare")}</button>}
    {!sharedTimeline&&connected&&view==="courts"&&id&&hasSharedBoard&&<div className="es-court-board-control" role="group" aria-label={t("Court board scope")}>
      <button className="es-secondary" type="button" aria-pressed={!allCourts} onClick={()=>onAllCourts?.(false)}>{t("Selected division")}</button>
      <button className="es-secondary" type="button" aria-pressed={allCourts} onClick={()=>onAllCourts?.(true)}>{t("All divisions")}</button>
    </div>}
    {active&&connected&&view==="courts"&&id&&(sharedTimeline||allCourts&&hasSharedBoard)&&
      <EventCourtBoard courtNavigation={courtNavigation} key={id} focusDivision={courtFocus?selected:undefined} onClearFocus={()=>onCourtFocus?.(false)} design={event?{venue:event.draft.venue}:undefined} compactReview={redesignedCourtBoard} integrated={integratedCourts} beforePlay={beforePlay} guidedAllocation={guidedAllocation} onVenue={scheduleJourney?onEditVenue:undefined} onCheckDraw={scheduleJourney?onCheckDraw:undefined} eventDivisions={scheduleJourney?event?.draft.divisions:undefined} openMatch={(division,match,team,actions)=>{
        if(team){setFromCourt(undefined);onOpenTeamMatch?.(division,team.fixture,team.match,actions);return;}
        onCloseTeamMatch?.();
        if(beforePlay){setFromCourt({division,match,direct:false});onSelectDivision?.(division);onView?.("matches");return;}
        setLoaded(undefined);setError("");setMessage("");setFromCourt({division,match,direct:true,actions});setReload(n=>n+1);
      }} canSeed={harbourTools&&published!=null} event={id} reload={reload+boardRefresh+teamRefresh} onChanged={()=>{setReload(n=>n+1);onCourtImpact?.(undefined);onLaunchChange?.();}} openDivision={division=>{onSelectDivision?.(division);if(sharedTimeline)onView?.(divisions?.find(d=>d.id===division)?.format?"knockout":"pools");else onAllCourts?.(false);}}/>}
    {exactFocusKey&&loaded?.focusKey!==exactFocusKey&&!error&&<p role="status">{t("Checking current match…")}</p>}
    {courtPanelOpen&&!run&&<WorkspacePanel title={t("Open match")} onClose={()=>setFromCourt(undefined)}>{error?<><p role="alert">{localMessage(error)}</p><button type="button" className="es-secondary" onClick={()=>{setError("");setReload(n=>n+1);}}>{t("Try again")}</button></>:<p role="status">{t("Loading match…")}</p>}</WorkspacePanel>}
    {(!(active&&connected&&view==="courts"&&id&&(sharedTimeline||allCourts&&hasSharedBoard))||courtPanelOpen)&&run&&(connected&&view==="players"&&run.state.pairs.length>0?<section className="es-run-card">
      <WorkspaceNext title={t("Check-in complete")} detail={run.state.pairs.length+(kind==="singles"?" players":" pairs")+" are locked in this division."}
        action={<button type="button" className="es-primary" onClick={()=>onView?.("pools")}>{t("Open draw")}</button>}/>
      <details><summary>{t("See checked-in")} {kind==="singles"?t("players"):t("pairs")}</summary><ul>{run.state.pairs.map(pair=><li key={pair.id}>{pair.label}</li>)}</ul></details>
    </section>:!run.state.pairs.length?connected&&view!=="players"?overviewInHeader?null:<WorkspaceNext title={t("Check in your players")} detail={run.registrationClosed?t("Check in and lock the confirmed roster before assigning pools, courts or draws."):t("You can check in confirmed entrants now. Lock the roster after registration closes.")} action={<button className="es-primary" onClick={()=>onView?.("players")}>{t("Open Players")}</button>}/>:<CheckIn key={selected+"-"+run.revision} run={run} send={send} busy={busy}/>:
      <DrawWorkspace courtNavigation={courtNavigation} scoreFocus={!courtPanelOpen&&view==="matches"&&scoreFocus?.division===selected&&(!exactFocusKey||loaded?.focusKey===exactFocusKey)?scoreFocus:undefined} key={selected+(courtPanelOpen?":"+fromCourt!.match:"")} panelOnly={courtPanelOpen} boardActions={courtPanelOpen?fromCourt?.actions:undefined} onPanelClose={courtPanelOpen?()=>setFromCourt(undefined):undefined} suppressOverviewPrompt={suppressOverviewPrompt} overviewScoringLocked={overviewScoringLocked} eventId={id} initialMatch={courtPanelOpen||view==="matches"&&fromCourt?.division===selected?fromCourt?.match:undefined} rankingPreview={event?.draft.divisions.some(d=>d.id===selected&&d.kind==="mixed"&&d.format==="pools"&&!d.minimumAge)} controlledView={view} onView={onView} connected={connected} proposal={proposal?.division===selected?proposal:undefined} onProposal={onProposal} onReviewCourtImpact={onReviewCourtImpact} checkCourt={checkCourt} checkSchedule={checkSchedule} editVenue={onEditVenue} sharedVenue={integratedCourts} guidedAllocation={guidedAllocation} courtFocus={courtFocus} onCourtFocus={onCourtFocus} error={error} run={run} send={send} busy={busy||copying}
        onRehearse={onRehearse&&run.state.matches.length?()=>void openRehearsal():undefined} rehearsalProposal={rehearsalProposal?.division===selected?rehearsalProposal:undefined}
        checkRehearsal={checkRehearsal} onRehearsalDismiss={onRehearsalDismiss} onRehearsalApplied={onRehearsalApplied}/>)}
  </section>;
}

function EventCourtBoard({courtNavigation,event,reload,onChanged,openDivision,openMatch,integrated,canSeed,beforePlay,onVenue,onCheckDraw,eventDivisions,guidedAllocation,design,compactReview,focusDivision,onClearFocus}:{courtNavigation?:CourtBoardNavigation;compactReview:boolean;focusDivision?:string;onClearFocus:()=>void;design?:{venue:string};guidedAllocation:boolean;eventDivisions?:readonly {id:string;name:string;kind:string}[];beforePlay:boolean;onVenue?:()=>void;onCheckDraw?:()=>void;event:string;integrated:boolean;canSeed:boolean;reload:number;onChanged:()=>void;openDivision:(id:string)=>void;openMatch?:(division:string,match:string,team?:{fixture:string;match:string},actions?:MatchBoardActions)=>void}){
  const {t,locale,game:localGame,message:localMessage}=useLiveLocale();
  type Board=Awaited<ReturnType<typeof eventScheduleBoard>>;
  type Slot=Board["matches"][number];
  const guided=useContext(GuidedStudioContext);
  const [board,setBoard]=useState<Board>();
  const [rehearsal,setRehearsal]=useState<Board>();
  const [placing,setPlacing]=useState<string>();
  const [suggesting,setSuggesting]=useState<{day:string;booking?:Slot;wholeEvent?:boolean;destinationCourt?:string}>();
  const [ownPresentation,setOwnPresentation]=useState<"cards"|"timeline">("cards");
  const presentation=courtNavigation?.presentation??ownPresentation,setPresentation=courtNavigation?.onPresentation??setOwnPresentation;
  const [showTimeline,setShowTimeline]=useState(true);
  const [ownCourtFilter,setOwnCourtFilter]=useState("");
  const courtFilter=courtNavigation?.court??ownCourtFilter,setCourtFilter=courtNavigation?.onCourt??setOwnCourtFilter;
  const coPilot=guidedAllocation||isManagedPilotEvent(event);
  const booking=board?.matches.find(m=>m.id===placing);
  const [error,setError]=useState("");
  const [ownDay,setOwnDay]=useState("");
  const day=courtNavigation?.day??ownDay,setDay=courtNavigation?.onDay??setOwnDay;
  const [delay,setDelay]=useState<Slot>();
  const [suggestedDelay,setSuggestedDelay]=useState(15);
  const [estimate,setEstimate]=useState<Slot>();
  const [estimateMinutes,setEstimateMinutes]=useState("10");
  const [estimateBusy,setEstimateBusy]=useState(false);
  const [estimateError,setEstimateError]=useState("");
  const [notice,setNotice]=useState("");
  const [seedReview,setSeedReview]=useState(false);
  const [seeding,setSeeding]=useState(false);
  const [seedError,setSeedError]=useState("");
  async function loadFixtures(testRole=false){
    setSeeding(true);setSeedError("");
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action:testRole?"take-harbour-test-role":"seed-harbour-courts",confirmed:true})});
      const data=await response.json();
      if(!response.ok){setSeedError(data.error??"Couldn’t set up the fictional matches.");return;}
      setSeedReview(false);setNotice(testRole?"Your Passport is now linked to the fictional Harbour player and captain.":data.booked+" fictional matches booked. "+data.sharedPlayer+" appears in all three divisions.");onChanged();
    }catch{setSeedError("Couldn’t confirm the fixture setup. Refresh the board before trying again.");}
    finally{setSeeding(false);}
  }
  useEffect(()=>{
    const abort=new AbortController();
    async function refresh(){
      try{
        const response=await fetch(endpoint+"?"+new URLSearchParams({event,view:"schedule"}),{signal:abort.signal,cache:"no-store"});
        const data=await response.json() as Board&{error?:string};
        if(!abort.signal.aborted){
          if(response.ok){setBoard(data);setError("");}
          else setError(data.error??"Could not load courts.");
        }
      }catch{if(!abort.signal.aborted)setError("Could not load courts.");}
    }
    void refresh();
    const timer=window.setInterval(()=>{if(!document.hidden)void refresh();},12000);
    return ()=>{abort.abort();window.clearInterval(timer);};
  },[event,reload]);
  async function sendDelay(minutes:number,relocate:boolean,review?:DelayReview){
    if(delay?.team){
      const response=await fetch("/api/event-studio/private-team",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action:"shift-court",revision:delay.revision,fixture:delay.team.fixture,match:delay.team.match,
          delay:minutes,...(review?{confirmed:true,receipt:review.receipt}:{preview:true})})});
      const data=await response.json();
      const {preview}=data;
      if(preview) return {response,data:{preview:{receipt:preview.receipt,changes:preview.changes.map((c:{id:string;before:number;after:number})=>({
        id:c.id,label:board?.matches.find(m=>m.id==="team:"+c.id)?.title??c.id,before:timeText(c.before),after:timeText(c.after),
      }))}}};
      return {response,data:{...data,...(response.ok?{applied:review?.changes.length}:{} )}};
    }
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({event,action:"event-court-delay",anchor:delay?.id,minutes,...(relocate?{relocate:true}:{}),...(review?{confirmed:true,receipt:review.receipt,destination:review.option?.court}:{preview:true})})});
    const data=await response.json();
    return {response,data};
  }
  async function saveEstimate(clear=false){
    if(!estimate||estimateBusy)return;
    setEstimateBusy(true);setEstimateError("");
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action:"event-court-estimate",id:estimate.id,revision:estimate.revision,minutes:clear?null:Number(estimateMinutes)})});
      const data=await response.json();
      if(!response.ok){setEstimateError(data.error??"Couldn’t update the finish estimate.");return;}
      setEstimate(undefined);setNotice(clear?"Finish estimate cleared.":"Finish estimate updated. No matches were moved.");onChanged();
    }catch{setEstimateError("Couldn’t update the finish estimate. Try again.");}
    finally{setEstimateBusy(false);}
  }
  const days=board?.days??[];
  const unassigned=board?.matches.filter(m=>m.movable&&(!m.time||!m.court))??[];
  const ready=unassigned.filter(m=>m.ready);
  function beginPlacement(match:Slot){
    if(coPilot&&selected)setSuggesting({day:selected,booking:match});
    else setPlacing(match.id);
  }
  const canPlace=!!board?.windows.length;
  const selected=days.includes(day)?day:days[0];
  const hasAdvisory=guided&&selected&&board?.windows.some(w=>w.date===selected);
  const focused=focusDivision?unassigned.filter(m=>m.division===focusDivision):[];
  const focusedHeading=useRef<HTMLHeadingElement>(null);
  const hasFocusedBoard=!!focusDivision&&!!board&&!error;
  useEffect(()=>{
    if(!hasFocusedBoard)return;
    focusedHeading.current?.focus({preventScroll:true});
    focusedHeading.current?.scrollIntoView({block:"nearest"});
  },[hasFocusedBoard,focusDivision]);
  const canOpenBooking=(match:Slot)=>!!openMatch&&(match.team?(integrated||coPilot&&match.state!=="Finished"):match.ready);
  function openBooking(match:Slot,snapshot=board,previousScore?:string){
    const next=!beforePlay&&match.scoreQueueReady&&snapshot?nextScoreBooking(match,snapshot.matches):undefined;
    openMatch?.(match.division,match.match,match.team,{
      matchCode:match.matchCode,previousScore,
      nextScore:next&&canOpenBooking(next)?{
        label:next.title+" · "+next.divisionName+" · "+next.time,
        advance:async()=>{
          try{
            const response=await fetch(endpoint+"?"+new URLSearchParams({event,view:"schedule"}),{cache:"no-store"});
            if(!response.ok)return false;
            const fresh=await response.json() as Board;
            setBoard(fresh);
            const target=confirmedNextScoreBooking(match,next,fresh.matches);
            if(!target||!canOpenBooking(target))return false;
            openBooking(target,fresh,match.title);
            return true;
          }catch{return false;}
        },
      }:undefined,
      move:match.movable&&canPlace?()=>beginPlacement(match):undefined,
      moveLabel:match.time?"Review court move":"Find a court",
      delay:(match.movable||match.team?.canDelay)&&match.time?()=>{setNotice("");setSuggestedDelay(15);setDelay(match);}:undefined,
      delayLabel:match.team?"Delay team match":"Delay from this match",
      estimate:match.state==="In play"&&!match.team?()=>{setEstimateError("");setEstimateMinutes("10");setEstimate(match);}:undefined,
      stream:match.stream?.url,
      openDivision:()=>openDivision(match.division),
    });
  }
  return <>{hasFocusedBoard?<section className="es-run-card" aria-label={t("Matches needing courts")}>
    <div className="es-run-section-head"><h2 ref={focusedHeading} tabIndex={-1}>{t("Matches needing courts")}</h2><button className="es-secondary" type="button" onClick={onClearFocus}>{t("Show full court board")}</button></div>
    <p>{eventDivisions?.find(d=>d.id===focusDivision)?.name??board?.matches.find(m=>m.division===focusDivision)?.divisionName??"Selected division"} · <span role="status">{focused.length} {t("need a court or time")}</span></p>
    {notice&&<p className="es-message" role="status">{localMessage(notice)}</p>}
    {!focused.length?<p>{t("All remaining matches have a court and time.")}</p>:<>
      {!canPlace&&<p>{t("Set up your court days and availability before assigning matches.")} {onVenue&&<button type="button" className="es-secondary" onClick={onVenue}>{t("Set up courts")}</button>}</p>}
      <ul className="es-run-matches">{focused.map(m=><li key={m.id}><div><strong>{m.title}</strong><p>{m.ready?t("Ready to assign"):t("Waiting for players or earlier matches")}</p></div>
        {m.ready&&canPlace&&<button type="button" className="es-secondary" onClick={()=>beginPlacement(m)}>{t("Find a court")}</button>}
      </li>)}</ul>
    </>}
  </section>:<section className="es-run-card es-shared-court-card" aria-label={t("All division courts")}>
    {notice&&<p className="es-message" role="status">{localMessage(notice)}</p>}
    {error?<p className="es-error" role="alert">{localMessage(error)}</p>:!board?<p role="status">{t("Loading court bookings…")}</p>:<>
      {canSeed&&!board.matches.length&&<div className="es-fields">
        {seedReview?<><p>{t("This sets up fictional matches on Harbour only, locks its test draws, and leaves registration closed. No messages are sent, no scores are entered, and no matches are started.")}</p>
          {seedError&&<p role="alert">{seedError}</p>}
          <div className="es-reg-actions">
            <button type="button" className="es-secondary" disabled={seeding} onClick={()=>setSeedReview(false)}>{t("Cancel")}</button>
            <button type="button" className="es-primary" disabled={seeding} onClick={()=>void loadFixtures()}>{seeding?t("Setting up matches…"):t("Confirm fictional matches")}</button>
          </div></>:<button type="button" className="es-secondary" onClick={()=>setSeedReview(true)}>{t("Set up court test matches")}</button>}
      </div>}
      {canSeed&&board.harbourRole&&<div className="es-fields">
        {seedReview?<><p>{t("Link your own verified WPU Passport to Harbour’s fictional shared player and captain. No match times, results or Passport profile details change.")}</p>
          {seedError&&<p role="alert">{seedError}</p>}
          <div className="es-reg-actions"><button type="button" className="es-secondary" disabled={seeding} onClick={()=>setSeedReview(false)}>{t("Cancel")}</button>
            <button type="button" className="es-primary" disabled={seeding} onClick={()=>void loadFixtures(true)}>{t("Confirm Harbour test role")}</button></div></>:<button type="button" className="es-secondary" onClick={()=>{setSeedError("");setSeedReview(true);}}>{t("Use my Passport for the Harbour test")}</button>}
      </div>}
      {beforePlay&&canPlace&&eventDivisions&&<ul className="es-schedule-divisions" aria-label={t("Division readiness")}>
        {eventDivisions.map(d=>{
          const matches=board.matches.filter(m=>m.division===d.id);
          const ready=matches.filter(m=>m.ready&&!m.time&&m.movable).length;
          return <li key={d.id}><strong>{d.name}</strong> · {ready?ready+" ready to schedule":matches.length?
            matches.filter(m=>m.time&&m.court).length+" scheduled":d.kind==="team"?t("Schedule team ties in the team desk"):t("Waiting for a locked draw")}</li>;
        })}
      </ul>}
      <header className="es-shared-board-head">
        <div><h1>{t("Court board")}</h1><p>{design?.venue?design.venue+" · ":""}{t("Venue time")}</p></div>
        <div className="es-court-presentation" role="group" aria-label={t("Court board view")}>
          <button className="es-secondary" type="button" aria-pressed={presentation==="cards"} onClick={()=>setPresentation("cards")}>{t("Court cards")}</button>
          <button className="es-secondary" type="button" aria-pressed={presentation==="timeline"} onClick={()=>{setPresentation("timeline");setShowTimeline(true);}}>{t("Detailed timeline")}</button>
        </div>
      </header>
      {presentation==="cards"?<ManshiCourtBoard board={board} day={selected??""}
        beforePlay={beforePlay} initialPlan={beforePlay||compactReview} courtFilter={courtFilter} onCourtFilter={setCourtFilter}
        onDay={value=>{setDay(value);setNotice("");}} onVenue={onVenue} onCheckDraw={onCheckDraw}
        onPractice={board.basis&&canPlace&&board.matches.some(m=>m.movable)?()=>setRehearsal(board):undefined}
        onSuggest={coPilot&&selected?()=>setSuggesting({day:selected}):undefined} onPlace={beginPlacement}
        onWholeEvent={coPilot&&selected?()=>setSuggesting({day:selected,wholeEvent:true}):undefined}
        onDropMatch={coPilot&&selected?(booking,destinationCourt)=>setSuggesting({day:selected,booking,destinationCourt}):undefined}
        onDelay={match=>{setNotice("");setSuggestedDelay(15);setDelay(match);}}
        onEstimate={match=>{setEstimateError("");setEstimateMinutes("10");setEstimate(match);}}
        onOpenDivision={match=>openDivision(match.division)}
        canOpenMatch={canOpenBooking}
        onOpenMatch={openMatch?openBooking:undefined}/>:<>
      <h2>{t("Detailed court timeline")}</h2><p>{integrated?t("Teams, singles and doubles share this timeline. Open a match to start, score or review it here."):t("Assign and move matches across divisions and event days.")}</p>
      {!canPlace&&(onVenue?<WorkspaceNext title={t("Set up courts first")} detail={t("Save the names and opening hours of the courts you’ll use.")}
        action={<button className="es-primary" type="button" onClick={onVenue}>{t("Set up venue courts")}</button>}/>:
        <p>{t("Save court names and opening hours in Prepare → Courts to assign matches here or move them between days.")}</p>)}
      {canPlace&&!board.matches.length&&onCheckDraw&&<WorkspaceNext title={t("Check in entries and lock the draw")}
        detail={t("Matches appear here as soon as a division’s draw is locked.")}
        action={<button className="es-primary" type="button" onClick={onCheckDraw}>{t("Open check-in")}</button>}/>}
      {board.basis&&canPlace&&board.matches.some(m=>m.movable)&&<button className="es-secondary" type="button" onClick={()=>setRehearsal(board)}>{t("Rehearse across divisions")}</button>}
      {days.length>0&&<label htmlFor="es-shared-event-day">{t("Event day")}</label>}
      {days.length>0&&<select id="es-shared-event-day" value={selected} onChange={e=>{setDay(e.target.value);setNotice("");}}>
        {days.map(d=><option key={d} value={d}>{displayDate(d)}</option>)}</select>}
      {coPilot&&selected&&canPlace&&!!board.matches.length&&<section className="es-schedule-next" aria-label={t("Next scheduling job")}>
        <div><h3>{ready.length?ready.length+(ready.length===1?" match needs a court":" matches need courts"):t("Shared court schedule")}</h3>
          {ready[0]&&<p>{ready[0].divisionName} · {ready[0].title}</p>}</div>
        <div className="es-reg-actions">
          {canPlace&&beforePlay&&selected&&<button type="button" className="es-primary" onClick={()=>setSuggesting({day:selected,wholeEvent:true})}>{t("Review whole event")}</button>}
          {canPlace&&ready[0]&&<button type="button" className={beforePlay&&ready.length>1?"es-secondary":"es-primary"} onClick={()=>beginPlacement(ready[0])}>{t("Find a court")}</button>}
          {canPlace&&ready.length>1&&<button type="button" className="es-secondary" onClick={()=>setSuggesting({day:selected})}>{t("Suggest a schedule")}</button>}
          <button type="button" className="es-secondary" aria-expanded={showTimeline} onClick={()=>setShowTimeline(open=>!open)}>{showTimeline?t("Hide full court board"):t("View full court board")}</button>
        </div>
      </section>}
      {coPilot&&selected&&canPlace&&!!board.matches.length&&<section className="es-court-queue" aria-label={t("Match day summary")}>
        {(beforePlay?["Needs a court","Up next"] as const:["Now","Up next","Needs a court"] as const).map(label=>{
          const matches=label==="Needs a court"?ready:board.matches.filter(m=>m.day===selected&&m.time&&
            m.state===(label==="Now"?"In play":"Upcoming")).sort((a,b)=>a.time!.localeCompare(b.time!));
          return <div key={label}><h3>{label}</h3>
            {!matches.length?<p>{label==="Needs a court"?t("No ready matches waiting"):t("No matches")}</p>:
              <ul className="es-run-matches">{matches.slice(0,label==="Now"?matches.length:3).map(m=><li key={m.id}>
                <strong>{m.title}</strong><p>{m.divisionName}{m.time?" · "+m.time+" · "+m.court:""}</p>
                {label==="Now"&&board.matches.some(next=>next.movable&&next.day===m.day&&next.court===m.court&&next.time&&m.time&&next.time>=m.time)&&
                  <button className="es-secondary" type="button" onClick={()=>{
                    const next=board.matches.filter(next=>next.movable&&next.day===m.day&&next.court===m.court&&next.time&&m.time&&next.time>=m.time)
                      .sort((a,b)=>a.time!.localeCompare(b.time!))[0];
                    setNotice("");setSuggestedDelay(15);setDelay(next);
                  }}>{t("Running late?")}</button>}
                {label==="Needs a court"&&canPlace?<button className="es-secondary" type="button" onClick={()=>beginPlacement(m)}>{t("Find a court for this match")}</button>:
                  label==="Up next"&&m.movable&&canPlace?<button className="es-secondary" type="button" onClick={()=>beginPlacement(m)}>{t("Move match")}</button>:
                  openMatch?<button className="es-secondary" type="button" onClick={()=>openMatch(m.division,m.match,m.team)}>{t("Open match")}</button>:null}
              </li>)}</ul>}
          </div>;
        })}
      </section>}
      {(!coPilot||showTimeline)&&<CourtTimeline
        courtFilter={courtFilter} onCourtFilter={setCourtFilter} courtChoices={board.courts}
        dropCourts={coPilot&&selected?board.courts.filter(court=>board.windows.some(window=>window.date===selected&&window.court===court.id)):undefined}
        onDropMatch={coPilot&&selected?(id,destinationCourt)=>{
          const booking=board.matches.find(match=>match.id===id&&match.movable);
          if(booking)setSuggesting({day:selected,booking,destinationCourt});
        }:undefined}
        advisory={hasAdvisory?<CourtAdvisory event={event} day={selected} reload={reload} onChanged={onChanged} onDelay={(id,minutes)=>{
        const target=board.matches.find(m=>m.id===id&&m.movable);if(target){setNotice("");setSuggestedDelay(minutes);setDelay(target);}
      }}/>:undefined} items={board.matches.flatMap(s=>s.day===selected&&s.court&&s.time?[{...s,court:s.court,time:s.time,
        division:integrated?s.divisionName:s.division,note:s.deskNote,open:beforePlay?s.movable&&canPlace?()=>beginPlacement(s):undefined:canOpenBooking(s)?()=>openBooking(s):undefined,delay:s.movable||s.team?.canDelay?()=>{setNotice("");setSuggestedDelay(15);setDelay(s);}:undefined,action:<>
          {!integrated&&<small>{s.divisionName}</small>}
          {s.stream&&<a href={s.stream.url} target="_blank" rel="noreferrer">{t("Watch")}</a>}
          {s.team?.canDelay&&<button className="es-secondary" type="button" onClick={()=>{setNotice("");setSuggestedDelay(15);setDelay(s);}}>{t("Delay team match")}</button>}
          {!s.team&&s.state==="In play"&&<button className="es-secondary" type="button" onClick={()=>{setEstimateError("");setEstimateMinutes("10");setEstimate(s);}}>{t("Update finish estimate")}</button>}
          {canPlace&&s.movable&&<button className="es-secondary" type="button" onClick={()=>beginPlacement(s)}>{t("Move match")}</button>}
          {openMatch&&!s.team&&s.ready&&<button className="es-secondary" type="button" onClick={()=>openBooking(s)}>
            {s.deskNote==="Score awaiting verification"?t("Verify score"):t("Open match")}
          </button>}
          {openMatch&&s.team&&(integrated||coPilot&&s.state!=="Finished")&&<button className="es-secondary" type="button" onClick={()=>openBooking(s)}>{s.state==="Finished"?t("Review match"):t("Open match")}</button>}
          <button className="es-secondary" type="button" onClick={()=>openDivision(s.division)}>{t("Open division")}</button>
        </>}]:[])}/>}
      {(!coPilot||showTimeline)&&unassigned.length>0&&<details><summary>{unassigned.length} {t("matches need a court")}</summary><ul className="es-run-matches">
        {unassigned.map(s=><li key={s.id}><div><strong>{s.title}</strong><p>{s.divisionName}</p></div>
          {canPlace&&<button className="es-secondary" type="button" onClick={()=>beginPlacement(s)}>{t("Assign court")}</button>}</li>)}
      </ul></details>}
      </>}
    </>}
    </section>}
    {estimate&&<aside className="es-court-recommendation" aria-label={t("Update finish estimate")}>
      <h3>{t("Update finish estimate")}</h3><p>{estimate.title} · {estimate.court}</p>
      <form onSubmit={e=>{e.preventDefault();void saveEstimate();}}>
        <label>{t("Minutes left in this match")}<input type="number" value={estimateMinutes} min={1} max={120} required onChange={e=>setEstimateMinutes(e.target.value)}/></label>
        <p>{t("This updates suggestions only. It does not move any matches.")}</p>
        {estimateError&&<p role="alert">{estimateError}</p>}
        <div className="es-reg-actions"><button type="submit" className="es-primary" disabled={estimateBusy}>{t("Update estimate")}</button>
          {estimate.estimatedFinishAt&&<button type="button" className="es-secondary" disabled={estimateBusy} onClick={()=>void saveEstimate(true)}>{t("Clear estimate")}</button>}
          <button type="button" className="es-secondary" onClick={()=>setEstimate(undefined)} disabled={estimateBusy}>{t("Cancel")}</button></div>
      </form>
    </aside>}
    {rehearsal&&<EventCourtRehearsal initialDay={selected} initialCourt={courtFilter} event={event} board={rehearsal} close={()=>{setRehearsal(undefined);onChanged();}} applied={count=>{
      setRehearsal(undefined);setNotice(count+(count===1?" booking applied to Live.":" bookings applied to Live."));onChanged();
    }}/> }
    {suggesting&&<CourtPlanHelper compactReview={compactReview} event={event} day={suggesting.day} booking={suggesting.booking} wholeEvent={suggesting.wholeEvent} destinationCourt={suggesting.destinationCourt}
      legacyVisibility={!isManagedPilotEvent(event)} publicFixtures={!board?.publication||board.publication==="fixtures"}
      close={()=>setSuggesting(undefined)} manual={()=>{setPlacing(suggesting.booking?.id);setSuggesting(undefined);}}
      saved={count=>{
        setDay(suggesting.day);setSuggesting(undefined);
        setNotice(count===1?"Court booking saved.":"Saved "+count+" court bookings.");
        onChanged();
      }}/>}
    {booking&&board&&<SharedCourtPlacement key={booking.id} booking={booking} board={board} activeDay={selected}
      close={()=>setPlacing(undefined)} refresh={onChanged} saved={date=>{setPlacing(undefined);setDay(date);setNotice("Booking saved to the shared schedule.");onChanged();}}
      send={async input=>{
        const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({...input,event,action:"event-court-place",division:booking.division,match:booking.match,revision:booking.revision})});
        const data=await response.json();
        return response.ok?{ok:true,preview:data.preview,receipt:data.receipt}:{ok:false,error:data.error??"Couldn’t save the booking.",stale:response.status===409};
      }}/>}
    {delay?.court&&delay.time&&<CourtDelayPanel compactReview={compactReview} key={delay.id} court={delay.court} time={delay.time} initialMinutes={suggestedDelay}
      canRelocate={!!board?.basis&&!delay.team&&isManagedPilotEvent(event)}
      scope={delay.team?"Preview this team tie’s upcoming matches on this court. Other bookings stay put.":integrated?"Preview changes to upcoming singles and doubles matches on this court. Team bookings and other courts stay put.":"Preview a delay to this match and later matches on this court, across divisions. Other courts won’t move."}
      preview={async (minutes,relocate)=>{
        const {response,data}=await sendDelay(minutes,relocate);
        return response.ok&&data.preview?{value:data.preview}:{error:data.error??"Couldn’t preview this event delay.",alternatives:data.alternatives};
      }}
      confirm={async (minutes,review,relocate)=>{
        const {response,data}=await sendDelay(minutes,relocate,review);
        if(!response.ok){
          if(response.status===409)onChanged();
          return {error:data.error??"Couldn’t apply this event delay.",stale:response.status===409};
        }
        setNotice((data.applied===1?"1 match moved.":data.applied+" matches moved.")+(delay.team?" No messages were sent.":" Registered players can see the updates in Player Passport. No messages were sent."));
        onChanged();
        return {value:undefined};
      }} onClose={()=>setDelay(undefined)}/>}
  </>;
}




