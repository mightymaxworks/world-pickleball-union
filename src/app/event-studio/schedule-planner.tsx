"use client";
import {useCourtLocale} from "./court-locale";


import EventTiming from "./event-timing";
import type {CourtBoardNavigation} from "./court-timeline";
import TimeSelect from "./time-select";
import { allowDrag, readDrag, startDrag } from "@/lib/scheduling/move-input";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent } from "react";
import { divisionKinds, drawFormats, type Division } from "@/lib/events/competition";
import { displayDate, type EventDraft } from "@/lib/events/model";
import { bookingIssue, defaultPlan, defaultRule, drawForPlan, generatePlan, MAX_COURTS, MAX_DAYS, MAX_MATCHES, MAX_SCENARIOS, parseScheduleBook, placementIssue, placementOptions, supported, timeMinutes, timeText, type Booking, type DrawMatch, type Placement, type Plan, type Rule, type ScheduleBook } from "@/lib/scheduling/planner";
import { keepRehearsalPreferences, readRehearsalPreferences, type RehearsalPreferences } from "@/lib/rehearsal/preferences";
import type { ScheduleWorkspace } from "@/lib/scheduling/service";

type View="estimate"|"courts"|"divisions"|"board";
const views:readonly [View,string][]=[["estimate","Estimate extra days"],["courts","Days & courts"],["divisions","Division windows"],["board","Court board"]];

const effectiveRule=(plan:Plan,d:Division)=>plan.rules.find(r=>r.division===d.id)??{...defaultRule(d),...plan.timing};
const updateRules=(plan:Plan,rules:Rule[])=>({...plan,rules:[...plan.rules.filter(r=>!rules.some(x=>x.division===r.division)),...rules]});
function SchedulePractice({collapsed,children}:{collapsed:boolean;children:React.ReactNode}){
  const {t}=useCourtLocale();
  return collapsed?<details className="es-schedule-scenario"><summary>{t("Practise the schedule")}</summary>{children}</details>:<>{children}</>;
}
function nextDay(day:string) {
  return new Date(Date.parse(day+"T00:00:00Z")+86_400_000).toISOString().slice(0,10);
}
type BoardItem={kind:"match";at:Placement;match:DrawMatch|undefined}|{kind:"booking";at:Booking};

