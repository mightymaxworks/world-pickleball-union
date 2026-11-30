"use client";

import type { ReactNode } from "react";
import { workspaceModes, workspaceViews, type Mode, type View } from "@/lib/events/workspace.ts";

export default function ConnectedWorkspace({title,division,divisions,mode,view,progress,visibility,busy,onBack,onMode,onView,onDivision,onNewton,children}:{
  title:string;division:string;divisions:readonly {id:string;name:string}[];mode:Mode;view:View;progress:string;visibility:string;busy:boolean;
  onBack:()=>void;onMode:(m:Mode)=>void;onView:(v:View)=>void;onDivision:(id:string)=>void;onNewton:()=>void;children:ReactNode;
}){
  const modeCopy={
    prepare:"Set up entries, groups and courts before play.",
    rehearse:"Try changes freely. Nothing here changes the real event.",
    live:"Run the real event. Publishing results is a separate action.",
  };
  return <div className="es-connected" data-mode={mode}>
    <header className="es-connected-head">
      <div className="es-connected-main">
        <button className="es-connected-back" type="button" onClick={onBack} disabled={busy}>All events</button>
        <div className="es-connected-event"><span className="es-connected-eyebrow">Event Studio</span>
          <strong className="es-connected-title">{title}</strong></div>
        {divisions.length>1?<label className="es-connected-div"><span>Division</span><select value={division} disabled={busy}
          onChange={e=>onDivision(e.target.value)}>{divisions.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>:
          divisions.length===1&&<span className="es-connected-single">{divisions[0].name}</span>}
      </div>
      <div className="es-connected-modes" role="group" aria-label="Event mode">
        {workspaceModes.map(m=><button type="button" key={m.id} aria-pressed={mode===m.id} disabled={busy} onClick={()=>onMode(m.id)}>{m.label}</button>)}
      </div>
      <button type="button" className="es-connected-newton" disabled={busy} onClick={onNewton}>Newton</button>
    </header>
    <div className="es-connected-nav">
      <nav aria-label="Event views">{workspaceViews.map(v=><button type="button" key={v.id} aria-current={view===v.id?"page":undefined}
        disabled={busy} onClick={()=>onView(v.id)}>{v.id==="home"&&mode==="live"?"Today":v.label}</button>)}</nav>
      <span className="es-connected-state">{mode==="rehearse"?"Practice only":mode==="live"?"Real event":visibility}</span>
    </div>
    <div className="es-connected-flight">
      <p>{modeCopy[mode]}</p>
      <div className="es-connected-progress" role="status" aria-atomic="true">{progress}</div>
    </div>
    <div className="es-connected-body">{children}</div>
  </div>;
}
