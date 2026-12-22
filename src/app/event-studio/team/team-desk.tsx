"use client";
import {useRoleLocale} from "../role-locale";


import {useEffect,useRef,useState} from "react";
import {lineupDeadlineText} from "@/lib/team-events/lineup-deadline-display";
import {lineupCandidates,lineupIssues,newFixture,seats,slotName,type Lineup,type Team} from "@/lib/team-events/fixture";
import type {privateView} from "@/lib/team-events/private-run";
import MatchDayTimes from "../match-day-times";
import PlayerLabel from "../player-label";
import type { MatchDayRow } from "@/lib/tournaments/match-day";
import {teamFormats} from "@/lib/team-events/tournament";

type State={revision:number;run:ReturnType<typeof privateView>&{matchDay?:{rows:MatchDayRow[];timezone:string}}};
type Invite={team:string;invite:string};
type Fixture=NonNullable<State["run"]["fixtures"]>[number];
const endpoint="/api/event-studio/private-team";
export default function TeamDesk({event,signedIn}:{event:string;signedIn:boolean}){
  const {t,locale,message:localMessage}=useRoleLocale();
  const [invite,setInvite]=useState<Invite>();
  const [data,setData]=useState<State>();
  const [loading,setLoading]=useState(true);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [editing,setEditing]=useState<string>();
  const [reload,setReload]=useState(0);
  const [now,setNow]=useState(()=>Date.now());
  const tiesHeading=useRef<HTMLHeadingElement>(null);
  const venueZone=data?.run.matchDay?.timezone;
  const backToTies=()=>{setEditing(undefined);requestAnimationFrame(()=>tiesHeading.current?.focus());};
  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[]);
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

  async function send(action:"join"|"submit-lineup"|"request-substitution",body:Record<string,unknown>){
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
      }else if(action==="submit-lineup"){setMessage("Lineup submitted.");backToTies();}
      else setMessage("Substitution requested. The current lineup stays until the organiser approves.");
    }catch{setError("Couldn’t confirm the change. Refresh your team before trying again.");}
    finally{setPending(false);}
  }

  const viewer=data?.run.viewer;
  const closed=(tie:Fixture)=>!!tie.deadline&&now>=Date.parse(tie.deadline);
  const needsLineup=(tie:Fixture)=>!!viewer?.captain&&!tie.lineupsLocked&&!closed(tie)&&
    !tie.lineups?.[tie.teams[0]===viewer.team?"a":"b"];
  const active=data?.run.fixtures?.filter(f=>f.stage===data.run.phase&&viewer&&f.teams.includes(viewer.team)&&!f.verified)??[];
  // Put a captain's tasks first; preserve input order for completed and player-only ties.
  active.sort((a,b)=>Number(needsLineup(b))-Number(needsLineup(a))||
    (needsLineup(a)&&needsLineup(b)?(a.deadline?Date.parse(a.deadline):Number.MAX_SAFE_INTEGER)-
      (b.deadline?Date.parse(b.deadline):Number.MAX_SAFE_INTEGER):0));
  const open=active.find(f=>f.id===editing);
  const lineupTasks=active.filter(needsLineup).length;
  const roster=data?.run.teams.find(t=>t.name===viewer?.team)?.members??[];
  return <section className="es-gate es-fields" aria-labelledby="team-desk-heading">
    <h1 id="team-desk-heading" ref={tiesHeading} tabIndex={-1}>{viewer?.team??(invite?t("Join")+" "+invite.team:t("My team"))}</h1>
    {loading?<p role="status">{t("Opening your team…")}</p>:!signedIn?<>
      <p>{t("Sign in with your WPU Passport to join your team or submit a lineup.")}</p>
      <a className="es-primary" href={"/join?mode=login&from=team-desk&"+new URLSearchParams({event})}>{t("Sign in")}</a>
    </>:<>
      {error&&<p className="es-error" role="alert">{localMessage(error)} <button className="es-back" onClick={()=>{setError("");setLoading(true);setReload(x=>x+1);}}>{t("Refresh my team")}</button></p>}
      {message&&<p className="es-message" role="status">{localMessage(message)}</p>}
      {invite&&!viewer&&<><p>{t("Join this private tournament using your Passport name and eligibility details.")}</p>
        <button className="es-primary" disabled={pending} onClick={()=>void send("join",invite)}>{pending?t("Joining…"):t("Join")+" "+invite.team}</button></>}
      {!invite&&!viewer&&!error&&<p>{t("Ask your organiser for your team’s invite link.")}</p>}
      {viewer&&data&&<>
        <p>{t(teamFormats[data.run.format])} · {viewer.captain?t("You’re the captain"):t("Team player")}</p>
        <button type="button" className="es-secondary" disabled={pending} onClick={()=>{setError("");setReload(x=>x+1);}}>{t("Refresh team desk")}</button>
        {viewer.captain&&lineupTasks>0&&!open&&<p className="es-role-task-count"><strong>{lineupTasks} {lineupTasks===1?t("lineup to submit"):t("lineups to submit")}</strong> {t("· Choose the earliest deadline first.")}</p>}
        {!active.length&&<p>{data.run.phase==="registration"?t("Your next tie will appear after the organiser locks the draw."):t("No upcoming ties for your team in this stage.")}</p>}
        {open&&viewer.captain&&!open.lineupsLocked&&!closed(open)?<LineupEditor key={open.id+":"+data.revision} tie={open} roster={roster} team={viewer.team}
          rules={data.run.rules} venueZone={venueZone} busy={pending} close={backToTies}
          save={lineup=>void send("submit-lineup",{fixture:open.id,lineup})}/>:active.length>0&&<ul className="es-team-list">
          {active.map(f=>{
            const side=f.teams[0]===viewer.team?"a":"b";
            const opponent=f.teams[side==="a"?1:0];
            const canChoose=viewer.captain&&!f.lineupsLocked&&!closed(f);
            return <li key={f.id} data-lineup-task={needsLineup(f)||undefined}><h2>{canChoose?
              <button type="button" className="es-role-match-title" disabled={pending} onClick={()=>setEditing(f.id)}>{t("vs")} <PlayerLabel name={opponent}/></button>:
              <>{t("vs")} <PlayerLabel name={opponent}/></>}</h2>
              <p>{f.lineupsLocked?t("Lineups locked"):f.lineups?.[side]?t("Lineup submitted"):t("Lineup needed")}</p>
              {!f.lineupsLocked&&f.lineups?.[side]&&<p>{t("Waiting for the organiser to lock both lineups. Your picks stay hidden from the other team until then.")}</p>}
              {f.deadline&&<p>{!f.lineupsLocked&&closed(f)?t("Submissions closed"):t("Lineup deadline")} · <time dateTime={f.deadline}>{lineupDeadlineText(f.deadline,venueZone,undefined,locale)}</time></p>}
              {canChoose&&<button className="es-primary" disabled={pending} onClick={()=>setEditing(f.id)}>{f.lineups?.[side]?t("Edit lineup"):t("Choose lineup")}</button>}
              {f.lineupsLocked&&<ReserveRequests tie={f} roster={roster} team={viewer.team} captain={viewer.captain}
                rules={data.run.rules} busy={pending} send={body=>void send("request-substitution",{fixture:f.id,...body})}/>}
            </li>;
          })}
        </ul>}
        {!(open&&viewer.captain&&!open.lineupsLocked&&!closed(open))&&!!data.run.matchDay?.rows.length&&
          <section className="es-team-schedule" aria-label={t("Team match schedule")}><h2>{t("Confirmed team matches")}</h2>
            <p>{t("Venue time ·")} {data.run.matchDay.timezone.replaceAll("_"," ")}</p>
            <MatchDayTimes rows={data.run.matchDay.rows} personal locale={locale}/>
          </section>}
      </>}
    </>}
  </section>;
}

