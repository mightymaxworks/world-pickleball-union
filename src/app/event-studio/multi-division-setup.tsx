"use client";
import {useCreatorLocale} from "./creator-locale";


import {useRef,useState} from "react";
import {divisionKinds,drawFormats,MAX_DIVISION_NAME,type Division,type DrawFormat} from "@/lib/events/competition";
import {managedPilotPublishIssues} from "@/lib/events/managed-pilot";
import {draftSetupIssues,type EventDraft} from "@/lib/events/model";
import type {MatchFormats} from "@/lib/tournaments/round-robin";
import {BulkDivisions,DivisionEntryRules,DivisionRuleSummary,DivisionRules,divisionFormatPatch} from "./competition";
import MatchFormatSettings from "./match-format-settings";
import VenuePicker from "./venue-picker";

const steps=["Event details","Choose divisions","Division rules","Review"] as const;
const standardFormats=["round-robin","pools"] as const;
const managedFormats=["round-robin","pools","single-elimination","double-elimination"] as const;
type Props={
  draft:EventDraft; onChange:<K extends keyof EventDraft>(key:K,value:EventDraft[K])=>void;
  organisation:string; busy:boolean; error:string; managed:boolean; onExit:()=>void; onCreate:()=>void;
};

export default function MultiDivisionSetup({draft,onChange,organisation,busy,error,managed,onExit,onCreate}:Props){
  const {t,locale,date,entry,issue:issueText}=useCreatorLocale();
  const [step,setStep]=useState(0);
  const [notice,setNotice]=useState("");
  const [defaults,setDefaults]=useState<MatchFormats>();
  const heading=useRef<HTMLHeadingElement>(null);
  const divisionPanels=useRef(new Map<string,HTMLDetailsElement>());
  const divisions=draft.divisions;
  const issues=[
    ...draftSetupIssues(draft),
    ...(managed?managedPilotPublishIssues(divisions.filter(d=>d.kind!=="rotational-doubles")):[]),
    ...divisions.filter(d=>d.kind==="team"&&((d.capacity??0)<4||(d.capacity??0)>32))
      .map(d=>d.name+" needs a capacity from 4 to 32 teams for the starting pools format."),
  ];
  const defaultFormats=managed?managedFormats:standardFormats;
  function go(next:number,divisionId?:string){
    setStep(next);setNotice("");
    requestAnimationFrame(()=>{
      const panel=divisionId?divisionPanels.current.get(divisionId):undefined;
      if(panel){
        panel.open=true;
        panel.querySelector("summary")?.focus({preventScroll:true});
        panel.scrollIntoView({block:"start"});
      }else heading.current?.focus();
    });
  }
  function update(id:string,patch:Partial<Division>){
    onChange("divisions",divisions.map(d=>d.id===id?{...d,...patch}:d));
  }
  function applyRules(formats:MatchFormats){
    setDefaults(formats);
    onChange("divisions",divisions.map(d=>d.kind==="team"||d.kind==="rotational-doubles"?d:{...d,matchFormats:d.format==="round-robin"?{pool:formats.pool,knockout:1,...(formats.rules?.pool?{rules:{pool:formats.rules.pool}}:{})}:formats}));
    setNotice("Scoring rules applied. You can still change them for an individual division.");
  }

  return <section className="es-comp-shell es-quick-start es-multi-wizard">
    <button type="button" className="es-back" disabled={busy} onClick={onExit}>{t("Back to your events")}</button>
    <h1>{t("Multi-division tournament")}</h1>
    <ol className="es-multi-steps" aria-label={t("Setup progress")}>
      {steps.map((label,i)=><li key={label} aria-current={i===step?"step":undefined}>{i+1}. {t(label)}</li>)}
    </ol>
    <h2 tabIndex={-1} ref={heading}>{t(steps[step])}</h2>
    {step===0&&<form className="es-fields" onSubmit={e=>{e.preventDefault();if(draft.title.trim()&&draft.venue.trim()&&draft.date)go(1);}}>
      <label>{t("Tournament name")}<input required maxLength={100} value={draft.title} onChange={e=>onChange("title",e.target.value)}/></label>
      <label>{t("First day")}<input required type="date" min="1900-01-01" max="9999-12-31" value={draft.date} onChange={e=>onChange("date",e.target.value)}/></label>
      <VenuePicker draft={draft} change={onChange} organisation={organisation} required/>
      <p>{t("Add more days and set up shared courts after creating the draft.")}</p>
      <button type="submit" className="es-primary">{t("Choose divisions")}</button>
    </form>}
    {step===1&&<div className="es-fields">
      <p>{t("Choose categories and age brackets. Review the combinations before adding them.")}</p>
      <BulkDivisions embedded oneTeam={managed} existing={divisions} onAdd={rows=>onChange("divisions",[
        ...divisions,...rows.map(d=>d.kind==="team"?{...d,format:"pools" as const}:d.kind==="rotational-doubles"?d:{...d,...(defaults?{matchFormats:defaults}:{})}),
      ])}/>
      {managed&&<p>{t("Approved organiser test events support one team division.")}</p>}
      <section aria-labelledby="es-multi-selected">
        <h3 id="es-multi-selected">{locale==="zh-Hans"?"已选组别（"+divisions.length+"）":"Selected divisions ("+divisions.length+")"}</h3>
        {divisions.length>0?<ul className="es-multi-list">{divisions.map(d=><li key={d.id}>
          <strong>{d.name}</strong><button type="button" className="es-secondary" aria-label={t("Remove")+" "+d.name}
            onClick={()=>onChange("divisions",divisions.filter(row=>row.id!==d.id))}>{t("Remove")}</button>
        </li>)}</ul>:<p>{t("Add at least two divisions to continue.")}</p>}
      </section>
      <div className="es-reg-actions">
        <button type="button" className="es-secondary" onClick={()=>go(0)}>{t("Back")}</button>
        <button type="button" className="es-primary" disabled={divisions.length<2} onClick={()=>go(2)}>{t("Set division rules")}</button>
      </div>
    </div>}
    {step===2&&<div className="es-fields">
      {divisions.some(d=>d.kind!=="team"&&d.kind!=="rotational-doubles")&&<details className="es-multi-panel">
        <summary>{t("Set shared scoring rules")}</summary>
        <p>{t("Apply these scoring rules to every singles and doubles division, then edit individual divisions below.")}</p>
        <MatchFormatSettings current={defaults} stages={["pool","knockout"]} label={t("Apply to singles and doubles")} onSave={applyRules}/>
      </details>}
      {notice&&<p role="status">{t(notice)}</p>}
      <div className="es-fields">{divisions.map(d=><details className="es-multi-panel" key={d.id} ref={el=>{if(el)divisionPanels.current.set(d.id,el);else divisionPanels.current.delete(d.id);}}>
        <summary>{d.name || t(divisionKinds[d.kind].label)}<small>{t(drawFormats[d.format])} · {d.capacity??"?"} {t(divisionKinds[d.kind].units)}</small></summary>
        <div className="es-fields">
          <label>{t("Division name")}<input maxLength={MAX_DIVISION_NAME} value={d.name} onChange={e=>update(d.id,{name:e.target.value})}/></label>
          <div className="es-comp-edit-row">
            {d.kind!=="team"&&d.kind!=="rotational-doubles"&&<label>{t("Draw format")}<select value={d.format} onChange={e=>update(d.id,divisionFormatPatch(d,e.target.value as DrawFormat))}>
              {defaultFormats.map(format=><option key={format} value={format}>{t(drawFormats[format])}</option>)}
            </select></label>}
            <label>{locale==="zh-Hans"?"容量（"+t(divisionKinds[d.kind].units)+"）":"Capacity ("+divisionKinds[d.kind].units+")"}<input type="number" min={d.kind==="rotational-doubles"?4:2} max={d.kind==="rotational-doubles"?48:d.kind==="team"?16:64} value={d.capacity??""}
              onChange={e=>update(d.id,{capacity:Number.isSafeInteger(e.target.valueAsNumber)?e.target.valueAsNumber:null})}/></label>
          </div>
          <p>{d.kind==="team"?t("Configure team format, rosters and entry in the Team Desk after saving."):entry(d)}</p>
          {d.kind!=="team"&&<DivisionRules division={d} change={patch=>update(d.id,patch)}/>}
          {managed&&d.kind!=="team"&&<details className="es-group-editor-section">
            <summary>{t("Entry eligibility")}</summary>
            <DivisionEntryRules division={d} date={draft.date} change={patch=>update(d.id,patch)}/>
          </details>}
        </div>
      </details>)}</div>
      <div className="es-reg-actions">
        <button type="button" className="es-secondary" onClick={()=>go(1)}>{t("Back")}</button>
        <button type="button" className="es-primary" onClick={()=>go(3)}>{t("Review tournament")}</button>
      </div>
    </div>}
    {step===3&&<div className="es-fields">
      <div className="es-multi-review-row"><p><strong>{draft.title}</strong> · {date(draft.date)} · {draft.venue}</p><button type="button" className="es-secondary" disabled={busy} onClick={()=>go(0)}>{t("Edit event details")}</button></div>
      {issues.length>0&&<div className="es-connected-help"><p><strong>{t("Resolve these items before creating the draft.")}</strong></p>
        <ul>{issues.map((issue,i)=><li key={i}>{issueText(issue)}</li>)}</ul></div>}
      <div className="es-multi-review-row"><h3>{locale==="zh-Hans"?"组别（"+divisions.length+"）":"Divisions ("+divisions.length+")"}</h3><button type="button" className="es-secondary" disabled={busy} onClick={()=>go(1)}>{t("Edit selected divisions")}</button></div>
      {divisions.map(d=><div className="es-multi-review-row" key={d.id}>
        <details className="es-multi-panel">
          <summary>{d.name||t(divisionKinds[d.kind].label)}<small>{t(drawFormats[d.format])} · {d.capacity??"?"} {t(divisionKinds[d.kind].units)}</small></summary>
          <p>{entry(d)}</p>
          {d.kind!=="team"&&<DivisionRuleSummary division={d}/>}
        </details>
        <button type="button" className="es-secondary" aria-label={t("Edit rules for")+" "+(d.name||t(divisionKinds[d.kind].label))} disabled={busy} onClick={()=>go(2,d.id)}>{t("Edit rules")}</button>
      </div>)}
      <p>{t("The draft is private with registration closed. Next, confirm days and courts, rehearse the schedule and review the page before publishing.")}</p>
      {error&&<p className="es-error" role="alert">{issueText(error)}</p>}
      <div className="es-reg-actions">
        <button type="button" className="es-secondary" disabled={busy} onClick={()=>go(2)}>{t("Back")}</button>
        <button type="button" className="es-primary" disabled={busy||issues.length>0} onClick={onCreate}>{busy?t("Creating draft…"):t("Create draft and plan courts")}</button>
      </div>
    </div>}
  </section>;
}


