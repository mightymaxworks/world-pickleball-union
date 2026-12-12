"use client";

import {useEffect,useState} from "react";
import {lineupCandidates,lineupIssues,newFixture,seats,slotName,type Lineup,type Team} from "@/lib/team-events/fixture";
import type {privateView} from "@/lib/team-events/private-run";
import {teamFormats} from "@/lib/team-events/tournament";

type State={revision:number;run:ReturnType<typeof privateView>};
type Invite={team:string;invite:string};
type Fixture=NonNullable<State["run"]["fixtures"]>[number];
const endpoint="/api/event-studio/private-team";
export default function TeamDesk({event,signedIn}:{event:string;signedIn:boolean}){
  const [invite,setInvite]=useState<Invite>();
  const [data,setData]=useState<State>();
  const [loading,setLoading]=useState(true);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [editing,setEditing]=useState<string>();
  const [reload,setReload]=useState(0);
  const key="wpu.team.invite."+event;
  useEffect(()=>{
    const controller=new AbortController();
    const read=(value:string)=>{
      const query=new URLSearchParams(value),team=query.get("team"),code=query.get("invite");
      return team&&team.length<=32&&code&&/^[a-f0-9]{48}$/.test(code)?{team,invite:code}:undefined;
    };
    // Read the browser-only invite after hydration. Cancel before consuming the
    // fragment if this effect is replaced, including during a development remount.
    void Promise.resolve().then(async()=>{
      if(controller.signal.aborted)return;
      const fromLink=window.location.hash.slice(1);
      let incoming=read(fromLink);
      try{
        if(incoming)sessionStorage.setItem(key,fromLink);
        else incoming=read(sessionStorage.getItem(key)??"");
      }catch{/* Keep the link usable when session storage is blocked. */}
      setInvite(incoming);
      if(incoming&&fromLink&&signedIn)history.replaceState(history.state,"",location.pathname+location.search);
      if(!signedIn){setLoading(false);return;}
      const response=await fetch(endpoint+"?"+new URLSearchParams({event}),{cache:"no-store",signal:controller.signal});
      if(controller.signal.aborted)return;
      if(response.status===404&&incoming){setLoading(false);return;}
      const result=await response.json();
      if(!response.ok)throw Error(result.error);
      if(!controller.signal.aborted){setData(result);setLoading(false);}
    }).catch(e=>{if(!controller.signal.aborted){setError(e.message||"Couldn’t open your team.");setLoading(false);}});
    return ()=>controller.abort();
  },[event,signedIn,key,reload]);

  async function send(action:"join"|"submit-lineup",body:Record<string,unknown>){
    if(pending)return;
    setPending(true);setError("");setMessage("");
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,event,revision:data?.revision,...body})});
      const result=await response.json();
      if(!response.ok){setError(result.error||"Couldn’t save your team.");return;}
      setData(result);
      if(action==="join"){
        try{sessionStorage.removeItem(key);}catch{/* The invite still needs a valid server-side code. */}
        setInvite(undefined);
        setMessage("You joined "+String(body.team)+".");
      }else {setMessage("Lineup submitted.");setEditing(undefined);}
    }catch{setError("Couldn’t confirm the change. Refresh your team before trying again.");}
    finally{setPending(false);}
  }

  const viewer=data?.run.viewer;
  const active=data?.run.fixtures?.filter(f=>f.stage===data.run.phase&&viewer&&f.teams.includes(viewer.team)&&!f.verified)??[];
  const open=active.find(f=>f.id===editing);
  const roster=data?.run.teams.find(t=>t.name===viewer?.team)?.members??[];
  return <section className="es-gate es-fields" aria-labelledby="team-desk-heading">
    <h1 id="team-desk-heading">{viewer?.team??(invite?"Join "+invite.team:"My team")}</h1>
    {loading?<p role="status">Opening your team…</p>:!signedIn?<>
      <p>Sign in with your WPU Passport to join your team or submit a lineup.</p>
      <a className="es-primary" href={"/join?mode=login&from=team-desk&"+new URLSearchParams({event})}>Sign in</a>
    </>:<>
      {error&&<p className="es-error" role="alert">{error} <button className="es-back" onClick={()=>{setError("");setLoading(true);setReload(x=>x+1);}}>Refresh my team</button></p>}
      {message&&<p className="es-message" role="status">{message}</p>}
      {invite&&!viewer&&<><p>Join this private tournament using your Passport name and eligibility details.</p>
        <button className="es-primary" disabled={pending} onClick={()=>void send("join",invite)}>{pending?"Joining…":"Join "+invite.team}</button></>}
      {!invite&&!viewer&&!error&&<p>Ask your organiser for your team’s invite link.</p>}
      {viewer&&data&&<>
        <p>{teamFormats[data.run.format]} · {viewer.captain?"You’re the captain":"Team player"}</p>
        {!active.length&&<p>{data.run.phase==="registration"?"Your next tie will appear after the organiser locks the draw.":"No upcoming ties for your team in this stage."}</p>}
        {open&&viewer.captain&&!open.lineupsLocked?<LineupEditor key={open.id+":"+data.revision} tie={open} roster={roster} team={viewer.team}
          rules={data.run.rules} busy={pending} close={()=>setEditing(undefined)}
          save={lineup=>void send("submit-lineup",{fixture:open.id,lineup})}/>:active.length>0&&<ul className="es-team-list">
          {active.map(f=>{
            const side=f.teams[0]===viewer.team?"a":"b";
            return <li key={f.id}><h2>vs {f.teams[side==="a"?1:0]}</h2>
              <p>{f.lineupsLocked?"Lineups locked":f.lineups?.[side]?"Lineup submitted":"Lineup needed"}</p>
              {viewer.captain&&!f.lineupsLocked&&<button className="es-primary" onClick={()=>setEditing(f.id)}>{f.lineups?.[side]?"Edit lineup":"Choose lineup"}</button>}
            </li>;
          })}
        </ul>}
      </>}
    </>}
  </section>;
}