export default function SchedulePlanner({courtNavigation,active,eventId,published,draft,saveEvent,goCompetition,onRehearse,onPreview,onDirty,simpleVenue=false,guidedVenue=false,privateCourtPlan=false}:{courtNavigation?:CourtBoardNavigation;active:boolean;privateCourtPlan?:boolean;simpleVenue?:boolean;guidedVenue?:boolean;eventId?:string;published:boolean;draft:EventDraft;saveEvent:()=>void;goCompetition:()=>void;onRehearse:(plan:string)=>void;onPreview:(plan:string,workspace:ScheduleWorkspace,timing:NonNullable<Plan["timing"]>,useDivisionTiming:boolean)=>string|undefined;onDirty:(dirty:boolean)=>void}) {
  const {t,locale,message:localMessage}=useCourtLocale();
  const [remembered,setRemembered]=useState<RehearsalPreferences>();
  const [workspace,setWorkspace]=useState<ScheduleWorkspace>();
  const [book,setBook]=useState<ScheduleBook>();
  const [planId,setPlanId]=useState("baseline");
  const [loadAttempt,setLoadAttempt]=useState(0);
  const [loadError,setLoadError]=useState("");
  const [view,setView]=useState<View>("courts");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [previewError,setPreviewError]=useState("");
  const [saving,setSaving]=useState(false);
  const savingRef=useRef(false);
  const [saveError,setSaveError]=useState("");
  const [ownDay,setOwnDay]=useState("");
  const selectedDay=courtNavigation?.day??ownDay,setSelectedDay=courtNavigation?.onDay??setOwnDay;
  const [move,setMove]=useState<DrawMatch|null>(null);
  const [moveTarget,setMoveTarget]=useState<Placement>();
  const [lastMove,setLastMove]=useState<{plan:string;after:Placement;before?:Placement}>();
  const boardFeedback=useRef<HTMLParagraphElement>(null);
  const [renaming,setRenaming]=useState(false);
  const [comparing,setComparing]=useState(false);
  const [removing,setRemoving]=useState(false);
  useEffect(()=>{
    if(!active||!eventId||workspace)return;
    const controller=new AbortController();
    fetch("/api/event-studio/schedule?event="+encodeURIComponent(eventId),{signal:controller.signal}).then(async response=>{
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Couldn’t load the schedule.");
      if(!controller.signal.aborted){
        const saved=readRehearsalPreferences(eventId);
        setRemembered(saved);setWorkspace(data);setBook(data.book);
        setPlanId((!guidedVenue&&data.book.plans.find((p:Plan)=>p.id===saved.plan)?.id)||data.book.plans[0].id);setLoadError("");
      }
    }).catch((err:unknown)=>{if(!controller.signal.aborted)setLoadError(err instanceof Error?err.message:"Couldn’t load the schedule.");});
    return ()=>controller.abort();
  },[active,eventId,guidedVenue,loadAttempt,workspace]);

  const hasRotation=draft.divisions.some(d=>d.kind==="rotational-doubles");
  const plan=book?.plans.find(p=>p.id===planId)??book?.plans[0];
  const dirty=!!workspace&&JSON.stringify(workspace.book)!==JSON.stringify(book);
  useEffect(()=>{onDirty(dirty);},[dirty,onDirty]);
  const day=plan?.days.includes(selectedDay)?selectedDay:plan?.days[0]??"";
  const draw=useMemo(()=>plan?drawForPlan(plan,draft.divisions):undefined,[plan,draft.divisions]);
  const byId=useMemo(()=>new Map(draw?.matches.map(m=>[m.id,m])),[draw]);
  const conflicts=useMemo(()=>plan&&draw?new Map([
    ...plan.placements.map(p=>[p.match,placementIssue(plan,byId.get(p.match),p,draw.matches)] as const),
    ...plan.bookings.map(b=>[b.id,bookingIssue(plan,b,draw.matches)] as const),
  ].filter(([,issue])=>issue!==null)):new Map<string,string|null>(),[plan,draw,byId]);
  const validPlaced=plan?.placements.filter(p=>byId.has(p.match)&&!conflicts.has(p.match)).length??0;
  const notPlaced=(draw?.matches.length??0)-(plan?.placements.filter(p=>byId.has(p.match)).length??0);
  const overLimit=!!draw&&draw.matches.length+(plan?.placements.filter(p=>p.pinned&&!byId.has(p.match)).length??0)>MAX_MATCHES;
  useEffect(()=>{if(error||message.startsWith("Match moved")||message==="Last move undone."){
    boardFeedback.current?.focus({preventScroll:true});boardFeedback.current?.scrollIntoView({block:"nearest"});
  }},[error,message]);
  function update(change:(current:Plan)=>Plan) {
    setBook(b=>b&&({...b,plans:b.plans.map(p=>p.id===plan?.id?change(p):p)}));
    setError("");setMessage("");setPreviewError("");
  }
  async function save() {
    if(!eventId||!workspace||!book||savingRef.current)return;
    const clean=parseScheduleBook(book);
    if(!clean){setSaveError("Check the court hours and division windows before saving.");return;}
    const snapshot=book;
    if(guidedVenue&&!clean.plans[0].timing)clean.plans[0].timing={minutes:20,rest:15};
    savingRef.current=true;setSaving(true);setSaveError("");
    try {
      const response=await fetch("/api/event-studio/schedule",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event:eventId,revision:workspace.revision,book:clean,privateFixtures:guidedVenue||!published})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Couldn’t save the schedule.");
      setBook(latest=>latest===snapshot?result.book:latest);
      setWorkspace({...result,eventRevision:workspace.eventRevision});
    }catch(err){setSaveError(err instanceof Error?err.message:"Couldn’t save the schedule.");}
    finally{savingRef.current=false;setSaving(false);}
  }
  const autosave=useEffectEvent(()=>void save());
  useEffect(()=>{
    if(!eventId||!workspace||!dirty||saving||saveError)return;
    const timer=window.setTimeout(autosave,700);
    return ()=>window.clearTimeout(timer);
  },[eventId,workspace,book,dirty,saving,saveError]);
  function generate() {
    if(!plan||!draw||overLimit)return;
    const placements=generatePlan(plan,draw.matches);
    update(p=>({...p,placements}));
    const remaining=draw.matches.length-placements.filter(p=>byId.has(p.match)).length;
    setMessage(remaining?`Schedule generated. ${remaining} matches weren’t placed in this pass.`:"Schedule generated. Review the court board for conflicts.");
  }
  function place(at:Placement) {
    if(!plan||!draw)return;
    const candidate={...plan,placements:[...plan.placements.filter(p=>p.match!==at.match),at]};
    return candidate.placements.length>MAX_MATCHES?"This scenario is at the planner’s match limit.":placementIssue(candidate,byId.get(at.match),at,draw.matches);
  }
  function openMatch(match:DrawMatch,target?:Placement) {
    setError("");setMoveTarget(target);setMove(match);
  }
  function submitMove(at:Placement) {
    if(!plan)return "Open a schedule plan first.";
    const before=plan.placements.find(p=>p.match===at.match);
    if(before&&before.date===at.date&&before.court===at.court&&before.start===at.start&&before.pinned===at.pinned)
      return "That is already the match’s time. Choose a different time or court.";
    const issue=place(at);
    if(issue)return issue;
    update(p=>({...p,placements:[...p.placements.filter(x=>x.match!==at.match),at]}));
    setLastMove({plan:plan.id,after:at,before});
    setMove(null);setMoveTarget(undefined);setSelectedDay(at.date);
    setMessage("Match moved to "+(plan.courts.find(c=>c.id===at.court)?.name??"court")+" at "+timeText(at.start)+".");
  }
  function undoMove() {
    if(!plan||!lastMove||lastMove.plan!==plan.id)return;
    const {before,after}=lastMove;
    const current=plan.placements.find(p=>p.match===after.match);
    if(!current||current.date!==after.date||current.court!==after.court||current.start!==after.start||current.pinned!==after.pinned){
      setError("This match has changed since the move. Choose its time directly.");setLastMove(undefined);return;
    }
    if(before){
      const issue=place(before);if(issue){setError("Couldn’t undo: "+issue);return;}
    }
    update(p=>({...p,placements:[...p.placements.filter(x=>x.match!==after.match),...(before?[before]:[])]}));
    setLastMove(undefined);setMessage("Last move undone.");if(before)setSelectedDay(before.date);
  }
  function dropAt(id:string,court:string,start:number,end?:number) {
    const match=byId.get(id);if(!plan||!day||!draw||!match)return;
    const current=plan.placements.find(p=>p.match===id);
    if(current&&current.date===day&&current.court===court&&(end===undefined||current.start>=start&&current.start<end)){
      setError("");setMessage("That match is already in this "+(end===undefined?"court.":"time block."));return;
    }
    const [checked]=placementOptions(plan,match,draw.matches,{date:day,court,start,end},1);
    if(checked){const issue=submitMove(checked);if(issue)setError(issue);return;}
    openMatch(match,{match:id,date:day,court,start,pinned:true});
    setError("No checked time fits here. Choose one of the alternatives or enter another time.");

  }
  function duplicate() {
    if(!book||!plan||book.plans.length>=MAX_SCENARIOS)return;
    const copy={...structuredClone(plan),id:crypto.randomUUID(),name:(plan.name.slice(0,53)+" copy").trim()};
    setBook({...book,plans:[...book.plans,copy]});setPlanId(copy.id);setRenaming(true);setRemoving(false);setMessage("");setError("");
  }

  return <fieldset className="es-schedule">
    <header className="es-schedule-head">
      <div><h1>{privateCourtPlan?t("Plan courts and matches"):simpleVenue?t("Venue & courts"):t("Courts")}</h1><p>{simpleVenue?
        t("Add courts and days, then set opening hours. The private plan saves automatically; match-day changes still need review."):
        t("Try days, courts and division windows before you publish. Only your organising workspace can see these plans.")}</p></div>
      {plan&&<div className="es-schedule-actions"><span className={"es-pill es-plan-save-state"+(saveError?" is-error":dirty||saving?" is-pending":" is-saved")} role="status">{saving?t("Saving plan…"):saveError?t("Plan not saved"):dirty?t("Saving shortly…"):workspace?.revision?(simpleVenue?t("Venue courts saved"):t("Plan saved privately")):t("Default court hours")}</span>
        {saveError&&<button type="button" className="es-primary" onClick={()=>void save()}>{t("Retry save")}</button>}</div>}
    </header>
    {!eventId?<><EventTiming key={JSON.stringify([draft.date,draft.divisions,draft.timezone])} draft={draft} plan={defaultPlan(draft.date)} published={false}/>
      <div className="es-schedule-panel"><p>{t("This estimate starts with two courts, 09:00–17:00. Create the private draft to change venue hours or keep the plan.")}</p>
        <button type="button" className="es-secondary" onClick={saveEvent}>{t("Create private draft")}</button></div></>:
    !plan||!draw||!book?loadError?<div className="es-schedule-panel"><p role="alert">{localMessage(loadError)}</p><button type="button" className="es-secondary" onClick={()=>{setLoadError("");setLoadAttempt(n=>n+1);}}>{t("Try again")}</button></div>:<p role="status">{t("Loading private schedule…")}</p>:<>
      {simpleVenue&&<p>{plan.id===book.plans[0].id?t("This venue plan supplies the courts used on match day."):t("This is a practice plan. Only the first plan supplies match-day courts.")}</p>}
      {simpleVenue&&view==="courts"&&<CourtSetup compact autoSaveDetails={!published} key={plan.id} plan={plan} day={day} setDay={setSelectedDay} eventDate={draft.date} timezone={draft.timezone} update={update} matches={draw.matches}/>}
      {guidedVenue&&plan.id===book.plans[0].id&&<fieldset className="es-fields">
        <legend>{t("Match timing")}</legend>
        <label>{t("Minutes per match")}<input type="number" min="5" max="120" defaultValue={plan.timing?.minutes??20}
          onBlur={e=>{const minutes=e.currentTarget.valueAsNumber;if(Number.isInteger(minutes)&&minutes>=5&&minutes<=120&&minutes!==(plan.timing?.minutes??20))update(p=>({...p,timing:{minutes,rest:p.timing?.rest??15}}));}}/></label>
        <label>{t("Minimum rest between matches (minutes)")}<input type="number" min="0" max="240" defaultValue={plan.timing?.rest??15}
          onBlur={e=>{const rest=e.currentTarget.valueAsNumber;if(Number.isInteger(rest)&&rest>=0&&rest<=240&&rest!==(plan.timing?.rest??15))update(p=>({...p,timing:{minutes:p.timing?.minutes??20,rest}}));}}/></label>
      </fieldset>}
      {hasRotation&&!guidedVenue&&plan.id===book.plans[0].id&&<fieldset className="es-fields">
        <legend>{t("Rotation match timing")}</legend>
        <p>{t("Save the match duration and rest time before suggesting rotation courts. These settings apply to the saved venue plan, not just a rehearsal.")}</p>
        <form className="es-court-preview-form" key={plan.id+JSON.stringify(plan.timing)} onSubmit={e=>{
          e.preventDefault();
          const form=new FormData(e.currentTarget),match=form.get("rotationMinutes"),pause=form.get("rotationRest");
          if(typeof match!=="string"||typeof pause!=="string"||!match.trim()||!pause.trim())return;
          const minutes=Number(match),rest=Number(pause);
          if(Number.isInteger(minutes)&&minutes>=5&&minutes<=120&&Number.isInteger(rest)&&rest>=0&&rest<=240){
            update(p=>({...p,timing:{minutes,rest}}));
          }
        }}>
          <div className="es-court-preview-fields">
            <label>{t("Minutes per match")}<input name="rotationMinutes" type="number" inputMode="numeric" min={5} max={120} step={1} required defaultValue={plan.timing?.minutes??20}/></label>
            <label>{t("Minimum rest between matches (minutes)")}<input name="rotationRest" type="number" inputMode="numeric" min={0} max={240} step={1} required defaultValue={plan.timing?.rest??15}/></label>
          </div>
          <button type="submit" className="es-primary" disabled={saving}>{t("Save match timing")}</button>
          {plan.timing&&!dirty&&!saving&&<p role="status">{t("Match timing saved")}</p>}
        </form>
      </fieldset>}
      {simpleVenue&&plan.id===book.plans[0].id&&!workspace?.revision&&
        <button className="es-primary" type="button" disabled={saving||!plan.windows.length} onClick={()=>void save()}>{t("Save venue courts")}</button>}
      <details className="es-schedule-scenario"><summary>{simpleVenue?t("Practice plans"):t("Schedule plans")} · {plan.name}</summary>
        <label>{t("Scenario")}<select value={plan.id} onChange={e=>{setPlanId(e.target.value);if(eventId)keepRehearsalPreferences(eventId,{plan:e.target.value,minutes:undefined,rest:undefined,divisionTiming:undefined});setMove(null);setRenaming(false);setRemoving(false);setError("");setMessage("");setPreviewError("");}}>{book.plans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <div className="es-schedule-actions">
          <button type="button" className="es-secondary" onClick={duplicate} disabled={book.plans.length>=MAX_SCENARIOS}>{t("Duplicate")}</button>
          <button type="button" className="es-back" onClick={()=>setRenaming(v=>!v)} aria-expanded={renaming}>{t("Rename")}</button>
          {book.plans.length>1&&<button type="button" className="es-back" onClick={()=>setComparing(v=>!v)} aria-expanded={comparing}>{t("Compare")}</button>}
          {book.plans.length>1&&<button type="button" className="es-back" onClick={()=>setRemoving(v=>!v)} aria-expanded={removing}>{t("Remove scenario")}</button>}
        </div>
        {removing&&<div className="es-schedule-actions"><p>{locale==="zh-Hans"?<>从此工作台移除 <strong>{plan.name}</strong>？</>:<>Remove <strong>{plan.name}</strong> from this workspace?</>}</p><button type="button" className="es-secondary" onClick={()=>{const remaining=book.plans.filter(p=>p.id!==plan.id);setBook({...book,plans:remaining});setPlanId(remaining[0].id);setRemoving(false);setMove(null);setRenaming(false);setError("");setMessage("");}}>{t("Remove")}</button><button type="button" className="es-back" onClick={()=>setRemoving(false)}>{t("Cancel")}</button></div>}
        {renaming&&<form className="es-schedule-actions" onSubmit={e=>{e.preventDefault();const value=String(new FormData(e.currentTarget).get("name")??"").trim();if(!value)return;update(p=>({...p,name:value}));setRenaming(false);}}>
          <label>{t("Scenario name")}<input required name="name" maxLength={60} defaultValue={plan.name} key={plan.id}/></label><button type="submit" className="es-secondary">{t("Apply name")}</button>
        </form>}
      </details>
      {comparing&&book.plans.length>1&&<ScenarioCompare plans={book.plans} divisions={draft.divisions}/>}
      {draft.divisions.length>0&&draft.divisions.every(d=>d.kind==="rotational-doubles")?<p>{t("For rotational doubles, prepare the player list and preview the rounds to suggest court times.")}</p>:<SchedulePractice collapsed={simpleVenue&&!privateCourtPlan}>
        <section className="es-schedule-panel" aria-label={t("Whole-event schedule")}>
        <div><h2>{t("Plan your schedule")}</h2>
          <p>{t("Check whether all divisions fit on your courts. Uses expected entries. Nothing goes live.")}</p></div>
        <form className="es-court-preview-form" key={plan.id+JSON.stringify(plan.timing)} onChange={e=>{
          if(!eventId)return;
          const form=new FormData(e.currentTarget),minutes=Number(form.get("matchMinutes")),rest=Number(form.get("restMinutes"));
          if(form.get("matchMinutes")&&form.get("restMinutes")&&Number.isInteger(minutes)&&minutes>=5&&minutes<=120&&Number.isInteger(rest)&&rest>=0&&rest<=240){
            keepRehearsalPreferences(eventId,{plan:plan.id,minutes,rest,divisionTiming:form.has("divisionTiming")});
          }
        }} onSubmit={e=>{
          e.preventDefault();
          const data=new FormData(e.currentTarget);
          if(workspace&&!dirty){
            if(eventId){
              const prefs={plan:plan.id,mode:"expected" as const,minutes:Number(data.get("matchMinutes")),rest:Number(data.get("restMinutes")),divisionTiming:data.has("divisionTiming"),overlap:false};
              keepRehearsalPreferences(eventId,prefs);setRemembered(prefs);
            }
            setPreviewError(onPreview(plan.id,workspace,{minutes:Number(data.get("matchMinutes")),rest:Number(data.get("restMinutes"))},data.has("divisionTiming"))??"");
          }
        }}>
          <div className="es-court-preview-fields">
            <label>{t("Minutes per match")}<input name="matchMinutes" type="number" inputMode="numeric" min={5} max={120} step={1} required defaultValue={(remembered?.plan===plan.id?remembered.minutes:undefined)??plan.timing?.minutes??20}/></label>
            <label>{t("Rest between matches (minutes)")}<input name="restMinutes" type="number" inputMode="numeric" min={0} max={240} step={1} required defaultValue={(remembered?.plan===plan.id?remembered.rest:undefined)??plan.timing?.rest??15}/></label>
          </div>
          <button type="submit" className="es-primary" disabled={dirty||!draft.divisions.length||!plan.windows.length}>{t("Preview schedule")}</button>
          {plan.rules.length>0&&<details><summary>{t("Division timing")}</summary>
            <label className="rh-check"><input type="checkbox" name="divisionTiming" defaultChecked={remembered?.plan===plan.id&&remembered.divisionTiming===true}/> {t("Use saved timing overrides")}</label>
            <p>{t("By default, the times above apply to every division in this preview. Division day and court limits still apply.")}</p>
          </details>}
        </form>
        {!draft.divisions.length?<p>{t("Add a division before previewing matches.")} <button type="button" className="es-back" onClick={goCompetition}>{t("Open event settings")}</button></p>:
        !plan.windows.length?<p>{t("Open at least one court before previewing matches.")} {view!=="courts"&&<button type="button" className="es-back" onClick={()=>setView("courts")}>{t("Set court hours")}</button>}</p>:null}
        {dirty&&!saveError&&<p role="status">{t("Saving court changes. The preview will use the saved plan.")}</p>}
        {previewError&&<div role="alert"><p>{localMessage(previewError)}</p>
          {previewError.includes("supported expected field")||previewError.includes("too many fixtures")?<button type="button" className="es-secondary" disabled={dirty} onClick={()=>onRehearse(plan.id)}>{t("Adjust preview inputs")}</button>:null}
        </div>}
      </section>
      </SchedulePractice>}
      {saveError&&<p className="es-error" role="alert">{localMessage(saveError)}</p>}
      {error&&<p className="es-error" role="alert" tabIndex={-1} ref={boardFeedback}>{localMessage(error)}</p>}
      {message&&<div className="es-schedule-move-result"><p className="es-message" role="status" tabIndex={-1} ref={error?undefined:boardFeedback}>{localMessage(message)}</p>
        {lastMove?.plan===plan.id&&<button type="button" className="es-secondary" onClick={undoMove}>{t("Undo last move")}</button>}</div>}
      <details className="es-schedule-scenario">
        <summary>{t("More court settings")}</summary>
        <nav className="es-schedule-steps" aria-label={t("Schedule setup")}>{views.map(([key,title])=><button type="button" key={key} className="es-section-tab" aria-pressed={view===key} onClick={()=>{setView(key);setMove(null);}}>{t(title)}</button>)}</nav>
      </details>
      {view==="estimate"&&<EventTiming key={JSON.stringify([plan,draft.date,draft.divisions,draft.timezone])} draft={draft} plan={plan} eventId={eventId} published={published}
        onApply={next=>{update(()=>next);setMessage("Suggested days and timing added. Existing match pins and reservations are unchanged.");}}/>}
      {!simpleVenue&&view==="courts"&&<CourtSetup autoSaveDetails={!published} key={plan.id} plan={plan} day={day} setDay={setSelectedDay} eventDate={draft.date} timezone={draft.timezone} update={update} matches={draw.matches}/>}
      {view==="divisions"&&<DivisionSetup key={plan.id} plan={plan} divisions={draft.divisions} update={update}/>}
      {view==="board"&&(draw.matches.length>0||plan.placements.length>0)&&<details className="es-schedule-panel">
        <summary>{t("Round-robin draft placements")}</summary>
        <div className="es-schedule-title"><div><h2>{t("Edit round-robin placements")}</h2><p>{t("This older board is for saving and editing round-robin draft times. All formats can be previewed in Rehearse.")}</p></div><DayPicker plan={plan} day={day} setDay={setSelectedDay}/></div>
        <p>{locale==="zh-Hans"?`已无冲突安排 ${validPlaced}/${draw.matches.length} 场比赛`:`${validPlaced} of ${draw.matches.length} matches placed without conflicts`}{conflicts.size?(locale==="zh-Hans"?` · ${conflicts.size} 项待处理`:` · ${conflicts.size} flagged items`):""}</p>
        {draw.matches.length>0&&plan.windows.length>0&&!overLimit&&<button type="button" className="es-secondary" onClick={generate}>{plan.placements.length?t("Regenerate unpinned"):t("Generate round-robin placements")}</button>}
        {overLimit&&<p>{locale==="zh-Hans"?`此看板最多安排 ${MAX_MATCHES} 场比赛。请使用预览赛程检查更大的参赛规模。`:`This board can place up to ${MAX_MATCHES} matches. Use Preview schedule to check a larger field.`}</p>}
        {move&&<MoveMatch key={move.id+":"+moveTarget?.court+":"+moveTarget?.start} match={move} matches={draw.matches} plan={plan} day={day} target={moveTarget} submit={submitMove} close={()=>{setMove(null);setMoveTarget(undefined);setError("");}}/>}
        <div className="es-schedule-board">{day&&plan.courts.map(c=>{
          const w=plan.windows.find(x=>x.date===day&&x.court===c.id);
          const rows:BoardItem[]=[
            ...plan.placements.filter(p=>p.date===day&&p.court===c.id).map(at=>({kind:"match",at,match:byId.get(at.match)} as const)),
            ...plan.bookings.filter(b=>b.date===day&&b.court===c.id).map(at=>({kind:"booking",at} as const)),
          ];
          rows.sort((a,b)=>a.at.start-b.at.start);
          return <article key={c.id} className="es-schedule-lane"><h3>{c.name}</h3><p>{w?`${timeText(w.start)} – ${timeText(w.end)}`:t("Closed")}</p>
            {w&&<div className="es-schedule-drop" data-court={c.name} onDragOver={e=>{if(allowDrag(e,"placement"))e.currentTarget.dataset.dropReady="true";}}
              onDragLeave={e=>{delete e.currentTarget.dataset.dropReady;}} onDrop={e=>{delete e.currentTarget.dataset.dropReady;const id=readDrag(e,"placement");if(id)dropAt(id,c.id,plan.placements.find(p=>p.match===id)?.start??w.start);}}>{locale==="zh-Hans"?`拖放比赛至此，为 ${c.name} 查找时间`:`Drop a match here to find a time on ${c.name}`}</div>}
            {rows.length===0&&<p>{w?t("No slots placed"):t("No court availability")}</p>}
            <ul>{rows.map(row=>{
              const key=row.kind==="match"?row.at.match:row.at.id, issue=conflicts.get(key);
              return <li key={key} className={issue?"es-schedule-conflict":undefined}
                onDragOver={w?e=>{if(allowDrag(e,"placement"))e.currentTarget.dataset.dropReady="true";}:undefined}
                onDragLeave={e=>{delete e.currentTarget.dataset.dropReady;}} onDrop={w?e=>{
                  delete e.currentTarget.dataset.dropReady;const id=readDrag(e,"placement");if(id)dropAt(id,c.id,row.at.start,Math.min(w.end,row.at.start+30));
                }:undefined}>
                <div className="es-schedule-slot"><time>{timeText(row.at.start)}</time><div><strong>{row.kind==="booking"?row.at.name:row.match?.name??t("Outdated fixture")}</strong>
                <small>{row.kind==="booking"?(locale==="zh-Hans"?`场地预约 · ${row.at.minutes} 分钟`:`Court reservation · ${row.at.minutes} min`):row.match?fixtureLabel(row.match,draft.divisions,locale):t("Draw settings changed")}</small></div>
                {(row.kind==="booking"||row.at.pinned)&&<span className="es-pill">{row.kind==="booking"?t("Reserved"):t("Pinned")}</span>}</div>
                {issue&&<small className="es-schedule-warning">{localMessage(issue)}</small>}
                {row.kind==="match"?<div className="es-schedule-actions">
                  {row.match&&<><span aria-hidden="true" className="rh-drag-label" draggable onDragStart={e=>startDrag(e,"placement",row.match!.id)}>{t("⋮⋮ Drag")}</span>
                    <button type="button" className="es-secondary" onClick={()=>openMatch(row.match!)} aria-label={t("Move")+" "+row.match.name}>{t("Move")}</button></>}
                  <button type="button" className="es-back" onClick={()=>update(p=>({...p,placements:p.placements.map(x=>x.match===key?{...x,pinned:!x.pinned}:x)}))} disabled={!row.match&&!row.at.pinned}>{row.at.pinned?t("Unpin"):t("Pin")}</button>
                  <button type="button" className="es-back" onClick={()=>update(p=>({...p,placements:p.placements.filter(x=>x.match!==key)}))}>{row.match?t("Unassign"):t("Remove")}</button>
                </div>:<button type="button" className="es-back" onClick={()=>update(p=>({...p,bookings:p.bookings.filter(x=>x.id!==key)}))}>{t("Remove reservation")}</button>}
              </li>;
            })}</ul>
          </article>;
        })}</div>
        {notPlaced>0&&!overLimit&&<details className="es-schedule-unplaced"><summary>{notPlaced} {t("unassigned")} {notPlaced===1?t("match"):t("matches")}</summary>
          <ul>{draw.matches.filter(m=>!plan.placements.some(p=>p.match===m.id)).map(m=><li key={m.id}><span><strong>{m.name}</strong> · {fixtureLabel(m,draft.divisions,locale)}</span><button type="button" className="es-back" onClick={()=>openMatch(m)}>{t("Place match")}</button></li>)}</ul>
        </details>}
        <p className="es-blank">{t("Numbered entries are placeholders. This board can’t check players who enter several divisions.")}</p>
      </details>}
      {view==="board"&&!draw.matches.length&&!plan.placements.length&&<p>{t("Use Preview schedule above to see the fixtures for this event.")}</p>}
    </>}
  </fieldset>;
}

