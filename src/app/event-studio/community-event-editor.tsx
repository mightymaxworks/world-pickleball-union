"use client";

import VenuePicker from "./venue-picker";
import { useEffect, useRef, useState } from "react";
import { communityTypes, type CommunityKind, type CommunitySetup } from "@/lib/events/community-event";
import { displayDate, emptyDraft, MAX_ACTIVITIES, publishIssues, publicProgramme, type Activity, type EventDraft, type EventRecord } from "@/lib/events/model";
import PublicProgramme from "./programme";
import Image from "next/image";

type Desk={accepting:boolean;attendees:{id:string;name:string;present:boolean}[]};
type Step="Details"|"Programme"|"Registration"|"Publish"|"Attendance"|"Share";
const steps:Step[]=["Details","Programme","Registration","Publish","Attendance","Share"];
const entryModes={registration:"Advance registration",rsvp:"Free RSVP","walk-in":"Walk-in"} as const;

function newActivity(kind:CommunityKind): Activity {
  return {id:crypto.randomUUID(),kind:kind==="festival"?"information":kind,title:"",time:"",location:"",description:""};
}

function initialDraft(kind:CommunityKind): EventDraft {
  const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
  return {...emptyDraft(),timezone:timeZone,community:{kind,mode:kind==="clinic"?"registration":kind==="social"?"rsvp":"walk-in",
    capacity:kind==="clinic"?12:kind==="social"?24:100,arrival:"",detail:""}};
}

