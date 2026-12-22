"use client";
import {useScoringRosterLocale} from "./scoring-roster-locale";

import { useEffect,useState,type FormEvent } from "react";

type Player={key:string;name:string;divisions:number;revision:number;state:"unclaimed"|"issued"|"linked"};
type Action={kind:"issue"|"revoke";player:Player};
const endpoint="/api/event-studio/claims";
const label={unclaimed:"Unclaimed",issued:"Code issued",linked:"Linked to Passport"} as const;

export default function PassportClaims({event}:{event:string}){
  const {t,locale,message:localMessage}=useScoringRosterLocale();
  const [players,setPlayers]=useState<Player[]>();
  const [search,setSearch]=useState("");
  const [action,setAction]=useState<Action>();
  const [issued,setIssued]=useState<{name:string;link:string;expiresAt:number}>();
  const [email,setEmail]=useState("");
  const [inPerson,setInPerson]=useState(false);
  const [reason,setReason]=useState("");
  const [busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{
    const abort=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event}),{signal:abort.signal}).then(async response=>{
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Could not load claims.");
      if(!abort.signal.aborted)setPlayers(data.players);
    }).catch(err=>{if(!abort.signal.aborted)setError(err instanceof Error?err.message:"Could not load claims.");});
    return ()=>abort.abort();
  },[event,reload]);
  function choose(kind:Action["kind"],player:Player){
    setAction({kind,player});setIssued(undefined);setEmail("");setInPerson(false);setReason("");setError("");setNotice("");
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!action||busy)return;
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,player:action.player.key,revision:action.player.revision,action:action.kind,
          ...(action.kind==="issue"?{email,checkedInPerson:inPerson}:{reason})})});
      const data=await response.json();
      if(!response.ok){setError(data.error||"Could not update the claim.");if(response.status===409)setReload(n=>n+1);return;}
      if(action.kind==="issue")setIssued({name:action.player.name,link:window.location.origin+"/passport/claim#"+data.token,expiresAt:data.expiresAt});
      setNotice(action.kind==="issue"?"Private claim link created. Nothing was sent.":"Claim revoked. The official results are unchanged.");
      setAction(undefined);setEmail("");setReason("");setReload(n=>n+1);
    }catch{setError("Could not confirm this update. Refresh the claim list before trying again.");}
    finally{setBusy(false);}
  }
  async function copyLink(){
    if(!issued)return;
    try{await navigator.clipboard.writeText(issued.link);setNotice("Private claim link copied.");}
    catch{setNotice("Select and copy the link below.");}
  }
  const visible=players?.filter(p=>p.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return <div className="es-reg-card es-fields">
    <p>{t("After publication, give each player a separate private claim. A player can link their results to the WPU Passport they already use.")}</p>
    {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
    {notice&&<p className="es-message" role="status">{localMessage(notice)}</p>}
    {issued&&<section className="es-fields" aria-label={t("Private claim link")}>
      <h2>{issued.name}</h2>
      <p>{locale==="zh-Hans"?`请仅与该球员分享。链接于 ${new Date(issued.expiresAt*1000).toLocaleDateString("zh-CN")} 到期，离开页面后不再显示。`:`Share only with this player. This link expires ${new Date(issued.expiresAt*1000).toLocaleDateString()} and won’t be shown again after you leave.`}</p>
      <label>{t("Private claim link")}<input readOnly value={issued.link} onFocus={e=>e.target.select()}/></label>
      <div className="es-reg-actions"><button className="es-primary" type="button" onClick={()=>void copyLink()}>{t("Copy private link")}</button>
        <button className="es-secondary" type="button" onClick={()=>setIssued(undefined)}>{t("Hide link")}</button></div>
    </section>}
    {action&&<form className="es-fields" onSubmit={submit}>
      <h2>{locale==="zh-Hans"?(action.kind==="issue"?"向 ":"撤销 ")+action.player.name+(action.kind==="issue"?" 发出认领链接":" 的认领"):(action.kind==="issue"?"Issue a claim for ":"Revoke the claim for ")+action.player.name}</h2>
      {action.kind==="issue"?<>
        <label>{t("Player’s verified Passport email, or email they will verify")} <small>{t("(optional)")}</small>
          <input type="email" autoComplete="off" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <p>{t("With an email, only a Passport that has verified that address can claim. Share the generated link privately yourself.")}</p>
        {!email.trim()&&<label><input type="checkbox" checked={inPerson} onChange={e=>setInPerson(e.target.checked)}/> {t("I verified this player in person and will hand them the link privately.")}</label>}
        {action.player.state==="issued"&&<p>{t("Issuing a replacement makes the earlier link unusable.")}</p>}
      </>:<><label>{t("Reason")}<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <p>{t("This disables the code and removes any Passport link. The official tournament results stay as they are.")}</p></>}
      <div className="es-reg-actions"><button className="es-primary" type="submit" disabled={busy||action.kind==="issue"&&!email.trim()&&!inPerson}>{action.kind==="issue"?t("Create private link"):t("Revoke Passport claim")}</button>
        <button className="es-secondary" type="button" disabled={busy} onClick={()=>{setAction(undefined);setError("");}}>{t("Cancel")}</button></div>
    </form>}
    {!players&&!error&&<p role="status">{t("Loading eligible players…")}</p>}
    {players?.length===0&&<p>{t("No eligible players yet. Publish verified results for organiser-entered players first.")}</p>}
    {!!players?.length&&<>
      <label>{t("Find a player")}<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      {!visible?.length&&<p>{t("No players match this search.")}</p>}
      <ul className="es-entry-list">{visible?.map(p=><li key={p.key}><div><strong>{p.name}</strong>
        <p>{t(label[p.state])} · {locale==="zh-Hans"?`${p.divisions} 个组别`:`${p.divisions} ${p.divisions===1?"division":"divisions"}`}</p></div>
        <div className="es-reg-actions">
          {p.state!=="linked"&&<button type="button" className="es-secondary" disabled={busy} aria-label={locale==="zh-Hans"?"发出认领链接："+p.name:"Issue claim for "+p.name}
            onClick={()=>choose("issue",p)}>{p.state==="issued"?t("Replace code"):t("Issue claim")}</button>}
          {p.state!=="unclaimed"&&<button type="button" className="es-back" disabled={busy} aria-label={locale==="zh-Hans"?"撤销认领："+p.name:"Revoke claim for "+p.name} onClick={()=>choose("revoke",p)}>{t("Revoke")}</button>}
        </div></li>)}</ul>
    </>}
  </div>;
}

