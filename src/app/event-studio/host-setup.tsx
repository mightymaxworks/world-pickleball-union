"use client";

import { useState,type FormEvent } from "react";
import Link from "next/link";
import type { HostDraft } from "@/lib/events/host-onboarding";
const timezones=["UTC",...Intl.supportedValuesOf("timeZone")];

export default function HostSetup({initial}:{initial:HostDraft|null}){
  const [saved,setSaved]=useState(initial),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const submitter=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
    const values=Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);setMessage("");
    try{
      const res=await fetch("/api/event-studio/host",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...values,revision:saved?.revision??0,action:submitter?.value==="request"?"request":"save"})});
      const data=await res.json();
      if(!res.ok)throw Error(data.error);
      setSaved(data.draft);
      setMessage(data.draft.state==="requested"?"Sent for first-host review. No entries have opened.":"Private draft saved.");
    }catch(error){setMessage(error instanceof Error?error.message:"Couldn’t save the draft.");}
    finally{setBusy(false);}
  }
  return <section className="es-gate es-fields" aria-label="Host setup">
    <h1>Host a tournament</h1>
    <p>Start with a private draft. WPU reviews first-time hosts before they can publish or open entries.</p>
    {message&&<p role="status">{message}</p>}
    {saved?.state==="requested"?<><h2>Waiting for WPU review</h2><p>{saved.draft.title} is private.</p><a className="es-secondary" href="/event-studio">Refresh status</a></>:
      <form className="es-fields" onSubmit={save}>
        {saved?.state==="changes"&&<p role="status">Please update your request. {saved.note}</p>}
        <label>Host or club name<input name="name" maxLength={100} required defaultValue={saved?.name}/></label>
        <label>Tournament name<input name="title" maxLength={100} required defaultValue={saved?.draft.title}/></label>
        <label>Venue or city<input name="venue" maxLength={100} required defaultValue={saved?.draft.venue}/></label>
        <label>Tournament date<input type="date" name="date" required defaultValue={saved?.draft.date}/></label>
        <label>Venue time zone<select name="timezone" required defaultValue={saved?.draft.timezone??""}><option value="" disabled>Choose the venue time zone</option>
          {timezones.map(t=><option key={t} value={t}>{t.replaceAll("_"," ")}</option>)}</select></label>
        <div className="es-reg-actions"><button className="es-primary" value="save" disabled={busy}>Save private draft</button>
          <button className="es-secondary" value="request" disabled={busy}>Request host approval</button></div>
      </form>}
    <Link href="/event-studio/match-day-test-cup">Try a practice tournament</Link>
  </section>;
}