function LineupEditor({tie,roster,team,rules,busy,close,save}:{
  tie:Fixture;roster:NonNullable<State["run"]["teams"][number]["members"]>;team:string;
  rules:State["run"]["rules"];busy:boolean;close:()=>void;save:(lineup:Lineup)=>void;
}){
  const side:Team=tie.teams[0]===team?"a":"b";
  const [lineup,setLineup]=useState<Lineup>(()=>tie.lineups?.[side]??{});
  const [tried,setTried]=useState(false);
  const own={name:team,players:roster},opponent={name:tie.teams[side==="a"?1:0],players:[]};
  const state=newFixture(rules,side==="a"?{a:own,b:opponent}:{a:opponent,b:own});
  const complete=tie.slots.every(s=>Array.from({length:seats(s)},(_,i)=>lineup[s.id]?.[i]).every(Boolean));
  const issues=lineupIssues(state,side,lineup);
  return <form className="es-fields" noValidate onSubmit={e=>{e.preventDefault();setTried(true);if(!issues.length)save(lineup);}}>
    <h2>Choose your lineup</h2>
    <p>Only eligible players are shown. The other team won’t see your lineup until the organiser locks both.</p>
    {tie.slots.map((slot,index)=><fieldset className="es-fields" key={slot.id}>
      <legend>{index+1}. {slotName(slot)}</legend>
      {Array.from({length:seats(slot)},(_,position)=><label key={position}>{slot.category==="mixed-doubles"?(position===0?"Men’s position":"Women’s position"):seats(slot)===1?"Player":"Player "+(position+1)}
        <select value={lineup[slot.id]?.[position]??""} disabled={busy} onChange={e=>{
          const updated=Array.from({length:seats(slot)},(_,i)=>i===position?Number(e.target.value):lineup[slot.id]?.[i]??0);
          setLineup({...lineup,[slot.id]:updated});
        }}>
          <option value="">Choose player</option>
          {lineupCandidates(state,side,slot,position).filter(p=>!(lineup[slot.id]??[]).some((id,i)=>i!==position&&id===p.id)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>)}
    </fieldset>)}
    {(tried||complete)&&!!issues.length&&<p role="status">{issues[0]}</p>}
    <div className="es-reg-actions"><button type="button" className="es-secondary" onClick={close}>Back to my ties</button>
      <button type="submit" className="es-primary" disabled={busy}>{busy?"Submitting…":"Submit lineup"}</button></div>
  </form>;
}
