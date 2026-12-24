"use client";
import {usePublicLocale} from "@/app/event-studio/public-locale";

import { useState,type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { OrganiserApplication } from "@/lib/events/organiser-applications";

export default function OrganiserQueue({items}:{items:OrganiserApplication[]}){
  const router=useRouter();
  const {t,date}=usePublicLocale();
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[decided,setDecided]=useState<string[]>([]);
  const [selected,setSelected]=useState("");
  const [approved,setApproved]=useState(false);
  const rows=items.filter(item=>!decided.includes(item.id+":"+item.revision));
  const current=rows.find(row=>row.id===selected)??rows[0];
  async function submit(e:FormEvent<HTMLFormElement>,row:OrganiserApplication){
    e.preventDefault();const form=e.currentTarget,fields=new FormData(form);
    const decision=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value;
    setBusy(true);setNotice("");setApproved(false);
    try{
      const response=await fetch("/api/workspaces/organiser-applications",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:row.id,revision:row.revision,decision,note:fields.get("note")})});
      if(!response.ok)throw Error((await response.json()).error);
      setDecided(old=>[...old,row.id+":"+row.revision]);
      setApproved(decision==="approve");
      setNotice(
        decision==="approve"?"Organiser approved. Duplicate requests on the same WPU identity are cleared from the review queue.":
        decision==="changes"?"Changes requested. The applicant can update their application.":"Application declined.");
      router.refresh();
    }catch(err){setNotice(err instanceof Error?err.message:"Could not save the decision.");}
    finally{setBusy(false);}
  }
  return <>
    {notice&&<div className="wpe-notice"><p role="status">{t(notice)}</p>{approved&&<Link className="wpe-inline" href="/workspaces/tournament-admin?view=approved">{t("View approved organisers")}</Link>}</div>}
    {!rows.length&&<p>{t("No organiser applications waiting.")}</p>}
    {!!rows.length&&<div className="wta-queue">
      <nav className="wta-review-list" aria-label={t("Applications waiting for review")}>
        {rows.map(row=><button className="wpe-button" type="button" key={row.id} disabled={busy} aria-pressed={current?.id===row.id} onClick={()=>setSelected(row.id)}>
          <span>{row.name}</span>{row.updated&&<small>{date(row.updated.slice(0,10))}</small>}
        </button>)}
      </nav>
      {current&&[current].map(row=><section className="wpe-panel wpe-stack wta-enquiry" key={row.id+":"+row.revision}>
      <h3>{row.name}</h3><p className="wpe-muted">{t(row.kind==="individual"?"Individual organiser":"Organisation")}{row.enquiry?" · "+t("Includes a linked competition enquiry"):""}</p>
      <p className="wta-message">{row.proposal}</p>
      <form className="wpe-form" onSubmit={e=>void submit(e,row)}>
        <label>{t("Decision note")}<textarea name="note" required maxLength={500}/></label>
        <div className="wpe-actions">
          <button className="wpe-button wpe-primary" value="approve" disabled={busy}>{t("Approve organiser")}</button>
          <button className="wpe-button" value="changes" disabled={busy}>{t("Request changes")}</button>
          <button className="wpe-button" value="decline" disabled={busy}>{t("Decline")}</button>
        </div>
      </form>
    </section>)}
    </div>}
  </>;
}
