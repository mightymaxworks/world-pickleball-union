"use client";
import {usePublicLocale} from "@/app/event-studio/public-locale";

import {useRouter} from "next/navigation";
import {useState,type FormEvent} from "react";
import type { HostDraft } from "@/lib/events/host-onboarding";
type Request=HostDraft&{id:string};
export default function ReviewHosts({items,endpoint="/api/control/tournament-hosts",branded=false}:{items:Request[];endpoint?:string;branded?:boolean}){
  const router=useRouter();
  const {t,date}=usePublicLocale();
  const [decided,setDecided]=useState<string[]>([]),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const rows=items.filter(item=>!decided.includes(item.id+":"+item.revision));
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
      setDecided(old=>[...old,row.id+":"+row.revision]);
      router.refresh();
      setNotice(decision==="approve"?"Host approved. The first event is private.":"Request returned with your note.");
    }catch(err){setNotice(err instanceof Error?err.message:"Could not record the decision.");}finally{setBusy(false);}
  }
  return <>{notice&&<p className={branded?"wpe-notice":undefined} role="status">{t(notice)}</p>}{!rows.length&&<p>{t("No requests waiting.")}</p>}{rows.map(row=><section className={branded?"wpe-panel wpe-stack":"wc-box"} key={row.id+":"+row.revision}>
    {branded?<h3>{row.name}</h3>:<h2>{row.name}</h2>}<p>{row.draft.title} · {branded?date(row.draft.date):row.draft.date} · {row.draft.venue}</p>
    <form className={branded?"wpe-form":undefined} onSubmit={e=>void decide(e,row)}>
      <label>{t("Decision note")}<textarea name="note" required maxLength={500}/></label>
      <div className={branded?"wpe-actions":undefined}>
        <button className={branded?"wpe-button wpe-primary":undefined} type="submit" value="approve" disabled={busy}>{t("Approve host")}</button>
        <button className={branded?"wpe-button":undefined} type="submit" value="changes" disabled={busy}>{t("Request changes")}</button>
      </div>
    </form>
  </section>)}</>;
}
