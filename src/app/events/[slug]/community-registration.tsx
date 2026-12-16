"use client";
import { useState } from "react";

type Registration={capacity:number;total:number;accepting:boolean;booked:boolean;walkIn:boolean};

export default function CommunityRegistration({slug,state,signedIn}:{slug:string;state:Registration;signedIn:boolean}) {
  const [registration,setRegistration]=useState(state);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const full=registration.total>=registration.capacity;
  return <section id="community-registration" className="es-connected-surface" aria-labelledby="community-registration-title">
    <h2 id="community-registration-title">Attend this event</h2>
    {registration.booked?<p role="status">Your place is confirmed.</p>:
      registration.walkIn?<p>Walk in and check in with the organiser when you arrive.</p>:
      !registration.accepting?<p>Registration is closed.</p>:
      full?<p>This event is full.</p>:
      !signedIn?<a className="wpe-button wpe-primary" href={"/join?mode=login&from=community-rsvp&event="+slug}>Sign in to reserve a place</a>:
      <form className="es-fields" onSubmit={async event=>{
        event.preventDefault();
        const name=new FormData(event.currentTarget).get("name");
        setBusy(true);setError("");
        try{
          const response=await fetch("/api/event-studio/community",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"reserve",slug,name})});
          const data=await response.json();
          if(!response.ok){setError(data.error);return;}
          setRegistration(data);
        }catch{setError("Couldn’t confirm your place. Refresh before trying again.");}
        finally{setBusy(false);}
      }}>
        <p>{registration.capacity-registration.total} places available</p>
        <label>Your name<input name="name" maxLength={100} required autoComplete="name"/></label>
        <button className="wpe-button wpe-primary" disabled={busy}>{busy?"Saving…":"Confirm my place"}</button>
      </form>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
