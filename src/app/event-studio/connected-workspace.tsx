"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { workspaceModes, workspaceViews, type Mode, type View, type WorkspaceMilestone } from "@/lib/events/workspace.ts";

export default function ConnectedWorkspace({title,division,divisions,mode,view,progress,visibility,busy,onBack,onMode,onView,onDivision,onNewton,canEditPage,onPreview,onReview,onSettings,milestones,onCourtImpact,hasCourtImpact,children}:{
  title:string;division:string;divisions:readonly {id:string;name:string}[];mode:Mode;view:View;progress:string;visibility:string;busy:boolean;
  onBack:()=>void;onMode:(m:Mode)=>void;onView:(v:View)=>void;onDivision:(id:string)=>void;onNewton:()=>void;canEditPage:boolean;onPreview:()=>void;onReview:()=>void;onSettings:()=>void;milestones:readonly WorkspaceMilestone[];onCourtImpact:()=>void;hasCourtImpact:boolean;children:ReactNode;
}){
  const options=useRef<HTMLDetailsElement>(null);
  const viewLabel=(v:(typeof workspaceViews)[number])=>v.id==="groups"?"Pools":v.id==="home"&&mode!=="prepare"?"Play":v.label;
  const boardViews=milestones.flatMap(m=>m.view==="results"?[{...m,view:"draw" as const,label:"Draw",detail:undefined},m]:[m]);
  function select(action:()=>void){if(options.current)options.current.open=false;action();}
  return <div className="es-connected" data-mode={mode}>
    <header className="es-connected-head">
      <div className="es-connected-main">
        <button className="es-connected-back" type="button" onClick={onBack} disabled={busy}>All events</button>
        <strong className="es-connected-title">{title}</strong>

      </div>
      <div className="es-connected-modes" role="group" aria-label="Event mode">
        {workspaceModes.map(m=><button type="button" key={m.id} aria-pressed={mode===m.id} disabled={busy} onClick={()=>onMode(m.id)}>{m.label}</button>)}
      </div>
      <details ref={options} className="es-connected-options">
        <summary>Event options</summary>
        <div>
          <button type="button" disabled={busy} onClick={()=>select(onSettings)}>Event settings</button>
          <button type="button" disabled={busy} onClick={()=>select(onNewton)}>Ask Newton</button>
          {canEditPage&&<>
            <button type="button" disabled={busy} onClick={()=>select(onPreview)}>Preview event page</button>
            <button type="button" disabled={busy} onClick={()=>select(onReview)}>Review &amp; publish</button>
          </>}
          <Link href="/passport">Player Passport</Link>
        </div>
      </details>
    </header>
    <div className="es-connected-nav">
      <nav className="es-event-progress" aria-label="Tournament progress">{boardViews.map(m=><button type="button" key={m.view} aria-current={view===m.view?"page":undefined}
        disabled={busy} onClick={()=>m.view==="courts"&&view==="groups"&&hasCourtImpact?onCourtImpact():onView(m.view)}>
        <strong>{m.view==="home"&&mode==="prepare"?"Home":m.label}</strong><small aria-hidden={!m.detail}>{m.detail??" "}</small>
      </button>)}</nav>
      <details className="es-mobile-progress"><summary>Tournament progress</summary>
        <div>{boardViews.map(m=><button type="button" className="es-secondary" key={m.view} aria-current={view===m.view?"page":undefined} disabled={busy}
          onClick={e=>{const d=e.currentTarget.closest("details");if(d)d.open=false;
            if(m.view==="courts"&&view==="groups"&&hasCourtImpact)onCourtImpact();else onView(m.view);}}>
          {m.label}{m.detail&&<small>{m.detail}</small>}
        </button>)}</div>
      </details>
      <label className="es-connected-mobile-view"><span>View</span>
        <select aria-label="View" value={view} disabled={busy} onChange={e=>{const next=workspaceViews.find(v=>v.id===e.target.value);if(next?.id==="courts"&&view==="groups"&&hasCourtImpact)onCourtImpact();else if(next)onView(next.id);}}>
          {workspaceViews.map(v=><option key={v.id} value={v.id}>{viewLabel(v)}</option>)}
        </select>
      </label>
      {divisions.length>0&&<div className="es-connected-scope">
        {divisions.length>1?<label className="es-connected-div"><span>Division</span><select aria-label="Division" value={division} disabled={busy}
          onChange={e=>onDivision(e.target.value)}>{divisions.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>:
          divisions.length===1&&<span className="es-connected-single">{divisions[0].name}</span>}
      </div>}
      <span className="es-connected-state">{mode==="rehearse"?"Practice only":mode==="live"?"Real event":visibility}</span>
    </div>
    <div className="es-connected-body">
      <div className="es-connected-context es-board-status" role="status" aria-atomic="true">{view!=="groups"?progress:null}</div>
      {children}
    </div>
  </div>;
}
