"use client";

import {useEffect,useState} from "react";
import {categories, clubRules, manshiRules, MAX_TEAM_LINES, MAX_TEAM_PLAYERS, parseTeamRules, rulesIssue, slotName, type MatchSlot, type Rules} from "@/lib/team-events/fixture";
import type {privateView} from "@/lib/team-events/private-run";

type State={revision:number;run:ReturnType<typeof privateView>};
type Preset="manshi"|"club"|"custom";
const endpoint="/api/event-studio/private-team";
const presets={manshi:manshiRules,club:clubRules};
const presetFor=(rules:Rules):Preset=>{
  const value=JSON.stringify(parseTeamRules(rules));
  return (Object.keys(presets) as (keyof typeof presets)[]).find(p=>JSON.stringify(parseTeamRules(presets[p]()))===value)??"custom";
};

export default function PrivateTeamSetup({event,published,ready,onRehearse,onPlayers,view}:{
  event:string;published:boolean;ready:boolean;onRehearse:(rules:Rules)=>void;onPlayers:()=>void;view:"overview"|"players";
}){
  const [state,setState]=useState<State|null>();
  const [rules,setRules]=useState(manshiRules);
  const [preset,setPreset]=useState<Preset>("manshi");
  const [editing,setEditing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event}),{cache:"no-store",signal:controller.signal}).then(async r=>{
      if(controller.signal.aborted)return;
      if(r.status===404){setState(null);return;}
      const result=await r.json();
      if(!r.ok)throw Error(result.error||"Couldn’t load team setup.");
      if(!controller.signal.aborted){setState(result);setRules(result.run.rules);setPreset(presetFor(result.run.rules));}
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message||"Couldn’t load team setup.");});
    return ()=>controller.abort();
  },[event,reload]);
  const locked=!!state&&state.run.phase!=="registration";
  const issue=editing?rulesIssue(rules):undefined;
  const toggle=(next:Preset)=>{
    setPreset(next);
    if(next!=="custom")setRules(presets[next]());
  };
  const changeLine=(index:number,values:Partial<MatchSlot>)=>{
    setPreset("custom");setRules(r=>({...r,slots:r.slots.map((s,i)=>i===index?{...s,...values}:s)}));
  };
  function updateRules(values:Partial<Rules>){
    setPreset("custom");setRules(r=>({...r,...values}));
  }
  async function send(action:string,body:Record<string,unknown>,success?:string){
    if(busy)return;
    setBusy(true);setError("");setMessage("");
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,revision:state?.revision??0,action,...body})});
      const result=await r.json();
      if(!r.ok){setError(result.error||"Couldn’t save the team setup.");return;}
      setState(result);setRules(result.run.rules);setPreset(presetFor(result.run.rules));
      setMessage(result.invite?"Invite code: "+result.invite:success??"Saved.");
      if(action==="create"||action==="configure")setEditing(false);
    }catch{setError("Couldn’t confirm the change. Reload team setup before trying again.");}
    finally{setBusy(false);}
  }
  if(state===undefined&&!error)return <p role="status">Loading team setup…</p>;
  const checked=state?.run.teams.filter(t=>t.checkedIn).length??0;
  return <section className="es-connected-surface es-fields" aria-labelledby="team-pilot-title">
    <div><h2 id="team-pilot-title">{view==="overview"?"Team event setup":"Teams and check-in"}</h2>
      <p>Private pilot · Six teams · Nothing is published here.</p></div>
    {error&&<p role="alert" className="es-error">{error} <button type="button" className="es-back" onClick={()=>{setError("");setReload(x=>x+1);}}>Reload setup</button></p>}
    {message&&<p role="status" className="es-message">{message}</p>}
    {view==="players"?state?<>
      <p>{locked?"The team draw is locked.":checked+" of six teams checked in. Choose a captain and check in each team before locking the draw."}</p>
      <ul className="es-team-list">{state.run.teams.map(t=><li key={t.name}>
        <h3>{t.name}</h3><p>{t.registered} players · {t.checkedIn?"Checked in":"Not checked in"}</p>
        {!locked&&<div className="es-reg-actions">
          <button className="es-secondary" type="button" disabled={busy} onClick={()=>void send("invite",{team:t.name})} aria-label={"Get invite code for "+t.name}>Get invite code</button>
          {!!t.members?.length&&<label>Captain<select aria-label={t.name+" captain"} value={t.members.find(m=>m.captain)?.id??""} disabled={busy}
            onChange={e=>void send("captain",{team:t.name,player:Number(e.target.value)},"Captain saved for "+t.name+".")}>
            <option value="" disabled>Choose captain</option>{t.members.map(m=><option value={m.id} key={m.id}>{m.name}</option>)}
          </select></label>}
          <button className="es-secondary" type="button" disabled={busy||t.checkedIn||!t.members?.some(m=>m.captain)} onClick={()=>void send("check-in",{team:t.name},t.name+" checked in.")} aria-label={"Check in "+t.name}>Check in</button>
        </div>}
      </li>)}</ul>
      {!locked&&checked===6&&<button className="es-primary" type="button" disabled={busy} onClick={()=>void send("lock-registration",{},"Team draw locked.")}>Lock team draw</button>}
    </>:<p>Save a team setup in Overview first.</p>:<>
      {!editing&&<>
        <p>{rules.slots.length} match lines per team tie. {rules.minRoster}–{rules.maxRoster} players per team. {locked?"The team draw is locked.":state?"Your rules are saved privately.":"Start with the Manshi five-line preset, or choose another format."}</p>
        <ol>{rules.slots.map(line=><li key={line.id}>{slotName(line)}</li>)}</ol>
        {!state&&published&&<p>Use an unpublished test event to save a private team run. You can still rehearse these rules here.</p>}
        <div className="es-reg-actions">
          {!locked&&!published&&!state&&<button className="es-primary" type="button" disabled={!ready||busy||state===undefined} onClick={()=>void send("create",{rules},"Private team setup saved.")}>Save private team setup</button>}
          {state&&<button className="es-primary" type="button" onClick={onPlayers}>Open Teams and check-in</button>}
          {!locked&&(!published||state)&&<button className="es-secondary" type="button" disabled={busy||state===undefined} onClick={()=>{setEditing(true);setError("");}}>Change team rules</button>}
          <button className="es-secondary" type="button" onClick={()=>onRehearse(rules)}>Rehearse these rules</button>
        </div>
      </>}
      {editing&&<fieldset className="es-fields" disabled={busy}>
        <legend>Choose how a team tie works</legend>
        <label>Starting format<select value={preset} onChange={e=>toggle(e.target.value as Preset)}>
          <option value="manshi">Manshi · five lines</option><option value="club">Club · singles and doubles</option><option value="custom">Custom rules</option>
        </select></label>
        <details open={preset==="custom"?true:undefined}><summary>Customise match lines and limits</summary>
          <div className="es-fields">
            <div className="es-comp-edit-row">
              {([["minRoster","Minimum roster",1,MAX_TEAM_PLAYERS],["maxRoster","Maximum roster",1,MAX_TEAM_PLAYERS],["maxAppearances","Matches per player (0 = no limit)",0,30],["rest","Rest minutes between matches",0,60],["courtCount","Number of courts",1,12]] as const).map(([key,label,min,max])=>
                <label key={key}>{label}<input type="number" min={min} max={max} value={rules[key]} onChange={e=>updateRules({[key]:Number(e.target.value)})}/></label>)}
            </div>
            {rules.slots.map((line,index)=><fieldset className="es-fields" key={index}>
              <legend>Line {index+1}</legend><div className="es-comp-edit-row">
                <label>Match type<select value={line.category} onChange={e=>changeLine(index,{category:e.target.value as MatchSlot["category"]})}>
                  {Object.entries(categories).map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label>
                <label>Minimum age (0 = all ages)<input type="number" min={0} max={99} value={line.minAge} onChange={e=>changeLine(index,{minAge:Number(e.target.value)})}/></label>
                <label>Scoring<select value={line.bestOf} onChange={e=>changeLine(index,{bestOf:e.target.value==="3"?3:1})}><option value={1}>One game</option><option value={3}>Best of three</option></select></label>
              </div>
              {rules.slots.length>3&&<button className="es-back" type="button" onClick={()=>updateRules({slots:rules.slots.filter((_,i)=>i!==index)})}>Remove line {index+1}</button>}
            </fieldset>)}
            {rules.slots.length<MAX_TEAM_LINES&&<button className="es-secondary" type="button" onClick={()=>updateRules({slots:[...rules.slots,{...rules.slots.at(-1)!,id:"new"+rules.slots.length}]})}>Add match line</button>}
          </div>
        </details>
        {issue&&<p role="status">{issue}</p>}
        {!!checked&&<p>Saving different rules will send checked-in teams back for a quick recheck.</p>}
        <div className="es-reg-actions">
          <button className="es-secondary" type="button" onClick={()=>{const current=state?.run.rules??manshiRules();setRules(current);setPreset(presetFor(current));setEditing(false);}}>Cancel</button>
          <button className="es-primary" type="button" disabled={!ready||!!issue} onClick={()=>void send(state?"configure":"create",{rules},"Private team rules saved.")}>Save private team rules</button>
        </div>
      </fieldset>}
    </>}
  </section>;
}
