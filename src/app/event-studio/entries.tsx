
import {scopedEntryTarget} from "@/lib/events/acceptance-consistency";
import {useEntryLocale} from "./entry-locale";
import { parseTestRankingRows, readTestRankingCutoff } from "@/lib/entries/test-ranking-cutoff";
import { isManagedPilotEvent } from "@/lib/events/tournament-test-event";
import { GuidedStudioContext } from "./connected-workspace";
import PassportClaims from "./passport-claims";
import ExternalRosterEditor from "./external-roster-editor";
import RotationPreview from "./rotation-preview";
import ExternalRosterImport from "./external-roster-import";
import type { EntryProgress } from "@/lib/events/workspace.ts";
import TimeSelect from "./time-select";
import { useContext, useEffect, useRef, useState } from "react";
import { canRegisterDivision, feeUnit, formatFee, registrationStatus, toMinorUnits, type Currency, type EntryStatus, type PilotKind, type Registration, type RegistrationSetup, type RegistrationSetupChange, type SavedRegistrationSetup } from "@/lib/entries/model";
import { registrationStage } from "@/lib/entries/workspace";
import type { EventRecord } from "@/lib/events/model";
import { rankingTracks, type Division, type EntryRule } from "@/lib/events/competition";

type Choice={id:string;name:string;kind:PilotKind;entry?:EntryRule};
type Roster={more:boolean;items:{id:string;status:EntryStatus;lead:string;partner:string|null;version?:string;withdrawBlock?:string|null;partnerBlock?:string|null}[]};
export type EntryWorkspace={externalImport?:boolean;passportClaims?:boolean;externalDivisions?:string[];externalLocked?:string[];privateRosters?:{id:string;count:number}[];payments:boolean;setupReady:boolean;setups:SavedRegistrationSetup[];registered:Registration[];divisions:Choice[];roster?:Roster;
  live?:{id:string;name:string;started:boolean;published:boolean}[]|null;singlesLive?:boolean;
  share?:{title:string;date:string;venue:string;divisions:string[];results:string[]}|null};
export type EntryTarget={id?:string;nonce:number};
type Panel={kind:"overview"|"claims"}|{kind:"edit";ids:string[]}|{kind:"open"|"manage"|"import"|"roster"|"add"|"rotation";id:string};
const endpoint="/api/event-studio/entries";
const defaultSetup:RegistrationSetup={closesAt:null,amount:0,currency:"SGD",terms:"",contact:""};

function localTime(seconds:number|null) {
  if(seconds===null)return "";
  const date=new Date(seconds*1000);
  return new Date(date.getTime()-date.getTimezoneOffset()*60_000).toISOString().slice(0,16);
}
function displayDeadline(seconds:number,zone:string,locale:string) {
  return new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":"en-SG",{dateStyle:"medium",timeStyle:"short",timeZone:zone}).format(new Date(seconds*1000));
}
export function unavailableReason(division:Division,managed=false) {
  if(canRegisterDivision(division,managed))return undefined;
  if(division.kind==="rotational-doubles")return "Private individual player list. Online registration is not enabled.";
  if(division.kind==="team")return "Online team registration isn’t available.";
  if(division.entry.mode==="ranking")return "Online registration for ranking-gated divisions isn’t available.";
  return "Online registration for starting-score handicaps isn’t available.";
}