function LineupEditor({tie,roster,team,rules,venueZone,busy,close,save}:{
  tie:Fixture;roster:NonNullable<State["run"]["teams"][number]["members"]>;team:string;
  rules:State["run"]["rules"];venueZone?:string;busy:boolean;close:()=>void;save:(lineup:Lineup)=>void;
}){
  const {t,locale,message:localMessage}=useRoleLocale();
  const side:Team=tie.teams[0]===team?"a":"b";
  const [lineup,setLineup]=useState<Lineup>(()=>tie.lineups?.[side]??{});
  const [tried,setTried]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[]);
  const own={name:team,players:roster.filter(p=>!p.reserve)},opponent={name:tie.teams[side==="a"?1:0],players:[]};
  const state=newFixture({...rules,minRoster:1},side==="a"?{a:own,b:opponent}:{a:opponent,b:own});
  const positions=tie.slots.reduce((sum,slot)=>sum+seats(slot),0);
  const chosen=tie.slots.reduce((sum,slot)=>sum+Array.from({length:seats(slot)},(_,i)=>lineup[slot.id]?.[i]).filter(Boolean).length,0);
  const complete=chosen===positions;
  const issues=lineupIssues(state,side,lineup);
  return <form className="es-fields" noValidate onSubmit={e=>{e.preventDefault();setTried(true);if(!issues.length)save(lineup);}}>
    <h2 tabIndex={-1} ref={heading}>{t("Choose your lineup")}</h2>
    <div className="es-lineup-progress"><p aria-live="polite">{locale==="zh-Hans"?`已选择 ${chosen}/${positions} 个位置`:`${chosen} of ${positions} positions selected`}</p><progress aria-label={t("Lineup positions selected")} value={chosen} max={Math.max(1,positions)}/></div>
    {tie.deadline&&<p>{t("Lineup deadline ·")} <time dateTime={tie.deadline}>{lineupDeadlineText(tie.deadline,venueZone,undefined,locale)}</time></p>}
    <p>{t("Only eligible starters are shown. The other team won’t see your lineup until the organiser locks both.")}</p>
    {tie.slots.map((slot,index)=><fieldset className="es-fields" key={slot.id}>
      <legend>{index+1}. {t(slotName(slot))}</legend>
      {Array.from({length:seats(slot)},(_,position)=><label key={position}>{slot.category==="mixed-doubles"?(position===0?t("Men’s position"):t("Women’s position")):seats(slot)===1?t("Player"):t("Player")+" "+(position+1)}
        <select value={lineup[slot.id]?.[position]??""} disabled={busy} onChange={e=>{
          const updated=Array.from({length:seats(slot)},(_,i)=>i===position?Number(e.target.value):lineup[slot.id]?.[i]??0);
          setLineup({...lineup,[slot.id]:updated});
        }}>
          <option value="">{t("Choose player")}</option>
          {lineupCandidates(state,side,slot,position).filter(p=>!(lineup[slot.id]??[]).some((id,i)=>i!==position&&id===p.id)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>)}
    </fieldset>)}
    {(tried||complete)&&!!issues.length&&<p role="status">{localMessage(issues[0])}</p>}
    <div className="es-reg-actions"><button type="button" className="es-secondary" onClick={close}>{t("Back to my ties")}</button>
      <button type="submit" className="es-primary" disabled={busy}>{busy?t("Submitting…"):t("Submit lineup")}</button></div>
  </form>;
}

type Roster=NonNullable<State["run"]["teams"][number]["members"]>;
function ReserveRequests({tie,roster,team,captain,rules,busy,send}:{
  tie:Fixture;roster:Roster;team:string;captain:boolean;rules:State["run"]["rules"];busy:boolean;send:(body:Record<string,unknown>)=>void;
}){
  const {t}=useRoleLocale();
  const side:Team=tie.teams[0]===team?"a":"b";
  const lineup=tie.lineups?.[side];
  const waiting=(id:string)=>tie.substitutions.some(p=>p.side===side&&p.match===id&&p.status==="pending");
  const selectable=tie.slots.filter(s=>!tie.started.includes(s.id)&&!tie.scores[s.id]&&!waiting(s.id));
  const [id,setId]=useState("");
  const [out,setOut]=useState(0),[reserve,setReserve]=useState(0),[reason,setReason]=useState("");
  const slot=selectable.find(s=>s.id===id);
  const picks=slot&&lineup?.[slot.id]||[];
  const position=picks.indexOf(out);
  const name=(id:number)=>roster.find(p=>p.id===id)?.name??t("Player")+" "+id;
  const own={name:team,players:roster},other={name:tie.teams[side==="a"?1:0],players:[]};
  const state=newFixture(rules,side==="a"?{a:own,b:other}:{a:other,b:own});
  const choices=slot&&lineup&&position>=0?lineupCandidates(state,side,slot,position).filter(p=>
    p.id!==out&&roster.some(row=>row.id===p.id&&row.reserve)&&
      !lineupIssues(state,side,{...lineup,[slot.id]:picks.map(id=>id===out?p.id:id)}).length):[];
  return <div className="es-fields">
    {tie.substitutions.filter(p=>p.side===side).map(p=><div key={p.match}>
      <p><strong>{p.status==="pending"?t("Waiting for organiser review"):p.status==="approved"?t("Substitution approved"):t("Substitution declined")}</strong> · {t(slotName(tie.slots.find(s=>s.id===p.match)!))}</p>
      <p>{name(p.out)} {t("out ·")} {name(p.in)} {t("in")}{p.note?" · "+p.note:""}</p>
    </div>)}
    {captain&&!!selectable.length&&roster.some(p=>p.reserve)&&<details>
      <summary>{t("Request substitution")}</summary>
      <form className="es-fields" onSubmit={e=>{
        e.preventDefault();
        if(slot&&position>=0&&choices.some(p=>p.id===reserve)&&reason.trim())
          send({match:slot.id,outPlayer:out,reserve,reason});
      }}>
        <p>{t("Only nominated reserves can replace a player. Your current lineup stays in place until the organiser approves.")}</p>
        <label>{t("Match")}<select aria-label={t("Match")} value={slot?.id??""} onChange={e=>{setId(e.target.value);setOut(0);setReserve(0);}} required>
          <option value="">{t("Choose match")}</option>{selectable.map(s=><option key={s.id} value={s.id}>{t(slotName(s))}</option>)}</select></label>
        {slot&&<label>{t("Player to replace")}<select aria-label={t("Player to replace")} required value={out||""} onChange={e=>{setOut(Number(e.target.value));setReserve(0);}}>
          <option value="">{t("Choose player")}</option>{picks.map(id=><option key={id} value={id}>{name(id)}</option>)}</select></label>}
        {position>=0&&<label>{t("Reserve")}<select aria-label={t("Reserve")} required value={reserve||""} onChange={e=>setReserve(Number(e.target.value))}>
          <option value="">{choices.length?t("Choose reserve"):t("No eligible reserve")}</option>{choices.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        <label>{t("Reason")}<input required maxLength={240} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <button type="submit" className="es-primary" disabled={busy||!slot||!choices.some(p=>p.id===reserve)||!reason.trim()}>{t("Send for approval")}</button>
      </form>
    </details>}
  </div>;
}



