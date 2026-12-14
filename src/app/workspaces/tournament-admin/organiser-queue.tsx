"use client";

import { useState,type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { OrganiserApplication } from "@/lib/events/organiser-applications";

export default function OrganiserQueue({items}:{items:OrganiserApplication[]}){
  const router=useRouter();
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[decided,setDecided]=useState<string[]>([]);
  const rows=items.filter(item=>!decided.includes(item.id+":"+item.revision));
  async function submit(e:FormEvent<HTMLFormElement>,row:OrganiserApplication){
    e.preventDefault();const form=e.currentTarget,fields=new FormData(form);
    const decision=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value;
    setBusy(true);setNotice("");
    try{
      const response=await fetch("/api/workspaces/organiser-applications",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:row.id,revision:row.revision,decision,note:fields.get("note")})});
      if(!response.ok)throw Error((await response.json()).error);
      setDecided(old=>[...old,row.id+":"+row.revision]);
      setNotice(
        decision==="approve"?"Organiser approved. See Approved organisers below. Duplicate requests on the same WPU identity are cleared from the review queue.":
        decision==="changes"?"Changes requested. The applicant can update their application.":"Application declined.");
      router.refresh();
    }catch(err){setNotice(err instanceof Error?err.message:"Could not save the decision.");}
    finally{setBusy(false);}
  }
  return <>
    {notice&&<p className="wpe-notice" role="status">{notice}</p>}
    {!rows.length&&<p>No organiser applications waiting.</p>}
    {rows.map(row=><section className="wpe-panel wpe-stack" key={row.id+":"+row.revision}>
      <h3>{row.name}</h3><p className="wpe-muted">{row.kind==="individual"?"Individual organiser":"Organisation"}{row.enquiry?" · Includes a linked competition enquiry":""}</p>
      <p className="wta-message">{row.proposal}</p>
      <form className="wpe-form" onSubmit={e=>void submit(e,row)}>
        <label>Decision note<textarea name="note" required maxLength={500}/></label>
        <div className="wpe-actions">
          <button className="wpe-button wpe-primary" value="approve" disabled={busy}>Approve organiser</button>
          <button className="wpe-button" value="changes" disabled={busy}>Request changes</button>
          <button className="wpe-button" value="decline" disabled={busy}>Decline</button>
        </div>
      </form>
    </section>)}
  </>;
}
