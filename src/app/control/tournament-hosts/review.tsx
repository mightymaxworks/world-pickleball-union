"use client";

import {useState,type FormEvent} from "react";
import type { HostDraft } from "@/lib/events/host-onboarding";
type Request=HostDraft&{id:string};
export default function ReviewHosts({items,endpoint="/api/control/tournament-hosts"}:{items:Request[];endpoint?:string}){
  const [rows,setRows]=useState(items),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  async function decide(e:FormEvent<HTMLFormElement>,row:Request){
    e.preventDefault();
    const decision=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value;
    if(decision!=="approve"&&decision!=="changes")return;
    const note=new FormData(e.currentTarget).get("note");
    setBusy(true);setNotice("");
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:row.id,revision:row.revision,note,decision})});
      if(!r.ok)throw Error((await r.json()).error);
      setRows(old=>old.filter(r=>r.id!==row.id));
      setNotice(decision==="approve"?"Host approved. The first event is private.":"Request returned with your note.");
    }catch(err){setNotice(err instanceof Error?err.message:"Could not record the decision.");}finally{setBusy(false);}
  }
  return <>{notice&&<p role="status">{notice}</p>}{!rows.length&&<p>No requests waiting.</p>}{rows.map(row=><section className="wc-box" key={row.id}>
    <h2>{row.name}</h2><p>{row.draft.title} · {row.draft.date} · {row.draft.venue}</p>
    <form onSubmit={e=>void decide(e,row)}>
      <label>Decision note<textarea name="note" required maxLength={500}/></label>
      <button type="submit" value="approve" disabled={busy}>Approve host</button>
      <button type="submit" value="changes" disabled={busy}>Request changes</button>
    </form>
  </section>)}</>;
}
