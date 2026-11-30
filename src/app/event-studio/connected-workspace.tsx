"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { workspaceModes, workspaceViews, type Mode, type View } from "@/lib/events/workspace.ts";

export default function ConnectedWorkspace({title,division,divisions,mode,view,progress,visibility,busy,onBack,onMode,onView,onDivision,onNewton,canEditPage,onPreview,onReview,onSettings,children}:{
  title:string;division:string;divisions:readonly {id:string;name:string}[];mode:Mode;view:View;progress:string;visibility:string;busy:boolean;
  onBack:()=>void;onMode:(m:Mode)=>void;onView:(v:View)=>void;onDivision:(id:string)=>void;onNewton:()=>void;canEditPage:boolean;onPreview:()=>void;onReview:()=>void;onSettings:()=>void;children:ReactNode;
}){
  const options=useRef<HTMLDetailsElement>(null);
  const viewLabel=(v:(typeof workspaceViews)[number])=>v.id==="home"&&mode==="live"?"Today":v.label;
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
      <nav aria-label="Event views">{workspaceViews.map(v=><button type="button" key={v.id} aria-current={view===v.id?"page":undefined}
        disabled={busy} onClick={()=>onView(v.id)}>{viewLabel(v)}</button>)}</nav>
      <label className="es-connected-mobile-view"><span>View</span>
        <select aria-label="View" value={view} disabled={busy} onChange={e=>{const next=workspaceViews.find(v=>v.id===e.target.value);if(next)onView(next.id);}}>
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
      <div className="es-connected-context" role="status" aria-atomic="true">{progress}</div>
      {children}
    </div>
  </div>;
}
