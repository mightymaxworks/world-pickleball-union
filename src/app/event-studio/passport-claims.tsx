"use client";
import { useEffect,useState,type FormEvent } from "react";

type Player={key:string;name:string;divisions:number;revision:number;state:"unclaimed"|"issued"|"linked"};
type Action={kind:"issue"|"revoke";player:Player};
const endpoint="/api/event-studio/claims";
const label={unclaimed:"Unclaimed",issued:"Code issued",linked:"Linked to Passport"} as const;

export default function PassportClaims({event}:{event:string}){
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
    <p>After publication, give each player a separate private claim. A player can link their results to the WPU Passport they already use.</p>
    {error&&<p className="es-error" role="alert">{error}</p>}
    {notice&&<p className="es-message" role="status">{notice}</p>}
    {issued&&<section className="es-fields" aria-label="Private claim link">
      <h2>{issued.name}</h2>
      <p>Share only with this player. This link expires {new Date(issued.expiresAt*1000).toLocaleDateString()} and won’t be shown again after you leave.</p>
      <label>Private claim link<input readOnly value={issued.link} onFocus={e=>e.target.select()}/></label>
      <div className="es-reg-actions"><button className="es-primary" type="button" onClick={()=>void copyLink()}>Copy private link</button>
        <button className="es-secondary" type="button" onClick={()=>setIssued(undefined)}>Hide link</button></div>
    </section>}
    {action&&<form className="es-fields" onSubmit={submit}>
      <h2>{action.kind==="issue"?"Issue a claim for ":"Revoke the claim for "}{action.player.name}</h2>
      {action.kind==="issue"?<>
        <label>Player’s verified Passport email, or email they will verify <small>(optional)</small>
          <input type="email" autoComplete="off" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <p>With an email, only a Passport that has verified that address can claim. Share the generated link privately yourself.</p>
        {!email.trim()&&<label><input type="checkbox" checked={inPerson} onChange={e=>setInPerson(e.target.checked)}/> I verified this player in person and will hand them the link privately.</label>}
        {action.player.state==="issued"&&<p>Issuing a replacement makes the earlier link unusable.</p>}
      </>:<><label>Reason<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <p>This disables the code and removes any Passport link. The official tournament results stay as they are.</p></>}
      <div className="es-reg-actions"><button className="es-primary" type="submit" disabled={busy||action.kind==="issue"&&!email.trim()&&!inPerson}>{action.kind==="issue"?"Create private link":"Revoke Passport claim"}</button>
        <button className="es-secondary" type="button" disabled={busy} onClick={()=>{setAction(undefined);setError("");}}>Cancel</button></div>
    </form>}
    {!players&&!error&&<p role="status">Loading eligible players…</p>}
    {players?.length===0&&<p>No eligible players yet. Publish verified results for organiser-entered players first.</p>}
    {!!players?.length&&<>
      <label>Find a player<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      {!visible?.length&&<p>No players match this search.</p>}
      <ul className="es-entry-list">{visible?.map(p=><li key={p.key}><div><strong>{p.name}</strong>
        <p>{label[p.state]} · {p.divisions} {p.divisions===1?"division":"divisions"}</p></div>
        <div className="es-reg-actions">
          {p.state!=="linked"&&<button type="button" className="es-secondary" disabled={busy} aria-label={"Issue claim for "+p.name}
            onClick={()=>choose("issue",p)}>{p.state==="issued"?"Replace code":"Issue claim"}</button>}
          {p.state!=="unclaimed"&&<button type="button" className="es-back" disabled={busy} aria-label={"Revoke claim for "+p.name} onClick={()=>choose("revoke",p)}>Revoke</button>}
        </div></li>)}</ul>
    </>}
  </div>;
}