function SetupEditor({choices,setups,payments,freeOnly,busy,onSave,onCancel}:{
  choices:Choice[];setups:SavedRegistrationSetup[];payments:boolean;freeOnly:boolean;busy:boolean;
  onSave:(changes:RegistrationSetupChange[])=>void;onCancel:()=>void;
}) {
  const {t,locale}=useEntryLocale();
  const batch=choices.length>1;
  const initial=batch?undefined:setups.find(s=>s.divisionId===choices[0].id);
  const starting=initial?.settings??defaultSetup;
  const deadline=localTime(starting.closesAt);
  const [closeDate,setCloseDate]=useState(deadline.slice(0,10));
  const [closeTime,setCloseTime]=useState(deadline.slice(11));
  const [paid,setPaid]=useState(!freeOnly&&starting.amount!==0);
  const [playerFee,setPlayerFee]=useState(starting.amount&&feeUnit(choices[0].kind)==="per player"?String(starting.amount/100):"");
  const [pairFee,setPairFee]=useState(starting.amount&&feeUnit(choices[0].kind)==="per pair"?String(starting.amount/100):"");
  const [currency,setCurrency]=useState<Currency>(starting.currency);
  const [terms,setTerms]=useState(starting.terms);
  const [contact,setContact]=useState(starting.contact);
  const [error,setError]=useState("");
  const [cutoffRows,setCutoffRows]=useState(starting.testCutoff?.entries.map(({code,points})=>code+","+points).join("\n")??"");
  const ranking=!batch&&choices[0].entry?.mode==="ranking"?choices[0].entry:undefined;
  const hasPlayers=choices.some(d=>feeUnit(d.kind)==="per player");
  const hasPairs=choices.some(d=>feeUnit(d.kind)==="per pair");
  const existing=new Map(setups.map(s=>[s.divisionId,s.revision]));
  const replace=choices.filter(d=>existing.has(d.id)).length;

  function save(){
    setError("");
    if(Boolean(closeDate)!==Boolean(closeTime)){setError("Choose both a deadline date and time, or leave both blank.");return;}
    const closesAt=closeDate?Math.floor(new Date(closeDate+"T"+closeTime).getTime()/1000):null;
    const playerAmount=paid?toMinorUnits(playerFee):0, pairAmount=paid?toMinorUnits(pairFee):0;
    if(closesAt!==null&&!Number.isFinite(closesAt)||paid&&(
      hasPlayers&&!!playerFee.trim()&&(playerAmount===null||playerAmount<50)||
      hasPairs&&!!pairFee.trim()&&(pairAmount===null||pairAmount<50)
    )){
      setError("Enter a valid deadline and a fee of at least 0.50, or leave the field blank for now.");return;
    }
    const testCutoff=ranking&&cutoffRows.trim()?readTestRankingCutoff({
      track:ranking.track,date:ranking.cutoffDate,entries:parseTestRankingRows(cutoffRows),
    }):null;
    if(ranking&&cutoffRows.trim()&&!testCutoff){setError("Enter one complete WPU Passport ID and a whole number of test points per line. Remove duplicate IDs.");return;}
    if(batch&&replace&&!window.confirm(locale==="zh-Hans"?`替换所选 ${replace} 个组别的已保存设置？空白项将覆盖现有值。`:"Replace the saved settings for "+replace+" "+(replace===1?"selected division":"selected divisions")+"? Blank fields will replace existing values."))return;
    onSave(choices.map(d=>({divisionId:d.id,revision:existing.get(d.id)??0,settings:{
      closesAt,amount:feeUnit(d.kind)==="per player"?playerAmount:pairAmount,currency,terms,contact,...(testCutoff?{testCutoff}:{}),
    }})));
  }

  return <form className="es-reg-card es-fields" onSubmit={e=>{e.preventDefault();save();}}>
    {batch&&<div className="es-reg-editor-context"><strong>{locale==="zh-Hans"?`应用于 ${choices.length} 个组别`:`Applying to ${choices.length} divisions`}</strong>
      <ul className="es-reg-chips">{choices.map(d=><li key={d.id}>{d.name}</li>)}</ul>
      {replace>0&&<p>{locale==="zh-Hans"?`保存将覆盖 ${replace} 项现有设置，包括留空的字段。`:`Saving will replace ${replace} existing ${replace===1?"setup":"setups"}, including fields left blank.`}</p>}
    </div>}
    <fieldset className="es-fields es-setup-fields" disabled={busy}>
      <div className="es-comp-edit-row es-reg-field-row">
        <div className="es-comp-edit-row"><label>{t("Entry deadline date")}<input type="date" value={closeDate} onChange={e=>setCloseDate(e.target.value)}/></label>
          <label>{t("Deadline time")} <small>{t("Device time zone")}</small><TimeSelect value={closeTime} onChange={setCloseTime}/></label></div>
        <label>{t("Organiser contact email")} <small>{t("Shown to players when entries open")}</small><input type="email" maxLength={254} value={contact} onChange={e=>setContact(e.target.value)}/></label>
      </div>
      {freeOnly?<p><strong>{t("Free entry")}</strong> {t("for this tournament pilot.")}</p>:<label>{t("Entry payment")}<select value={paid?"paid":"free"} onChange={e=>setPaid(e.target.value==="paid")}>
        <option value="free">{t("Free entry")}</option><option value="paid">{t("Online card checkout")}</option>
      </select></label>}
      {paid&&<><div className="es-comp-edit-row es-reg-fees">
        {hasPlayers&&<label>{t("Fee per player")}<input inputMode="decimal" maxLength={8} value={playerFee} onChange={e=>setPlayerFee(e.target.value)}/></label>}
        {hasPairs&&<label>{t("Fee per pair")}<input inputMode="decimal" maxLength={8} value={pairFee} onChange={e=>setPairFee(e.target.value)}/></label>}
        <label>{t("Currency")}<select value={currency} onChange={e=>setCurrency(e.target.value as Currency)}>
          <option value="SGD">SGD</option><option value="USD">USD</option>
        </select></label>
      </div>{!payments&&<p className="es-comp-help">{t("You can save a fee now. Paid entries can only open once card checkout is connected.")}</p>}</>}
      {ranking&&<div className="es-fields">
        <p><strong>{t("Test ranking cutoff")}</strong> · {ranking.track&&t(rankingTracks[ranking.track])} · {ranking.minimum} {t("points ·")} {ranking.cutoffDate}</p>
        <label>{t("Test snapshot")} <small>{t("One WPU Passport ID and test points per line, separated by a comma. Both partners must meet the cutoff.")}</small>
          <textarea value={cutoffRows} rows={5} maxLength={32000} onChange={e=>setCutoffRows(e.target.value)}/>
        </label>
      </div>}
      <label>{t("Cancellation terms")} <small>{paid?t("Required before opening paid entries"):t("Optional")}</small>
        <textarea rows={3} maxLength={1200} value={terms} onChange={e=>setTerms(e.target.value)}/></label>
    </fieldset>
    {error&&<p className="es-error" role="alert">{t(error)}</p>}
    <div className="es-reg-footer">
      <p>{t("Saving settings doesn’t open registration.")}</p>
      <div className="es-reg-actions"><button className="es-secondary" type="button" disabled={busy} onClick={onCancel}>{t("Cancel")}</button>
        <button className="es-primary" type="submit" disabled={busy}>{busy?t("Saving…"):batch?(locale==="zh-Hans"?`保存 ${choices.length} 个组别的设置`:"Save settings for "+choices.length+" divisions"):t("Save registration settings")}</button></div>
    </div>
  </form>;
}

