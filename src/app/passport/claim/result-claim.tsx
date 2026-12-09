"use client";
import { useEffect,useState,type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CompetitionResultSummary } from "../competition-record";
import type { SportingResult } from "@/lib/tournaments/sporting-record";

const key="wpu-private-result-claim";
const valid=(value:string)=>/^[A-Za-z0-9_-]{43}$/.test(value);
const login="/join?mode=login&from=passport-claim";
type Draft={player:string;passport:string;passportEmail:string;results:SportingResult[];review:string;linked:boolean};

export default function ResultClaim({signedIn}:{signedIn:boolean}){
  const router=useRouter();
  const [token,setToken]=useState("");
  const [preview,setPreview]=useState<Draft>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    const fragment=window.location.hash.slice(1);
    if(fragment)window.history.replaceState(null,"",window.location.pathname);
    let initial=valid(fragment)?fragment:"";
    try{
      if(initial)sessionStorage.setItem(key,initial);
      else initial=sessionStorage.getItem(key)??"";
    }catch{/* The player can paste their code again after signing in. */}
    if(valid(initial)){const task=window.setTimeout(()=>setToken(initial),0);return ()=>window.clearTimeout(task);}
  },[]);
  function remember(value:string){
    try{if(valid(value))sessionStorage.setItem(key,value);else sessionStorage.removeItem(key);}catch{/* Storage may be unavailable. */}
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(busy)return;
    if(!valid(token)){setError("Paste the complete code from your organiser.");return;}
    if(!signedIn){remember(token);router.push(login);return;}
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/passport/claim",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({token,action:preview?"claim":"preview",review:preview?.review,confirmed:!!preview})});
      if(response.status===401){remember(token);router.push(login);return;}
      const result=await response.json();
      if(!response.ok){
        setError(result.error||"Could not verify the claim.");
        if(preview)setPreview(undefined);
        return;
      }
      setPreview(result);
      if(result.linked)remember("");else remember(token);
    }catch{setError("Could not check the claim. Try again.");}
    finally{setBusy(false);}
  }
  return <section className="membership-panel">
    {preview?.linked?<><h2>Results linked</h2><p>{preview.results.length===1?"This result is":"These results are"} on your WPU Passport. No ranking points were added.</p>
      <Link className="membership-back" href="/passport">View my Passport</Link></>:<>
      <h2>{preview?"Review before claiming":"Use your claim code"}</h2>
      {!signedIn&&<p>Already have a Passport? Sign in with the email you used before. Only create one if you’re new to WPU.</p>}
      <form onSubmit={submit}>
        {preview?<><p>Claiming as <strong>{preview.passport}</strong> ({preview.passportEmail}).</p>
          <p>Recorded by the organiser as <strong>{preview.player}</strong>.</p>
          <ul>{preview.results.map(r=><li key={r.divisionId}><CompetitionResultSummary {...r}/></li>)}</ul>
          <p>If the player or Passport is wrong, don’t confirm. Ask the organiser to review the claim.</p>
        </>:<label>Private claim code<input required autoComplete="off" maxLength={43} spellCheck={false} value={token}
          onChange={e=>{setToken(e.target.value.trim());setError("");}}/></label>}
        {error&&<p role="alert">{error}</p>}
        <button className="membership-submit" type="submit" disabled={busy}>{busy?"Checking…":preview?"Confirm and link to my Passport":signedIn?"Review results":"Sign in to my Passport"}</button>
        {preview&&<button className="membership-secondary" type="button" disabled={busy} onClick={()=>setPreview(undefined)}>Back to claim code</button>}
      </form>
      {!signedIn&&<p><Link href="/join?mode=register&from=passport-claim" onClick={()=>remember(token)}>New to WPU? Create your Passport</Link></p>}
    </>}
  </section>;
}