function fixtureLabel(match:DrawMatch,divisions:readonly Division[],locale:string) {
  const d=divisions.find(x=>x.id===match.division);
  const unit=d&&divisionKinds[d.kind].units==="players"?"Player":"Pair";
  return locale==="zh-Hans"?`第 ${match.round} 轮 · ${unit==="Player"?"球员":"组合"} ${match.a} 对 ${match.b}`:`Round ${match.round} · ${unit} ${match.a} vs ${match.b}`;
}

function DayPicker({plan,day,setDay}:{plan:Plan;day:string;setDay:(day:string)=>void}) {
  const {t,date:localDate}=useCourtLocale();
  return plan.days.length?<label className="es-schedule-day">{t("Day")}<select value={day} onChange={e=>setDay(e.target.value)}>{plan.days.map(d=><option key={d} value={d}>{localDate(d)}</option>)}</select></label>:null;
}

function readTimes(form:FormData,defaultStart=0,defaultEnd=1440) {
  const from=String(form.get("start")??""), to=String(form.get("end")??"");
  return {start:from?timeMinutes(from):defaultStart,end:to==="24:00"?1440:to?timeMinutes(to):defaultEnd};
}
function validTimes(start:number,end:number) {return Number.isFinite(start)&&Number.isFinite(end)&&start<end;}
function TimeFields({start,end,required=false}:{start:number;end:number;required?:boolean}) {
  const {t}=useCourtLocale();
  return <><label>{t("From")}<TimeSelect name="start" required={required} defaultValue={start===0&&!required?"":timeText(start)} placeholder={required?t("Choose a time"):t("No start restriction")}/></label><label>{t("Until")}<TimeSelect name="end" midnight required={required} defaultValue={end===1440&&!required?"":timeText(end)} placeholder={required?t("Choose a time"):t("No end restriction")}/></label></>;
}
type Update=(change:(plan:Plan)=>Plan)=>void;