export default function Entries({event,dirty,saveEvent,goCompetition,reviewEvent,division,onProgress,onWorkspace,target,onShare,onLive,onCourts,refreshKey=0,scopeDivision}:{
  scopeDivision?:string;event:EventRecord|null;dirty:boolean;saveEvent:()=>void;goCompetition:()=>void;reviewEvent:()=>void;division?:string;onProgress?:(p:EntryProgress|undefined)=>void;
  refreshKey?:number;onWorkspace?:(data:EntryWorkspace|undefined)=>void;target?:EntryTarget;onShare?:()=>void;onLive?:(id:string)=>void;onCourts?:()=>void;
}){
  const {t,locale,message}=useEntryLocale();
  const [panel,setPanel]=useState<Panel>({kind:"overview"});
  const [selecting,setSelecting]=useState(false);
  const [selection,setSelection]=useState<string[]>([]);
  const [offset,setOffset]=useState(0);
  const [load,setLoad]=useState(0);
  const [loaded,setLoaded]=useState<{key:string;scope:string;data?:EntryWorkspace;error?:string}>();
  const [entryChange,setEntryChange]=useState<{id:string;division:string;label:string;version:string;action:"withdraw-entry"|"replace-partner"}>();
  const [feedback,setFeedback]=useState({error:false,text:""});
  const [opened,setOpened]=useState<string>();
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const feedbackRef=useRef<HTMLParagraphElement>(null);
  const focusNext=useRef(false);
  const consumedTarget=useRef<number|undefined>(undefined);
  const eventId=event?.id, revision=event?.revision, published=event?.publishedRevision;
  const roster=panel.kind==="manage"?panel.id:"";
  const scope=[eventId,revision,published].join(":");
  const key=[scope,roster,offset,load,refreshKey].join(":");
  useEffect(()=>{
    if(!eventId)return;
    const abort=new AbortController();
    const q=new URLSearchParams({event:eventId,...(roster?{division:roster,offset:String(offset)}:{})});
    fetch(endpoint+"?"+q,{signal:abort.signal}).then(async r=>{
      const data=await r.json();
      if(abort.signal.aborted)return;
      setLoaded(r.ok?{key,scope,data}:{key,scope,error:data.error||"Couldn’t load registration."});
    }).catch(()=>{if(!abort.signal.aborted)setLoaded({key,scope,error:"Couldn’t load registration."});});
    return ()=>abort.abort();
  },[eventId,key,scope,roster,offset]);
  useEffect(()=>{
    if(!focusNext.current)return;
    heading.current?.focus({preventScroll:true});
    heading.current?.scrollIntoView({block:"start"});
    focusNext.current=false;
  },[panel]);
  useEffect(()=>{if(feedback.error)feedbackRef.current?.focus();},[feedback]);
  useEffect(()=>{
    if(!eventId||!onWorkspace)return;
    const refresh=()=>setLoad(n=>n+1);
    window.addEventListener("focus",refresh);
    return ()=>window.removeEventListener("focus",refresh);
  },[eventId,onWorkspace]);

  const fresh=loaded?.key===key;
  const workspace=loaded?.scope===scope?loaded.data:undefined;
  useEffect(()=>{
    if(!onProgress)return;
    const entry=workspace?.registered.find(r=>r.divisionId===division);
    onProgress(entry?{confirmed:entry.counts?.confirmed??0,capacity:entry.capacity,open:entry.accepting&&!entry.ended}:undefined);
  },[workspace,onProgress,division]);
  const page={date:event?.draft.date??"",timezone:event?.draft.timezone??"UTC",publishedCurrent:!!event&&published===revision&&!dirty,payments:workspace?.payments===true};
  useEffect(()=>{
    if(!workspace||!onWorkspace)return;
    const now=Date.now();
    const deadline=Math.min(...workspace.registered.filter(r=>!r.ended&&r.closesAt*1000>now).map(r=>r.closesAt*1000));
    if(!Number.isFinite(deadline))return;
    const timer=window.setTimeout(()=>setLoad(n=>n+1),Math.min(deadline-now+100,2_147_483_647));
    return ()=>window.clearTimeout(timer);
  },[workspace,onWorkspace]);
  useEffect(()=>{
    if(!onWorkspace||!workspace)return;
    const {registered,setupReady,setups,divisions,payments,share,live,singlesLive,privateRosters}=workspace;
    onWorkspace({registered,setupReady,setups,divisions,payments,share,live,singlesLive,privateRosters});
  },[onWorkspace,workspace]);
  const live=new Map(workspace?.registered.map(r=>[r.divisionId,r]));
  const setups=new Map(workspace?.setups.map(s=>[s.divisionId,s]));
  const eligible=new Map(workspace?.divisions.map(d=>[d.id,d]));
  const all=event?.draft.divisions??[];
  const rows=[...all.map(d=>({id:d.id,name:live.get(d.id)?.name??d.name,unavailable:unavailableReason(d,!!event&&isManagedPilotEvent(event.id))})),
    ...[...live.values()].filter(r=>!all.some(d=>d.id===r.divisionId)).map(r=>({id:r.divisionId,name:r.name,unavailable:undefined}))].filter(d=>!scopeDivision||d.id===scopeDivision);
  const canConfigure=!!workspace?.setupReady&&!dirty&&fresh;
  const configurable=workspace?.divisions.filter(d=>(!scopeDivision||d.id===scopeDivision)&&!live.has(d.id))??[];
  const unconfigured=configurable.filter(d=>!setups.has(d.id)&&d.entry?.mode!=="ranking");
  const chosen=selection.filter(id=>configurable.some(d=>d.id===id&&d.entry?.mode!=="ranking"));
  const editing=panel.kind==="edit"?panel.ids.flatMap(id=>{
    const d=eligible.get(id);return d&&(!scopeDivision||d.id===scopeDivision)&&!live.has(id)?[d]:[];
  }):[];
  const selectedOpening=panel.kind==="open"?eligible.get(panel.id):undefined;
  const openingSetup=selectedOpening?setups.get(selectedOpening.id):undefined;
  const active=roster?live.get(roster):undefined;
  const importChoice=panel.kind==="import"||panel.kind==="add"||panel.kind==="roster"?eligible.get(panel.id)??all.find(d=>d.id===panel.id&&d.kind==="rotational-doubles"):undefined;
  const activeRoster=fresh?workspace?.roster:undefined;
  const loadError=fresh?loaded?.error:undefined;

  useEffect(()=>{
    if(!target||consumedTarget.current===target.nonce||!fresh)return;
    consumedTarget.current=target.nonce;
    const id=scopedEntryTarget(target.id,scopeDivision);
    const setup=workspace?.setups.find(s=>s.divisionId===id)?.settings;
    const page={date:event?.draft.date??"",timezone:event?.draft.timezone??"UTC",publishedCurrent:!!event&&published===revision&&!dirty,payments:workspace?.payments===true};
    const next:Panel=id&&workspace?.registered.some(r=>r.divisionId===id)?{kind:"manage",id}:
      id&&workspace?.setupReady&&!dirty&&workspace.divisions.some(d=>d.id===id)?
        registrationStage({settings:setup,page}).stage==="ready"?{kind:"open",id}:{kind:"edit",ids:[id]}:{kind:"overview"};
    focusNext.current=true;setPanel(next);setOffset(0);setSelecting(false);setSelection([]);setFeedback({error:false,text:""});
  },[target,fresh,workspace,event,published,revision,dirty,scopeDivision]);

  function show(next:Panel){
    focusNext.current=true;setPanel(next);setOffset(0);setOpened(undefined);setFeedback({error:false,text:""});
  }
  function done(message:string){
    show({kind:"overview"});setSelecting(false);setSelection([]);
    setFeedback({error:false,text:message});setLoad(n=>n+1);
  }
  async function mutate(payload:Record<string,unknown>,onSuccess:()=>void,unknownMessage="Couldn’t confirm the change. Refresh before trying again."){
    if(!eventId||lock.current)return;
    lock.current=true;setBusy(true);setFeedback({error:false,text:""});
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event:eventId,...payload})});
      const data=await r.json();
      if(!r.ok){setFeedback({error:true,text:data.error||"Couldn’t update registration."});return;}
      onSuccess();
    }catch{setFeedback({error:true,text:unknownMessage});}
    finally{lock.current=false;setBusy(false);}
  }
  function changeLive(action:"pause"|"resume"|"reset",registration:Registration){
    if(action==="reset"&&!window.confirm(t("Remove this unused registration? Its saved settings will be available to edit.")))return;
    void mutate({action,division:registration.divisionId},()=>{
      if(action==="reset"){done("Unused registration removed. You can edit its setup.");return;}
      setFeedback({error:false,text:action==="pause"?"New entries paused.":"Registration reopened."});setLoad(n=>n+1);
    });
  }
  function backToDivisions(){setSelecting(false);setSelection([]);show({kind:"overview"});}
  const guided=useContext(GuidedStudioContext);
  const title=panel.kind==="edit"?editing.length===1?editing[0].name:t("Edit selected divisions"):
    panel.kind==="claims"?t("Passport claims"):panel.kind==="import"?t("Import external roster"):panel.kind==="add"?t("Add entry"):panel.kind==="roster"?t("Edit player list"):panel.kind==="rotation"?t("Preview rotation rounds"):panel.kind==="open"?selectedOpening?.name??t("Open registration"):panel.kind==="manage"?active?.name??t("Manage entries"):(guided?t("Players"):t("Registration & payments"));
  return <section className="es-comp es-registration" aria-labelledby="es-registration-title">
    <header className="es-reg-head">
      {panel.kind!=="overview"&&<button className="es-back" type="button" disabled={busy} onClick={backToDivisions}>{t("← All divisions")}</button>}
      {panel.kind!=="overview"&&<p className="es-kicker">{panel.kind==="edit"?t("Registration settings"):(panel.kind==="import"||panel.kind==="roster"||panel.kind==="add")?t("Organiser entries"):panel.kind==="open"?t("Open registration"):t("Manage entries")}</p>}
      <h1 id="es-registration-title" ref={heading} tabIndex={-1}>{title}</h1>
      {panel.kind==="overview"&&<p>{t("Manage settings and entry status for each division.")}</p>}
    </header>
    {guided&&panel.kind==="overview"&&workspace&&fresh&&<dl className="es-studio-facts" aria-label={t("Entries at a glance")}>
      <div><dt>{t("Divisions")}</dt><dd>{rows.length}</dd></div>
      <div><dt>{t("Confirmed entries")}</dt><dd>{workspace.registered.reduce((n,d)=>n+(d.counts?.confirmed??0),0)}</dd></div>
      <div><dt>{t("Entry routes")}</dt><dd>{workspace.externalImport?t("Passport or organiser roster"):t("Passport registration")}</dd></div>
    </dl>}
    {feedback.text&&<p ref={feedbackRef} tabIndex={-1} role={feedback.error?"alert":"status"} className={feedback.error?"es-error":"es-message"}>{message(feedback.text)}</p>}
    {opened&&onShare&&<div className="es-reg-context">
      <div><strong>{t("Ready to invite players")}</strong><p>{t("Copy the updated announcement or registration link.")}</p></div>
      <button className="es-secondary" type="button" onClick={onShare}>{t("Share event")}</button>
    </div>}
    {loadError&&<div className="es-reg-card"><p role="alert">{t(loadError)}</p>
      <button className="es-secondary" type="button" onClick={()=>setLoad(n=>n+1)}>{t("Try again")}</button></div>}
    {!event?<div className="es-reg-card"><h2>{t("Save the event first")}</h2><p>{t("The event can stay private while you set up registration.")}</p>
      <button className="es-secondary" type="button" onClick={saveEvent}>{t("Save event draft")}</button></div>:
      !workspace&&!loadError?<p role="status">{t("Loading divisions…")}</p>:workspace&&panel.kind==="overview"?<>
      {(dirty||!page.publishedCurrent)&&<div className="es-reg-context">
        <div><strong>{dirty?t("Save your event changes"):t("Publish before opening online registration")}</strong>
          <p>{dirty?t("Your latest changes need to be saved before you can publish."):t("You can edit player lists without publishing. Publishing won’t open registration or start the tournament.")}</p></div>
        {dirty?<button className="es-secondary" type="button" onClick={saveEvent}>{t("Save event draft")}</button>:
          !page.publishedCurrent&&<button className="es-secondary" type="button" onClick={reviewEvent}>{t("Review event page")}</button>}
      </div>}
      {!workspace.setupReady&&<p role="status">{t("New registration setups are temporarily unavailable.")}</p>}
      {event&&workspace.passportClaims&&<div className="es-reg-actions">
        <button className="es-secondary" type="button" onClick={()=>show({kind:"claims"})}>{t("Passport claims")}</button>
      </div>}
      <div className="es-reg-board" aria-busy={!fresh&&!loadError}>
        <div className="es-reg-board-head"><div><h2>{t("Divisions")}</h2><p>{selecting?(locale==="zh-Hans"?"已选 "+chosen.length+" 个":chosen.length+" selected"):(locale==="zh-Hans"?"共 "+rows.length+" 个":rows.length+" total")}</p></div>
          <div className="es-reg-actions">{selecting?<>
            {unconfigured.length>0&&<button className="es-back" type="button" onClick={()=>setSelection(unconfigured.map(d=>d.id))}>{t("Select unconfigured")}</button>}
            <button className="es-secondary" type="button" onClick={()=>{setSelecting(false);setSelection([]);}}>{t("Cancel selection")}</button>
            <button className="es-primary" type="button" disabled={!chosen.length||!canConfigure} onClick={()=>show({kind:"edit",ids:chosen})}>{t("Edit selected")}{chosen.length?" ("+chosen.length+")":""}</button>
          </>:configurable.length>1&&<button className="es-secondary" type="button" disabled={!canConfigure} onClick={()=>setSelecting(true)}>{t("Set up multiple divisions")}</button>}</div>
        </div>
        {!rows.length?<div className="es-reg-empty"><p>{t("No divisions yet. Add them in Competition before setting up entries.")}</p>
          <button type="button" className="es-secondary" onClick={goCompetition}>{t("Go to Competition")}</button></div>:
          <ul className="es-reg-divisions" aria-label={t("Divisions")}>{rows.map(d=>{
            const registration=live.get(d.id), setup=setups.get(d.id), choice=eligible.get(d.id);
            const privateList=workspace.privateRosters?.find(r=>r.id===d.id);
            const canEdit=canConfigure&&!registration&&!privateList&&!!choice;
            const {stage,label,detail}=registrationStage({live:registration,settings:setup?.settings,unavailable:d.unavailable,page});
            const fee=registration?.fee??(typeof setup?.settings.amount==="number"?{amount:setup.settings.amount,currency:setup.settings.currency}:undefined);
            const kind=registration?.kind??choice?.kind;
            const count=registration?.counts;
            const locked=workspace.externalLocked?.includes(d.id)??false;
            const external=workspace.externalImport&&workspace.externalDivisions?.includes(d.id)&&
              (!registration||registration.external)&&(!!choice||all.some(row=>row.id===d.id&&row.kind==="rotational-doubles"));
            return <li className="es-reg-division" key={d.id}>
              {selecting&&<div className="es-reg-select">{canEdit&&choice.entry?.mode!=="ranking"&&<input type="checkbox" aria-label={t("Select")+" "+d.name}
                checked={chosen.includes(d.id)} onChange={e=>setSelection(e.target.checked?[...chosen,d.id]:chosen.filter(id=>id!==d.id))}/>}</div>}
              <div className="es-reg-row-name"><h3>{d.name||t("Unnamed division")}</h3>
                {privateList?<p>{locale==="zh-Hans"?`已私密保存 ${privateList.count} 个名额`:`${privateList.count} entries saved privately`}</p>:registration?<p>{locale==="zh-Hans"?`已确认 ${count?.confirmed??0}/${registration.capacity} 个名额`:`${count?.confirmed??0} of ${registration.capacity} confirmed`}{count?.waitlisted?(locale==="zh-Hans"?" · 候补 "+count.waitlisted+" 个":" · "+count.waitlisted+" waitlisted"):""}</p>:
                  fee&&kind?<p>{t(formatFee(fee))}{fee.amount>0?" "+t(feeUnit(kind)):""}</p>:null}</div>
              <div className="es-reg-row-status"><span className="es-reg-badge" data-stage={stage}>{privateList?t("Private player list"):registration?.external?t("Organiser entries"):t(label)}</span>{!privateList&&detail&&<p>{t(detail)}</p>}</div>
              {!selecting&&<div className="es-reg-actions es-reg-row-actions">
                {external&&!locked&&<>
                  <button className="es-primary" type="button" disabled={!fresh} aria-label={t("Edit player list for")+" "+d.name}
                    onClick={()=>show({kind:"roster",id:d.id})}>{t("Edit player list")}</button>
                  <button className="es-secondary" type="button" disabled={!fresh} aria-label={t("Import external roster for")+" "+d.name}
                    onClick={()=>show({kind:"import",id:d.id})}>{t("Import roster")}</button>
                  {all.some(row=>row.id===d.id&&row.kind==="rotational-doubles")&&<button className="es-secondary" type="button" disabled={!fresh||dirty||(privateList?.count??0)<4} onClick={()=>show({kind:"rotation",id:d.id})}>{t("Preview rounds")}</button>}
                </>}
                {registration?<button type="button" className="es-secondary" aria-label={t("Manage entries for")+" "+d.name} onClick={()=>show({kind:"manage",id:d.id})}>{t("Manage entries")}</button>:canEdit&&<>
                  {stage==="ready"&&<button type="button" className="es-primary" aria-label={t("Open registration for")+" "+d.name} onClick={()=>show({kind:"open",id:d.id})}>{t("Open registration")}</button>}
                  <button type="button" className={stage==="ready"?"es-back":"es-secondary"} aria-label={(setup?(locale==="zh-Hans"?"编辑设置：":"Edit settings for "):(locale==="zh-Hans"?"设置：":"Set up "))+d.name}
                    onClick={()=>show({kind:"edit",ids:[d.id]})}>{setup?t("Edit settings"):t("Set up")}</button>
                </>}
              </div>}
            </li>;
          })}</ul>}
      </div>
    </>:event&&panel.kind==="rotation"?<RotationPreview key={panel.id+event.revision} event={event.id} division={panel.id} revision={event.revision} onCourts={onCourts} mixedPublic={event.publishedRevision!==null&&event.draft.divisions.some(d=>d.kind!=="rotational-doubles")} onEdit={()=>show({kind:"roster",id:panel.id})}/>:event&&workspace?.passportClaims&&panel.kind==="claims"?<PassportClaims key={event.id} event={event.id}/>:event&&workspace&&panel.kind==="import"&&importChoice?<ExternalRosterImport key={importChoice.id} event={event.id}
        division={importChoice} onDone={done} onCancel={backToDivisions}/>:
      event&&workspace&&(panel.kind==="add"||panel.kind==="roster")&&importChoice?<ExternalRosterEditor key={importChoice.id+panel.kind}
        event={event.id} division={importChoice} startAdd={panel.kind==="add"} onDone={done} onClose={backToDivisions} onImport={()=>show({kind:"import",id:importChoice.id})}/>:
      workspace&&panel.kind==="edit"?editing.length===panel.ids.length&&!dirty?
      <SetupEditor key={panel.ids.join(",")} choices={editing} setups={workspace.setups} payments={workspace.payments} freeOnly={isManagedPilotEvent(eventId??"")} busy={busy||!fresh}
        onCancel={backToDivisions} onSave={changes=>void mutate({action:"save-setups",eventRevision:revision,setups:changes},
          ()=>done(changes.length===1?"Registration settings saved.":changes.length+" division setups saved."))}/>:<p>{t("This selection is no longer editable. Return to all divisions to check its status.")}</p>:
    workspace&&panel.kind==="open"?selectedOpening&&openingSetup&&registrationStage({settings:openingSetup.settings,page}).stage==="ready"?
      <div className="es-reg-card">
        <h2>{t("Confirm opening")}</h2><p>{t("Players will be able to enter this division. The published division rules and entry fee will be locked.")}</p>
        <dl className="es-reg-facts">
          <div><dt>{t("Entry fee")}</dt><dd>{t(formatFee({amount:openingSetup.settings.amount!,currency:openingSetup.settings.currency}))} {t(feeUnit(selectedOpening.kind))}</dd></div>
          <div><dt>{t("Entry deadline")}</dt><dd>{displayDeadline(openingSetup.settings.closesAt!,page.timezone,locale)} · {page.timezone}</dd></div>
        </dl>
        <div className="es-reg-actions"><button type="button" className="es-secondary" disabled={busy} onClick={backToDivisions}>{t("Cancel")}</button>
          <button type="button" className="es-primary" disabled={busy||!fresh} onClick={()=>void mutate({
            action:"open",division:selectedOpening.id,setupRevision:openingSetup.revision},()=>{done("Registration opened for "+selectedOpening.name+".");setOpened(selectedOpening.id);})}>{busy?t("Opening…"):t("Confirm and open registration")}</button></div>
      </div>:<p>{t("This division isn’t ready to open. Return to all divisions to check its status.")}</p>:
    workspace&&panel.kind==="manage"&&active?<div className="es-reg-card">
      <dl className="es-reg-facts">
        <div><dt>{t("Status")}</dt><dd>{active.external?t("Imported · check in"):t(registrationStage({live:active,page}).label)}</dd></div>
        <div><dt>{t("Entry fee")}</dt><dd>{t(formatFee(active.fee))} {t(feeUnit(active.kind))}</dd></div>
        <div><dt>{t("Confirmed")}</dt><dd>{locale==="zh-Hans"?`${active.counts?.confirmed??0}/${active.capacity}`:`${active.counts?.confirmed??0} of ${active.capacity}`}</dd></div>
        <div><dt>{t("Pending")}</dt><dd>{(active.counts?.invited??0)+(active.counts?.offered??0)+(active.counts?.ready??0)+(active.counts?.paying??0)}</dd></div>
        <div><dt>{t("Waitlisted")}</dt><dd>{active.counts?.waitlisted??0}</dd></div>
      </dl>
      <div className="es-reg-actions">
        {active.external&&workspace.externalImport&&workspace.externalDivisions?.includes(active.divisionId)&&<button className="es-secondary" type="button"
          onClick={()=>show({kind:"roster",id:active.divisionId})}>{t("Edit player list")}</button>}
        {onLive&&workspace.live?.some(d=>d.id===active.divisionId)&&<button className="es-primary" type="button" onClick={()=>onLive(active.divisionId)}>{t("Open live check-in")}</button>}
        {!active.external&&!active.ended&&published!==null&&<button className="es-secondary" type="button" disabled={busy||!fresh} onClick={()=>changeLive(active.accepting?"pause":"resume",active)}>{active.accepting?t("Pause new entries"):t("Resume entries")}</button>}
        {!active.external&&!active.accepting&&!Object.keys(active.counts??{}).length&&<button className="es-back" type="button" disabled={busy||!fresh} onClick={()=>changeLive("reset",active)}>{t("Reset unused registration")}</button>}
      </div>
      {!active.ended&&published===null&&<p>{t("Publish the event page before resuming entries.")}</p>}
      <div className="es-reg-roster-head"><h2>{t("Entries")}</h2>
        <button type="button" className="es-back" disabled={busy||!fresh} onClick={()=>{setEntryChange(undefined);setFeedback({error:false,text:""});setLoad(n=>n+1);}}>{t("Refresh entries")}</button></div>
      {!active.external&&<p>{t("Passport entries keep their history. To correct the division, withdraw the entry and ask the player to enter the correct division. Use the Live desk for matches in a locked draw.")}</p>}
      {!activeRoster?<p role="status">{t("Loading entries…")}</p>:!activeRoster.items.length?<p>{t("No entries yet.")}</p>:<ul className="es-entry-list">
        {activeRoster.items.map(x=>{
          const label=x.lead+(x.partner?" / "+x.partner:"");
          const start=(action:"withdraw-entry"|"replace-partner")=>{if(x.version){setEntryChange({id:x.id,division:active.divisionId,label,version:x.version,action});setFeedback({error:false,text:""});}};
          return <li key={x.id}><div><strong>{label}</strong><p>{t(registrationStatus[x.status])}</p>
            {x.withdrawBlock&&<small>{t(x.withdrawBlock)}</small>}
            {!x.withdrawBlock&&x.partnerBlock&&<small>{t(x.partnerBlock)}</small>}</div>
            {!active.external&&x.version&&<div className="es-reg-actions">
              {!x.withdrawBlock&&<button type="button" className="es-secondary" disabled={busy} aria-label={t("Withdraw")+" "+label} onClick={()=>start("withdraw-entry")}>{t("Withdraw entry")}</button>}
              {x.partnerBlock===null&&<button type="button" className="es-secondary" disabled={busy} aria-label={t("Replace partner for")+" "+label} onClick={()=>start("replace-partner")}>{t("Replace partner")}</button>}
            </div>}</li>;
        })}
      </ul>}
      {!active.external&&activeRoster?.items.length&&activeRoster.items.every(x=>!x.version)?<p>{t("Organiser changes are not available here yet.")}</p>:null}
      {entryChange&&entryChange.division===active.divisionId&&<div className="es-confirm" role="group" aria-label={t("Confirm entry change")}>
        <strong>{entryChange.action==="withdraw-entry"?(locale==="zh-Hans"?"撤回 "+entryChange.label+" 的报名？":"Withdraw "+entryChange.label+"?"):(locale==="zh-Hans"?"为 "+entryChange.label+" 更换搭档？":"Replace the partner for "+entryChange.label+"?")}</strong>
        <p>{entryChange.action==="withdraw-entry"?t("The entry stays in the player’s history but will no longer count in this division. If entries are open, a freed place may go to the waitlist."):t("The current partner leaves the entry. The lead can copy a new invitation from My entries. The pair is not confirmed until the new partner accepts.")}</p>
        <div className="es-reg-actions"><button type="button" className="es-secondary" disabled={busy} onClick={()=>setEntryChange(undefined)}>{t("Cancel")}</button>
          <button type="button" className="es-primary" disabled={busy||!fresh} onClick={()=>void mutate({action:entryChange.action,division:entryChange.division,entry:entryChange.id,version:entryChange.version},()=>{
            setFeedback({error:false,text:entryChange.action==="withdraw-entry"?"Entry withdrawn. The player’s history was kept.":"Partner removed. The lead can now share a new invitation from My entries."});
            setEntryChange(undefined);setLoad(n=>n+1);
          },"Couldn’t confirm the entry change. Refresh entries before retrying. Its current status will show whether it went through.")}>
            {entryChange.action==="withdraw-entry"?t("Confirm withdrawal"):t("Create replacement invitation")}</button></div>
      </div>}
      {(offset>0||activeRoster?.more)&&<div className="es-reg-actions">
        <button type="button" className="es-secondary" disabled={busy||!fresh||offset===0} onClick={()=>setOffset(n=>n-50)}>{t("Previous")}</button>
        <button type="button" className="es-secondary" disabled={busy||!fresh||!activeRoster?.more} onClick={()=>setOffset(n=>n+50)}>{t("Next")}</button>
      </div>}
    </div>:null}
  </section>;
}



