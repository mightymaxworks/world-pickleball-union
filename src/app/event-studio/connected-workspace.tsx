"use client";

import { createContext, useRef, type ReactNode } from "react";
import Link from "next/link";
import type { GuideDestination, GuideStep } from "@/lib/events/workspace-guide";
import { workspaceModes, workspaceNavigation, displayedWorkspaceView, type Mode, type View, type WorkspaceMilestone } from "@/lib/events/workspace.ts";

export const GuidedStudioContext=createContext(false);

export default function ConnectedWorkspace({title,division,divisions,mode,view,rehearsalNeedsSetup,progress,visibility,publication,busy,onBack,onMode,onView,onDivision,onNewton,canEditPage,onPreview,onReview,onSettings,onDelete,milestones,showNewton=true,guided=false,guidedJourney=false,scheduleNavigation=false,venueSetupOpen=false,guide,onGuide,saveStatus,eventDay,launch,children}:{
  title:string;division:string;divisions:readonly {id:string;name:string}[];mode:Mode;view:View;rehearsalNeedsSetup?:boolean;progress:string;visibility:string;publication?:{label:string;href?:string};busy:boolean;
  onBack:()=>void;onMode:(m:Mode)=>void;onView:(v:View)=>void;onDivision:(id:string)=>void;onNewton:()=>void;canEditPage:boolean;onPreview:()=>void;onReview:()=>void;onSettings:()=>void;onDelete:()=>void;milestones:readonly WorkspaceMilestone[];showNewton?:boolean;guided?:boolean;guidedJourney?:boolean;scheduleNavigation?:boolean;venueSetupOpen?:boolean;guide?:GuideStep;onGuide?:(target:GuideDestination)=>void;saveStatus?:string;eventDay?:{page:string;registration?:string;scoring?:string;scoringReady?:boolean;onPage:()=>void;onRegistration?:()=>void;onScoring?:()=>void;onCount?:(view:View)=>void;onShare?:()=>void;counts:{label:string;value:string;view:View}[]};launch?:ReactNode;children:ReactNode;
}){
  const options=useRef<HTMLDetailsElement>(null);
  const shownView=displayedWorkspaceView(view);
  const selectedDivision=divisions.find(d=>d.id===division)??divisions[0];
  const boardViews=workspaceNavigation.filter(item=>!guidedJourney||mode!=="prepare"||item.view!=="results").map(item=>({...item,
    label:scheduleNavigation&&item.view==="courts"&&mode!=="rehearse"?"Court board":guidedJourney&&item.view==="courts"&&mode!=="rehearse"?"Schedule":guidedJourney&&item.view==="entries"?(mode==="prepare"?"Entries":mode==="live"?"Check-in":"Players"):item.label,
    detail:milestones.find(m=>m.view===(item.view==="draw"?"groups":item.view))?.detail}));
  function select(action:()=>void){if(options.current)options.current.open=false;action();}
  return <GuidedStudioContext.Provider value={guided}><div className="es-connected" data-mode={mode} data-workspace-view={shownView} data-event-day={eventDay?"true":undefined} data-guided={guided?"true":undefined} data-journey={guidedJourney?"true":undefined}>
    <header className="es-connected-head">
      {guided&&<div className="es-studio-brand"><span aria-hidden="true">WPU</span><span>Event Studio</span></div>}
      <div className="es-connected-main">
        <button className="es-connected-back" type="button" onClick={onBack} disabled={busy}>All events</button>
        {eventDay?<h1 className="es-connected-title">{title}</h1>:<strong className="es-connected-title">{title}</strong>}

      </div>
      {!guidedJourney&&<div className="es-connected-modes" role="group" aria-label="Event mode">
        {workspaceModes.map(m=><button type="button" key={m.id} aria-pressed={mode===m.id} disabled={busy} onClick={()=>onMode(m.id)}>{m.id==="live"?"Event day":m.label}</button>)}
      </div>}
      <details ref={options} className="es-connected-options">
        <summary>Event options</summary>
        <div>
          <button type="button" disabled={busy} onClick={()=>select(onSettings)}>Event settings</button>
          {guidedJourney&&mode!=="rehearse"&&<button type="button" disabled={busy} onClick={()=>select(()=>onMode("rehearse"))}>Open private practice</button>}
          {showNewton&&<button type="button" disabled={busy} onClick={()=>select(onNewton)}>Ask Newton</button>}
          {canEditPage&&<>
            <button type="button" disabled={busy} onClick={()=>select(onPreview)}>Preview event page</button>
            <button type="button" disabled={busy} onClick={()=>select(onReview)}>Review &amp; publish</button>
            {publication?.href&&<Link href={publication.href} target="_blank" rel="noopener">View public event page</Link>}
            <button type="button" disabled={busy} onClick={()=>select(onDelete)}>Delete event</button>
          </>}
          <Link href="/passport">Player Passport</Link>
        </div>
      </details>
    </header>
    {selectedDivision&&<section className="es-division-switcher" aria-label="Switch division" data-selected-division={selectedDivision.id}>
      {divisions.length===1?<div className="es-division-single"><span>Division</span><strong>{selectedDivision.name}</strong></div>:
        divisions.length<=4?<div className="es-division-shortcuts" role="group" aria-label="Quick division switch">
          <p className="es-division-shortcuts-label">Division</p>
          {divisions.map(d=><button type="button" key={d.id} data-division-id={d.id} aria-pressed={selectedDivision.id===d.id} disabled={busy} onClick={()=>{if(division!==d.id)onDivision(d.id);}}>
            <span>{d.name}</span>{selectedDivision.id===d.id&&<span className="es-division-selected" aria-hidden="true">✓</span>}
          </button>)}
        </div>:<label className="es-division-select"><span>Switch division</span><select aria-label="Division" value={selectedDivision.id} disabled={busy}
          onChange={e=>onDivision(e.target.value)}>{divisions.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
    </section>}
    <div className="es-connected-nav">
      {guidedJourney&&<div className="es-event-stages" role="group" aria-label="Tournament stage">
        <button type="button" disabled={busy} aria-pressed={mode==="prepare"} onClick={()=>onMode("prepare")}>Get ready</button>
        <button type="button" disabled={busy} aria-pressed={mode==="live"} onClick={()=>onMode("live")}>Event day</button>
        {mode==="rehearse"&&<span>Private practice</span>}
      </div>}
      <nav className="es-event-progress" aria-label="Tournament progress">{boardViews.map(m=><button type="button" key={m.view} aria-current={!rehearsalNeedsSetup&&!venueSetupOpen&&shownView===m.view?"page":undefined}
        disabled={busy} onClick={()=>onView(m.view)}>
        <strong>{m.label}</strong>{!guidedJourney&&!eventDay&&<small aria-hidden={!m.detail}>{m.detail??" "}</small>}
      </button>)}</nav>
      <label className="es-connected-mobile-view"><span>View</span>
        <select aria-label="View" value={rehearsalNeedsSetup?"rehearsal-setup":venueSetupOpen?"venue-setup":shownView} disabled={busy} onChange={e=>{const next=workspaceNavigation.find(v=>v.view===e.target.value);if(next)onView(next.view);}}>
          {rehearsalNeedsSetup&&<option value="rehearsal-setup" disabled>Set up rehearsal</option>}
          {venueSetupOpen&&<option value="venue-setup" disabled>Venue setup</option>}
          {boardViews.map(v=><option key={v.view} value={v.view}>{v.label}</option>)}
        </select>
      </label>
      {shownView!=="courts"&&!rehearsalNeedsSetup&&!venueSetupOpen&&<button className="wp-court-shortcut" type="button" aria-label="Go to court board" disabled={busy} onClick={()=>onView("courts")}>Court board</button>}
      {(!guidedJourney||mode==="rehearse")&&!eventDay&&<span className="es-connected-state">{mode==="rehearse"?"Practice only":mode==="live"?"Real event":visibility}</span>}
    </div>
    <div className="es-connected-body">
      {eventDay&&<div className="es-day-status" aria-label="Event status">
        <button className="es-status-action" type="button" disabled={busy} onClick={eventDay.onPage}><span>{eventDay.page}</span><span aria-hidden="true">›</span></button>
        {eventDay.registration&&(eventDay.onRegistration?<button className="es-status-action" type="button" disabled={busy} onClick={eventDay.onRegistration}><span>{eventDay.registration}</span><span aria-hidden="true">›</span></button>:<span>{eventDay.registration}</span>)}
        {eventDay.scoring&&(eventDay.onScoring?<button className="es-status-action" data-ready={eventDay.scoringReady||undefined} type="button" disabled={busy} onClick={eventDay.onScoring}><span>{eventDay.scoring}</span><span aria-hidden="true">›</span></button>:<span data-ready={eventDay.scoringReady||undefined}>{eventDay.scoring}</span>)}
        {eventDay.onShare&&<button className="es-secondary" type="button" disabled={busy} onClick={eventDay.onShare}>Share event</button>}
      </div>}
      {publication&&!guidedJourney&&!eventDay&&<div className="es-publication-status" aria-label="Public event page status">
        <strong>{publication.label}</strong>
        {publication.href?<Link href={publication.href} target="_blank" rel="noopener">View public event page</Link>:
          <button className="es-back" type="button" onClick={onReview} disabled={busy}>Review event publication</button>}
        <small>Registration and Go Live are separate.</small>
      </div>}
      <div className={guided?"es-studio-status-row":undefined} hidden={guidedJourney&&(!saveStatus||saveStatus==="Draft saved")}>
        <div className="es-connected-context es-board-status" role="status" aria-atomic="true">{!guidedJourney&&!eventDay&&view!=="groups"?progress:null}</div>
        {saveStatus&&<p className="es-guide-save" role="status" data-attention={saveStatus==="Draft not saved"||saveStatus==="Draft needs attention"}>{saveStatus}</p>}
      </div>
      {guide&&<aside className="es-connected-guide" aria-labelledby="es-guide-heading">
        <div>{eventDay?<p className="es-guide-kicker">Next up</p>:!guidedJourney&&<p className="es-guide-kicker">Workspace guide · {workspaceModes.find(m=>m.id===mode)?.label}</p>}
          <h2 id="es-guide-heading" tabIndex={-1}>{guide.title}</h2><p>{guide.detail}</p></div>
        {guide.action&&guide.to&&<button className={guide.to.setup?"es-primary":"es-secondary"} type="button" disabled={busy} onClick={()=>onGuide?.(guide.to!)}>{guide.action}</button>}
      </aside>}
      {launch}
      {!!eventDay?.counts.length&&<section className="es-studio-milestones es-day-counts" aria-label="Division progress">
        {eventDay.counts.map(item=><button key={item.label} type="button" disabled={busy} onClick={()=>eventDay.onCount?eventDay.onCount(item.view):onView(item.view)}>
          <span>{item.label}</span><strong>{item.value}</strong>
        </button>)}
      </section>}
      {guided&&!guidedJourney&&!eventDay&&!rehearsalNeedsSetup&&view==="home"&&milestones.some(m=>m.detail&&(mode!=="rehearse"||m.view!=="results"))&&<section className="es-studio-milestones" aria-label="Event at a glance">
        {boardViews.filter(m=>m.view!=="home"&&m.detail&&(mode!=="rehearse"||m.view!=="results")).map(m=><button key={m.view} type="button" disabled={busy} onClick={()=>onView(m.view)}>
          <span>{m.label}</span><strong>{m.detail}</strong>
        </button>)}
      </section>}
      {children}
    </div>
  </div></GuidedStudioContext.Provider>;
}