export default function CommunityEventEditor({kind,event,organisation}:{kind:CommunityKind;event?:EventRecord;organisation:string}) {
  const [saved,setSaved]=useState(event);
  const [draft,setDraft]=useState(()=>event?.draft??initialDraft(kind));
  const [step,setStep]=useState<Step>("Details");
  const stageHeading=useRef<HTMLHeadingElement>(null);
  const focusStage=useRef(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [desk,setDesk]=useState<Desk>();
  const [guest,setGuest]=useState("");
  const pendingGuest=useRef<{id:string; name:string}|undefined>(undefined);
  const [qr,setQr]=useState("");
  const [paper,setPaper]=useState<"A4"|"A3">("A4");
  const [destination,setDestination]=useState<"event"|"registration"|"programme">("event");
  const [origin,setOrigin]=useState("");
  const setup=draft.community!;
  const dirty=!saved||JSON.stringify(saved.draft)!==JSON.stringify(draft);
  const published=saved?.publishedRevision!=null;
  const draftState=published?(dirty?"Page published · unsaved edits":saved?.publishedRevision!==saved?.revision?"Page published · draft changes":"Page published"):saved?(dirty?"Private draft · unsaved changes":"Private draft · saved"):"Private draft · not saved";
  const path=saved?"/events/"+saved.slug:"";
  const url=origin&&path?origin+path+(destination==="registration"?"#community-registration":destination==="programme"?"#event-programme":""):"";
  const label=communityTypes[kind];
  const destinationName=destination==="registration"?"Registration":destination==="programme"?"Programme":"Event page";

  useEffect(()=>{
    if(!published||step!=="Share"||!url)return;
    let active=true;
    import("qrcode").then(({toDataURL})=>toDataURL(url,{margin:4,width:480})).then(code=>{if(active)setQr(code);})
      .catch(()=>{if(active)setError("Couldn’t create the QR code. The link is still available.");});
    return ()=>{active=false;};
  },[published,step,url]);

  useEffect(()=>{
    if(!published||!saved||(step!=="Attendance"&&step!=="Registration"))return;
    const abort=new AbortController();
    fetch("/api/event-studio/community?event="+saved.id,{signal:abort.signal}).then(async response=>{
      const data=await response.json();
      if(!response.ok)throw new Error(data.error);
      if(!abort.signal.aborted)setDesk(data);
    }).catch(()=>{if(!abort.signal.aborted)setError("Couldn’t load the latest registration and attendance.");});
    return ()=>abort.abort();
  },[published,saved,step]);

  useEffect(()=>{if(focusStage.current){focusStage.current=false;stageHeading.current?.focus();}},[step]);

  function changeStep(value:Step) {
    if(value===step)return;
    focusStage.current=true;setStep(value);
  }
  function openStep(value:Step) {
    setError("");
    setNotice("");
    if(value==="Share")setOrigin(window.location.origin);
    changeStep(value);
  }

  function field<K extends keyof EventDraft>(key:K,value:EventDraft[K]) {
    setNotice("");
    setDraft(current=>({...current,[key]:value}));
  }
  function settings<K extends keyof CommunitySetup>(key:K,value:CommunitySetup[K]) {
    setNotice("");
    setDraft(current=>({...current,community:{...current.community!,[key]:value}}));
  }
  function activity(id:string,patch:Partial<Activity>) {
    field("activities",draft.activities.map(item=>item.id===id?{...item,...patch}:item));
  }
  async function send(url:string,body:object) {
    const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"The action could not be confirmed.");
    return data;
  }
  async function work(action:()=>Promise<void>) {
    setBusy(true);setError("");setNotice("");
    try{await action();}
    catch(error){setError(error instanceof Error?error.message:"Couldn’t confirm the action. Check the current state before retrying.");}
    finally{setBusy(false);}
  }
  async function save(next?:Step) {
    await work(async()=>{
      if(!draft.title.trim()||!draft.date||!draft.venue.trim())throw new Error("Enter an event name, date and venue.");
      const data=await send("/api/event-studio",saved?{action:"save",id:saved.id,revision:saved.revision,draft}:{action:"create",organisation,draft});
      setSaved(data.event);setDraft(data.event.draft);setNotice("Draft saved.");
      if(next)changeStep(next);
    });
  }
  async function publish() {
    await work(async()=>{
      if(!saved||dirty)throw new Error("Save your draft before publishing.");
      const data=await send("/api/event-studio",{action:"publish",id:saved.id,revision:saved.revision});
      setSaved(data.event);setDraft(data.event.draft);setNotice("Event page published. Review registration separately.");
    });
  }
  async function updateDesk(action:string,values:object={}) {
    await work(async()=>{
      const data=await send("/api/event-studio/community",{action,event:saved?.id,...values});
      if(action==="guest"){pendingGuest.current=undefined;setGuest("");}
      setDesk(data);setNotice("Attendance settings updated.");
    });
  }
  async function exportSign(){
    await work(async()=>{
      if(!saved||!url)return;
      const {communitySignPDF}=await import("./community-sign");
      const blob=await communitySignPDF({title:saved.draft.title,detail:displayDate(saved.draft.date)+" · "+saved.draft.venue,
        destination:destinationName,url,size:paper});
      const href=URL.createObjectURL(blob);
      const anchor=document.createElement("a");anchor.href=href;anchor.download=kind+"-"+paper+"-sign.pdf";anchor.click();
      window.setTimeout(()=>URL.revokeObjectURL(href),1000);
    });
  }
  function exportAttendance() {
    if(!desk)return;
    const cells=(values:string[])=>values.map(value=>'"'+(/^[=+@\-\t\r]/.test(value)?"'":"")+value.replaceAll('"','""')+'"').join(",");
    const csv=[cells(["Name","Attendance"]),...desk.attendees.map(person=>cells([person.name,person.present?"Checked in":"Expected"]))].join("\r\n");
    const href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
    const link=document.createElement("a");link.href=href;link.download=kind+"-attendance.csv";link.click();
    window.setTimeout(()=>URL.revokeObjectURL(href),1000);
  }

  return <section className="es-event-overview es-connected-surface">
    <a href="/event-studio?workspace=mine" className="es-back">Your events</a>
    <p className="es-kicker">{label}</p>
    <h1>{draft.title||"Set up a "+label.toLowerCase()}</h1>
    <p role="status">{draftState}</p>
    {notice&&<p role="status" className="es-message">{notice}</p>}
    {error&&<p className="es-error" role="alert">{error}</p>}
    <nav aria-label="Event setup" className="es-actions es-community-steps">{steps.map(value=><button className="es-secondary" type="button" aria-current={step===value?"step":undefined} key={value} disabled={busy||!saved&&value!=="Details"} onClick={()=>openStep(value)}>{value}</button>)}</nav>
    {step==="Details"&&<form className="es-fields" onSubmit={event=>{event.preventDefault();void save("Programme");}}>
      <h2 ref={stageHeading} tabIndex={-1}>Event details</h2>
      <label>Event name<input required maxLength={100} value={draft.title} onChange={event=>field("title",event.target.value)}/></label>
      <label>Event date<input type="date" required value={draft.date} onChange={event=>field("date",event.target.value)}/></label>
      <VenuePicker draft={draft} change={field} organisation={organisation} required community/>
      <label>Venue time zone<input required maxLength={100} value={draft.timezone} onChange={event=>field("timezone",event.target.value)}/></label>
      <label>About the event<textarea maxLength={700} value={draft.description} onChange={event=>field("description",event.target.value)}/></label>
      <label>{kind==="clinic"?"Coach and skill level":kind==="social"?"Equipment and rotation details":"Festival highlights"}<input maxLength={160} value={setup.detail} onChange={event=>settings("detail",event.target.value)}/></label>
      <label>Arrival instructions<textarea maxLength={300} value={setup.arrival} onChange={event=>settings("arrival",event.target.value)}/></label>
      <button className="es-primary" disabled={busy}>Save details and edit programme</button>
    </form>}
    {step==="Programme"&&<form className="es-fields" onSubmit={event=>{event.preventDefault();void save("Registration");}}>
      <h2 ref={stageHeading} tabIndex={-1}>Programme</h2>
      {draft.activities.map((item,index)=><fieldset className="es-fields es-connected-surface" key={item.id}><legend>{kind==="clinic"?"Session ":"Activity "}{index+1}</legend>
        <label>Name<input required maxLength={100} value={item.title} onChange={event=>activity(item.id,{title:event.target.value})}/></label>
        <label>Starts at<input type="time" required value={item.time} onChange={event=>activity(item.id,{time:event.target.value})}/></label>
        <label>Court or location<input required maxLength={120} value={item.location} onChange={event=>activity(item.id,{location:event.target.value})}/></label>
        <label>Description<textarea maxLength={350} value={item.description} onChange={event=>activity(item.id,{description:event.target.value})}/></label>
        <button type="button" className="es-secondary" disabled={busy} onClick={()=>field("activities",draft.activities.filter(a=>a.id!==item.id))}>Remove {kind==="clinic"?"session":"activity"} {index+1}</button>
      </fieldset>)}
      <button type="button" className="es-secondary" disabled={busy||draft.activities.length>=MAX_ACTIVITIES} onClick={()=>field("activities",[...draft.activities,newActivity(kind)])}>Add {kind==="clinic"?"session":"activity"}</button>
      <button className="es-primary" disabled={busy||!draft.activities.length}>Save programme and set up registration</button>
    </form>}
    {step==="Registration"&&<form className="es-fields" onSubmit={event=>{event.preventDefault();void save("Publish");}}>
      <h2 ref={stageHeading} tabIndex={-1}>Registration and capacity</h2>
      <label>How people attend<select value={setup.mode} onChange={event=>settings("mode",event.target.value as CommunitySetup["mode"])}>{Object.entries(entryModes).map(([value,title])=><option key={value} value={value}>{title}</option>)}</select></label>
      <label>Number of places<input type="number" required min={1} max={500} value={setup.capacity||""} onChange={event=>settings("capacity",Number(event.target.value))}/></label>
      <p>{desk?.accepting?"Registration open":setup.mode==="walk-in"?"Check guests in when they arrive.":"Registration closed"}</p>
      <div className="es-actions"><button className="es-primary" disabled={busy}>Save registration settings</button>
        {published&&desk&&setup.mode!=="walk-in"&&<button type="button" className="es-secondary" disabled={busy||dirty||saved?.revision!==saved?.publishedRevision}
          onClick={()=>void updateDesk(desk.accepting?"close":"open")}>{desk.accepting?"Close registration":"Open registration"}</button>}</div>
    </form>}
    {step==="Publish"&&<section className="es-fields"><h2 ref={stageHeading} tabIndex={-1}>Review the public page</h2>
      <p>Once published, anyone with the link can view this event. Registration opens separately.</p>
      {publishIssues(draft).map(issue=><p key={issue}>{issue}</p>)}
      <PublicProgramme event={{organiser:saved?.organisation.name??"",programme:publicProgramme(draft)}} preview/>
      {dirty?<button className="es-primary" disabled={busy} onClick={()=>void save()}>Save draft</button>:
        <button className="es-primary" disabled={busy||publishIssues(draft).length>0||saved?.publishedRevision===saved?.revision} onClick={()=>void publish()}>Publish event page</button>}
      {published&&<div className="es-actions"><a href={path} className="es-secondary">Open public page</a>
        <button type="button" className="es-secondary" disabled={busy} onClick={()=>openStep("Registration")}>Review registration</button></div>}
    </section>}
    {step==="Attendance"&&<section className="es-fields"><h2 ref={stageHeading} tabIndex={-1}>Attendance</h2>
      {!published?<p>Publish the event page to start checking in guests.</p>:!desk?<p>Loading attendance…</p>:<>
        {!desk.attendees.length&&<p>No attendees yet.</p>}
        <ul>{desk.attendees.map(person=><li key={person.id}><strong>{person.name}</strong>{" "}
          {person.present?"Checked in":<button className="es-secondary" type="button" disabled={busy} onClick={()=>void updateDesk("check-in",{attendee:person.id})}>Check in {person.name}</button>}</li>)}</ul>
        <form className="es-fields" onSubmit={event=>{event.preventDefault();
          const name=guest.trim();
          if(pendingGuest.current?.name!==name)pendingGuest.current={id:crypto.randomUUID(),name};
          void updateDesk("guest",{name,requestId:pendingGuest.current.id});}}>
          <label>Walk-in name<input required maxLength={100} value={guest} onChange={event=>setGuest(event.target.value)}/></label>
          <button className="es-primary" disabled={busy}>Check in walk-in</button>
        </form>
        <button className="es-secondary" type="button" onClick={exportAttendance}>Download attendance CSV</button>
      </>}
    </section>}
    {step==="Share"&&<section className="es-fields"><h2 ref={stageHeading} tabIndex={-1}>Share the event</h2>
      {published?<><label>Link destination<select value={destination} onChange={event=>{setQr("");setDestination(event.target.value as typeof destination);}}>
        <option value="event">Event page</option><option value="registration">Registration</option><option value="programme">Programme</option></select></label>
        <label>Public link<input readOnly value={url} onFocus={event=>event.target.select()}/></label>
        <a className="es-secondary" href={url}>Open destination</a>
        <label>Print size<select value={paper} onChange={event=>setPaper(event.target.value as typeof paper)}><option>A4</option><option>A3</option></select></label>
        {qr&&<figure className="es-connected-surface es-community-sign" aria-label="QR sign preview">
          <header><Image width={126} height={42} alt="World Pickleball Union" src="/brand/wpu-logo-approved.png" unoptimized/><h3>{saved?.draft.title}</h3></header>
          <strong>{destinationName}</strong><p>{saved&&displayDate(saved.draft.date)} · {saved?.draft.venue}</p>
          {/* The QR is generated locally from the selected public URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} width={180} height={180} alt="QR code for the selected public link"/><figcaption>{url}</figcaption>
          <div className="es-actions"><a href={qr} download={kind+"-qr.png"}>Download QR PNG</a>
            <button type="button" className="es-secondary" disabled={busy} onClick={()=>void exportSign()}>Download {paper} sign PDF</button></div></figure>}
      </>:<p>Publish the event page before sharing it.</p>}
    </section>}
  </section>;
}