const nameKey=(hours:Plan["windows"][number]|undefined)=>hours?"open":"closed";
function CourtDetails({court,hours,autoSave,compact,otherNames,onSave,children}:{compact:boolean;court:Plan["courts"][number];hours:Plan["windows"][number]|undefined;autoSave:boolean;otherNames:string[];onSave:(name:string,start:number,end:number)=>void;children:React.ReactNode}){
  const {t,message:localMessage}=useCourtLocale();
  const [name,setName]=useState(court.name);
  const [start,setStart]=useState(hours?timeText(hours.start):"09:00");
  const [end,setEnd]=useState(hours?timeText(hours.end):"17:00");
  const [issue,setIssue]=useState("");
  function commit(nextName:string,from:string,until:string){
    const clean=nextName.trim(),a=timeMinutes(from),b=timeMinutes(until);
    if(!clean||otherNames.some(x=>x.toLowerCase()===clean.toLowerCase())){setIssue("Choose a unique court name.");return;}
    if(hours&&!validTimes(a,b)){setIssue("Court closing time must be after opening time.");return;}
    setIssue("");
    if(clean!==court.name||hours&&(a!==hours.start||b!==hours.end))onSave(clean,a,b);
  }
  return <form onSubmit={e=>{e.preventDefault();commit(name,start,end);}}>
    <label>{t("Court name")}<input name="court" required value={name} maxLength={40} onChange={e=>setName(e.target.value)}
      onBlur={()=>{if(autoSave)commit(name,start,end);}}/></label>
    {hours?<><label>{t("From")}<TimeSelect aria-label={t("From")} minuteLabel={t("Opening minutes")} name="start" required value={start} onChange={next=>{setStart(next);if(autoSave)commit(name,next,end);}}/></label>
      <label>{t("Until")}<TimeSelect aria-label={t("Until")} minuteLabel={t("Closing minutes")} name="end" midnight required value={end} onChange={next=>{setEnd(next);if(autoSave)commit(name,start,next);}}/></label></>:<span className="es-pill">{t("Closed")}</span>}
    {!autoSave&&<button type="submit" className="es-secondary">{compact?t("Save court details"):t("Apply")}</button>}
    {issue&&<div className="es-court-issue"><p className="es-error" role="alert">{localMessage(issue)} {t("These edits are not saved.")}</p><button type="button" className="es-back" onClick={()=>{setName(court.name);setStart(hours?timeText(hours.start):"09:00");setEnd(hours?timeText(hours.end):"17:00");setIssue("");}}>{t("Discard invalid edits")}</button></div>}
    {children}
  </form>;
}
function CourtSetup({plan,day,setDay,eventDate,timezone,update,matches,compact=false,autoSaveDetails=false}:{compact?:boolean;autoSaveDetails?:boolean;plan:Plan;day:string;setDay:(date:string)=>void;eventDate:string;timezone:string;update:Update;matches:DrawMatch[]}) {
  const {t,date:localDate,message:localMessage}=useCourtLocale();
  const [error,setError]=useState("");
  const [feedback,setFeedback]=useState("");
  function addDay(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value=String(new FormData(e.currentTarget).get("date")??"");
    if(!value||plan.days.includes(value)||plan.days.length>=MAX_DAYS){setError("Choose a new day that isn’t already on this schedule.");return;}
    update(p=>({...p,days:[...p.days,value].sort(),windows:[...p.windows,...p.courts.map(c=>({date:value,court:c.id,start:540,end:1020}))]}));
    setDay(value);setError("");setFeedback(displayDate(value)+" added to the private plan.");
  }
  function removeDay() {
    if(plan.bookings.some(b=>b.date===day)||plan.placements.some(p=>p.date===day)){setError("Move or remove the matches and reservations on this day first.");return;}
    if(plan.rules.some(r=>r.days.length===1&&r.days[0]===day)){setError("Change divisions that require this day before removing it.");return;}
    update(p=>({...p,days:p.days.filter(x=>x!==day),windows:p.windows.filter(x=>x.date!==day),
      rules:p.rules.map(r=>({...r,days:r.days.filter(x=>x!==day),preferred:r.preferred===day?"":r.preferred}))}));
    setError("");
  }
  function addCourt(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const form=e.currentTarget;
    const name=String(new FormData(form).get("court")??"").trim();
    if(!name||plan.courts.some(c=>c.name.toLowerCase()===name.toLowerCase())||plan.courts.length>=MAX_COURTS){setError("Choose a unique court name.");return;}
    const id=crypto.randomUUID();
    update(p=>({...p,courts:[...p.courts,{id,name}],windows:[...p.windows,...p.days.map(date=>({date,court:id,start:540,end:1020}))]}));
    form.reset();setError("");setFeedback(name+" added to the private plan.");
  }
  function putBooking(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const form=e.currentTarget, data=new FormData(form);
    const booking:Booking={id:crypto.randomUUID(),name:String(data.get("label")??"").trim(),date:day,court:String(data.get("court")??""),start:timeMinutes(String(data.get("when")??"")),minutes:Number(data.get("duration"))};
    if(!booking.name||!Number.isInteger(booking.start)||!Number.isInteger(booking.minutes)||booking.minutes<5||booking.start+booking.minutes>1440){setError("Enter a reservation name and a time that fits within this day.");return;}
    if(plan.bookings.length>=120){setError("This scenario already has 120 reservations.");return;}
    const issue=bookingIssue({...plan,placements:plan.placements.filter(p=>p.pinned)},booking,matches);
    if(issue){setError(issue);return;}
    const freed=plan.placements.filter(p=>!p.pinned&&bookingIssue({...plan,placements:[p]},booking,matches)==="Overlaps a scheduled match.").map(p=>p.match);
    update(p=>({...p,bookings:[...p.bookings,booking],placements:p.placements.filter(x=>!freed.includes(x.match))}));
    form.reset();setError(freed.length?`Reservation added. ${freed.length} unpinned slots were cleared. Regenerate to place them again.`:"");
  }
  return <section className="es-schedule-panel">
    <div className="es-schedule-title"><div><h2>{t("Days & courts")}</h2><p>{plan.days.length} {plan.days.length===1?t("day"):t("days")} · {plan.courts.length} {plan.courts.length===1?t("court"):t("courts")} · {timezone}</p><p>{autoSaveDetails?t("Court changes save automatically when valid."):t("Changes to court details must be confirmed in this private plan.")}</p></div><DayPicker plan={plan} day={day} setDay={setDay}/></div>
    <div className="es-schedule-inline">
      <form className="es-schedule-actions" onSubmit={addDay}><label>{t("New day")}<input required type="date" name="date" min="1900-01-01" max="9999-12-31" key={plan.days.at(-1)??eventDate} defaultValue={plan.days.at(-1)&&plan.days.at(-1)!=="9999-12-31"?nextDay(plan.days.at(-1)!):eventDate}/></label>
        <button type="submit" className="es-secondary" disabled={plan.days.length>=MAX_DAYS}>{t("Add day")}</button></form>
      <form className="es-schedule-actions" onSubmit={addCourt}><label>{t("New court")}<input required name="court" maxLength={40} placeholder={t("Centre Court")}/></label><button type="submit" className="es-secondary" disabled={plan.courts.length>=MAX_COURTS}>{t("Add court")}</button></form>
    </div>
    {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
    {feedback&&!error&&<p className="es-court-feedback" role="status">{localMessage(feedback)}</p>}
    {day&&<><div className="es-schedule-hours">{plan.courts.map(c=>{
      const hours=plan.windows.find(w=>w.date===day&&w.court===c.id);
      const form=<CourtDetails key={[day,c.id,nameKey(hours)].join(":")} court={c} hours={hours} autoSave={autoSaveDetails} compact={compact} otherNames={plan.courts.filter(x=>x.id!==c.id).map(x=>x.name)}
        onSave={(name,start,end)=>{
          setError("");setFeedback(name+" updated in the private plan.");
          update(p=>({...p,courts:p.courts.map(x=>x.id===c.id?{...x,name}:x),
            windows:hours?p.windows.map(w=>w.date===day&&w.court===c.id?{...w,start,end}:w):p.windows}));
        }}>
        <button type="button" className="es-back" onClick={()=>{setError("");update(p=>({...p,windows:hours?p.windows.filter(w=>w.date!==day||w.court!==c.id):[...p.windows,{date:day,court:c.id,start:540,end:1020}]}));}}>{hours?t("Close court"):t("Reopen court")}</button>
        <button type="button" className="es-back" onClick={()=>{
          if(plan.placements.some(p=>p.court===c.id)||plan.bookings.some(b=>b.court===c.id)){setError("Move or remove the slots and reservations on this court first.");return;}
          setError("");update(p=>({...p,courts:p.courts.filter(x=>x.id!==c.id),windows:p.windows.filter(w=>w.court!==c.id)}));
        }}>{t("Remove court")}</button>
      </CourtDetails>;
      return compact?<details key={c.id} className="es-venue-court">
        <summary><strong>{c.name}</strong><span>{hours?timeText(hours.start)+"–"+timeText(hours.end):t("Closed")}</span></summary>{form}
      </details>:form;
    })}</div><button type="button" className="es-back" onClick={removeDay}>{t("Remove")} {localDate(day)}</button>
    <details className="es-schedule-unplaced"><summary>{t("Reserve court time")}</summary>
      <p>{t("Block time for a final, clinic, warm-up or venue break. Reservations stay fixed when you generate.")}</p>
      <form className="es-schedule-actions" key={day} onSubmit={putBooking}>
        <label>{t("Reservation")}<input name="label" required maxLength={80} placeholder={t("Open final")}/></label>
        <label>{t("Court")}<select name="court" required>{plan.windows.filter(w=>w.date===day).map(w=><option key={w.court} value={w.court}>{plan.courts.find(c=>c.id===w.court)?.name}</option>)}</select></label>
        <label>{t("Start")}<TimeSelect name="when" required/></label>
        <label>{t("Minutes")}<input name="duration" type="number" min={5} max={1440} required defaultValue={30}/></label>
        <button type="submit" className="es-secondary" disabled={!plan.windows.some(w=>w.date===day)}>{t("Add reservation")}</button>
      </form>
    </details></>}
  </section>;
}

function DivisionSetup({plan,divisions,update}:{plan:Plan;divisions:readonly Division[];update:Update}) {
  const {t,locale,message:localMessage}=useCourtLocale();
  const candidates=divisions.filter(d=>supported(d)||d.format==="pools");
  const [chosen,setChosen]=useState<string[]>([]);
  const [chosenDivision,setChosenDivision]=useState("");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const active=candidates.find(d=>d.id===chosenDivision)??candidates[0];
  const rule=active&&effectiveRule(plan,active);
  const selected=candidates.filter(d=>chosen.includes(d.id));
  function windowFrom(data:FormData) {
    const {start,end}=readTimes(data),days=data.getAll("allowed").map(String),preferred=String(data.get("preferred")??"");
    if(!validTimes(start,end)||preferred&&days.length&&!days.includes(preferred)){
      setError("Use a closing time after the start, and pick a preferred day within the required days.");
      setMessage("");return null;
    }
    return {start,end,days,preferred,split:data.has("split")};
  }
  function apply(e:FormEvent<HTMLFormElement>,targets:Division[],includeSize:boolean) {
    e.preventDefault();
    const data=new FormData(e.currentTarget), window=windowFrom(data);
    if(!window||!targets.length)return;
    const size=Number(data.get("size")??rule?.size),minutes=Number(data.get("minutes")),rest=Number(data.get("rest"));
    if(includeSize&&(![size,minutes,rest].every(Number.isInteger)||size<3||size>16||minutes<5||minutes>120||rest<0||rest>240)){
      setError("Enter 3–16 entries, a 5–120 minute slot and 0–240 minutes of rest.");return;
    }
    update(p=>updateRules(p,targets.map(d=>({...effectiveRule(p,d),...window,...(includeSize?{size,minutes,rest}:{})}))));
    setError("");
    setMessage(targets.some(d=>d.format==="pools")?"Windows applied to the private plan. Use Rehearsal to test groups and knockouts.":
      targets.length===1?"Window applied. Regenerate to test it.":`Window applied to ${targets.length} divisions. Regenerate to test it.`);
  }

  return <section className="es-schedule-panel">
    <div className="es-schedule-title"><div><h2>{t("Division windows")}</h2><p>{t("Require a day or time window, or leave it flexible and suggest a preferred day.")}</p></div></div>
    {!plan.days.length&&<p className="es-blank">{t("Add days under Days & courts to assign required or preferred dates.")}</p>}
    {message&&<p className="es-message" role="status">{localMessage(message)}</p>}
    {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
    {active&&rule&&<>
      <label>{t("Division")}<select value={active.id} onChange={e=>{setChosenDivision(e.target.value);setMessage("");setError("");}}>{candidates.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <form className="es-schedule-rule" key={JSON.stringify([rule,plan.days])} onSubmit={e=>apply(e,[active],true)}>
        <WindowFields plan={plan} rule={rule}/>
        <details><summary>{t("Simulation settings")} · {active.format==="pools"?t("Entry count set in Rehearsal"):rule.size+" "+t(divisionKinds[active.kind].units)} · {locale==="zh-Hans"?`每场 ${rule.minutes} 分钟 · 休息 ${rule.rest} 分钟`:`${rule.minutes} min per match · ${rule.rest} min rest`}</summary>
          <div className="es-schedule-actions">
            {active.format!=="pools"&&<label>{t("Simulated")} {t(divisionKinds[active.kind].units)}<input name="size" type="number" min={3} max={16} required defaultValue={rule.size}/></label>}
            <label>{t("Minutes per match")}<input name="minutes" type="number" min={5} max={120} required defaultValue={rule.minutes}/></label>
            <label>{t("Minimum rest (minutes)")}<input name="rest" type="number" min={0} max={240} required defaultValue={rule.rest}/></label>
          </div>
        </details>
        {active.format==="pools"?<p className="es-blank">{t("Save these windows, then use Rehearse this tournament to see the group matches and knockout bracket.")}</p>:
          active.capacity!==null&&active.capacity!==rule.size&&<p className="es-blank">{locale==="zh-Hans"?`此组别报名容量为 ${active.capacity} ${t(divisionKinds[active.kind].units)}，仅模拟 ${rule.size} 个名额。这不会改变报名容量。`:`This division’s entry capacity is ${active.capacity} ${divisionKinds[active.kind].units}. Only ${rule.size} are simulated. This does not change registration capacity.`}</p>}
        <button type="submit" className="es-secondary">{t("Apply division settings")}</button>
      </form>
    </>}
    {candidates.length>1&&<details className="es-schedule-unplaced"><summary>{t("Apply a window to several divisions")}</summary>
      <p>{t("Put related divisions on the same day without changing their field size, slot length or rest rules.")}</p>
      <div className="es-schedule-checks">{candidates.map(d=><label key={d.id}><input type="checkbox" checked={chosen.includes(d.id)} onChange={e=>setChosen(ids=>e.target.checked?[...ids,d.id]:ids.filter(x=>x!==d.id))}/>{d.name}</label>)}</div>
      <form className="es-schedule-rule" onSubmit={e=>apply(e,selected,false)} key={plan.days.join(",")}>
        <WindowFields plan={plan}/>
        <button type="submit" className="es-secondary" disabled={!selected.length}>{locale==="zh-Hans"?`将时间段应用于 ${selected.length} 个组别`:`Apply window to ${selected.length} ${selected.length===1?"division":"divisions"}`}</button>
      </form>
    </details>}
    {divisions.some(d=>!supported(d))&&<details className="es-schedule-unplaced" open={!candidates.length||undefined}><summary>{t("Divisions to check in Rehearsal")}</summary>
      <p>{t("The Schedule match list only generates singles and doubles round robins. To see group-to-knockout, elimination or team matches, open Rehearse this tournament.")}</p>
      <ul>{divisions.filter(d=>!supported(d)).map(d=><li key={d.id}><span>{d.name}</span><small>{t(drawFormats[d.format])}{d.kind==="team"?" · "+t("Team event"):""}</small></li>)}</ul></details>}
  </section>;
}

function WindowFields({plan,rule}:{plan:Plan;rule?:Rule}) {
  const {t,date:localDate}=useCourtLocale();
  return <>
    {!!plan.days.length&&<fieldset className="es-schedule-days"><legend>{t("Required days")}</legend><div className="es-schedule-checks">{plan.days.map(d=><label key={d}><input type="checkbox" name="allowed" value={d} defaultChecked={rule?.days.includes(d)}/>{localDate(d)}</label>)}</div><p>{t("Leave all unchecked to allow any day.")}</p></fieldset>}
    <div className="es-schedule-actions">
      <label>{t("Preferred day")}<select name="preferred" defaultValue={rule?.preferred??""}><option value="">{t("No preference")}</option>{plan.days.map(d=><option key={d} value={d}>{localDate(d)}</option>)}</select></label>
      <TimeFields start={rule?.start??0} end={rule?.end??1440}/>
    </div>
    <p>{t("Leave times blank for any open court hours.")}</p>
    <label className="es-schedule-check"><input type="checkbox" name="split" defaultChecked={rule?.split??false}/> {t("Allow this division to span multiple days")}</label>
  </>;
}

function MoveMatch({match,matches,plan,day,target,submit,close}:{match:DrawMatch;matches:DrawMatch[];plan:Plan;day:string;target?:Placement;submit:(p:Placement)=>string|undefined;close:()=>void}) {
  const {t,locale,date:localDate,message:localMessage}=useCourtLocale();
  const current=plan.placements.find(p=>p.match===match.id);
  const [date,setDate]=useState(target?.date??current?.date??day);
  const checked=useMemo(()=>placementOptions(plan,match,matches,{date,start:target?.start??current?.start??540}),[plan,match,matches,date,target,current]);
  const [error,setError]=useState("");
  return <form className="es-schedule-move" ref={focusMove} onSubmit={e=>{
    e.preventDefault();const data=new FormData(e.currentTarget);
    const start=timeMinutes(String(data.get("start")??""));
    if(!Number.isInteger(start)){setError("Choose a start time.");return;}
    const issue=submit({match:match.id,date,court:String(data.get("court")??""),start,pinned:data.has("pin")});
    if(issue)setError(issue);
  }}>
    <p><strong>{current?t("Move match"):t("Place match")} · {match.name}</strong><br/>{locale==="zh-Hans"?`第 ${match.round} 轮 · 报名名额 ${match.a} 与 ${match.b}`:`Round ${match.round} · Entries ${match.a} and ${match.b}`}</p>
    {checked.length>0&&<div className="es-schedule-actions rh-checked-times"><strong>{t("Checked times")}</strong>{checked.map(at=><button key={at.court+":"+at.start} type="button" className="es-secondary" onClick={()=>setError(submit(at)??"")}>{timeText(at.start)} · {plan.courts.find(c=>c.id===at.court)?.name}</button>)}</div>}
    <div className="es-schedule-actions">
      <label>{t("Day")}<select value={date} onChange={e=>{setDate(e.target.value);setError("");}} required><option value="" disabled>{t("Choose a day")}</option>{plan.days.map(d=><option key={d} value={d}>{localDate(d)}</option>)}</select></label>
      <label>{t("Court")}<select key={date} name="court" defaultValue={target?.court??current?.court} required>{plan.windows.filter(w=>w.date===date).map(w=><option key={w.court} value={w.court}>{plan.courts.find(c=>c.id===w.court)?.name}</option>)}</select></label>
      <label>{t("Start")}<TimeSelect name="start" required defaultValue={target?timeText(target.start):current?timeText(current.start):""}/></label>
      <label className="es-schedule-check"><input type="checkbox" name="pin" defaultChecked/> {t("Pin this match")}</label>
    </div>
    <div className="es-schedule-actions"><button type="submit" className="es-primary" disabled={!plan.windows.some(w=>w.date===date)}>{t("Apply move")}</button><button type="button" className="es-back" onClick={close}>{t("Cancel")}</button></div>
    {error&&<p role="alert" className="es-error">{localMessage(error)}</p>}
  </form>;
}

function focusMove(node:HTMLFormElement|null) {
  if(node){node.querySelector("select")?.focus({preventScroll:true});node.scrollIntoView({block:"center"});}
}

function ScenarioCompare({plans,divisions}:{plans:Plan[];divisions:readonly Division[]}) {
  const {t,date:localDate}=useCourtLocale();
  return <div className="es-schedule-compare"><table><caption>{t("Compare current plans")}</caption>
    <thead><tr><th scope="col">{t("Scenario")}</th><th scope="col">{t("Days / courts")}</th><th scope="col">{t("Placed / planned")}</th><th scope="col">{t("Conflicts")}</th><th scope="col">{t("Latest finish")}</th></tr></thead>
    <tbody>{plans.map(p=>{
      const {matches}=drawForPlan(p,divisions), map=new Map(matches.map(m=>[m.id,m]));
      const clean=p.placements.filter(x=>!placementIssue(p,map.get(x.match),x,matches));
      const marks=[...clean.map(x=>({date:x.date,end:x.start+map.get(x.match)!.minutes})),
        ...p.bookings.filter(b=>!bookingIssue(p,b,matches)).map(b=>({date:b.date,end:b.start+b.minutes}))];
      const latest=marks.sort((a,b)=>b.date.localeCompare(a.date)||b.end-a.end)[0];
      const conflicts=p.placements.length-clean.length+p.bookings.filter(b=>bookingIssue(p,b,matches)).length;
      return <tr key={p.id}><th scope="row">{p.name}</th><td>{p.days.length} / {p.courts.length}</td><td>{clean.length} / {matches.length}</td><td>{conflicts}</td><td>{latest?`${localDate(latest.date)} · ${timeText(latest.end)}`:"—"}</td></tr>;
    })}</tbody>
  </table></div>;
}

