"use client";

import { useState,type FormEvent } from "react";
import {usePublicLocale} from "@/app/event-studio/public-locale";
import { useRouter } from "next/navigation";
import type { OrganiserApplication } from "@/lib/events/organiser-applications";

type Enquiry={id:string;name:string;proposal:string};
export default function ApplicationForm({application,enquiries}:{application:OrganiserApplication|null;enquiries:Enquiry[]}){
  const {t}=usePublicLocale();
  const router=useRouter();
  const [kind,setKind]=useState(application?.kind??"individual"),[name,setName]=useState(application?.name??""),
    [proposal,setProposal]=useState(application?.proposal??""),[enquiry,setEnquiry]=useState(application?.enquiry??""),
    [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[sent,setSent]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setNotice("");
    try{
      const response=await fetch("/api/workspaces/organiser-application",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({kind,name,proposal,enquiry:enquiry||null,revision:application?.revision??0})});
      if(!response.ok)throw Error((await response.json()).error);
      setSent(true);router.refresh();
    }catch(err){setNotice(err instanceof Error?err.message:"Could not send the application.");}
    finally{setBusy(false);}
  }
  return <form className="wpe-panel wpe-form" onSubmit={e=>void submit(e)}>
    {enquiries.length>0&&<label>{t("Link an earlier competition enquiry (optional)")}
      <select value={enquiry} onChange={e=>{
        const id=e.target.value;setEnquiry(id);
        const previous=enquiries.find(item=>item.id===id);
        if(previous){if(!name.trim())setName(previous.name);if(!proposal.trim())setProposal(previous.proposal);}
      }}>
        <option value="">{t("Start without an enquiry")}</option>
        {enquiries.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <small className="wpe-public-field-note">{t("Only enquiries sent with an email verified on your WPU account can be linked. Selecting one confirms it is yours.")}</small>
    </label>}
    <label>{t("Who are you organising for?")}
      <select value={kind} onChange={e=>setKind(e.target.value)}><option value="individual">{t("Myself")}</option><option value="organisation">{t("An organisation")}</option></select>
    </label>
    <label>{t(kind==="individual"?"Your organiser name":"Organisation name")}<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label>{t("What do you plan to run?")}
      <textarea rows={4} required maxLength={2000} value={proposal} onChange={e=>setProposal(e.target.value)}/>
      <small className="wpe-public-field-note">{t("A short description is enough. Include a date or venue if you have one.")}</small>
    </label>
    <div className="wpe-actions"><button className="wpe-button wpe-primary" disabled={busy||sent}>{t(busy?"Sending…":application?"Resubmit application":"Submit application")}</button></div>
    {(notice||sent)&&<p role="status">{t(sent?"Application submitted. You can check your status here.":notice)}</p>}
  </form>;
}
