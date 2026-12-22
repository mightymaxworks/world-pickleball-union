"use client";
import {useTeamLocale} from "./team-locale";


import {useEffect,useState} from "react";
import {clock} from "@/lib/rehearsal/schedule";
import {slotName} from "@/lib/team-events/fixture";
import type {organiserCourtBoard} from "@/lib/scheduling/shared-courts";
import type {privateView} from "@/lib/team-events/private-run";
import CourtTimeline from "./court-timeline";
import CourtDelayPanel from "./court-delay-panel";

type Run=ReturnType<typeof privateView>&{courtBoard?:ReturnType<typeof organiserCourtBoard>};
type State={revision:number;run:Run};
const endpoint="/api/event-studio/private-team";

export default function PrivateTeamCourts({event,divisionNames}:{event:string;divisionNames:Map<string,string>}){
  const {t:tr,locale,game:localGame,message:localMessage}=useTeamLocale();
  const [state,setState]=useState<State>();
  const [day,setDay]=useState("");
  const [selected,setSelected]=useState("");
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event}),{cache:"no-store",signal:abort.signal}).then(async r=>{
      if(r.status===404)return;
      if(!r.ok)throw Error();
      const data=await r.json();
      if(!abort.signal.aborted)setState(data);
    }).catch(()=>{if(!abort.signal.aborted)setError("Couldn’t load the shared team timeline.");});
    return ()=>abort.abort();
  },[event,refresh]);
  const board=state?.run.courtBoard;
  if(!state||!board)return error?<p className="es-error" role="alert">{localMessage(error)}</p>:null;
  const byId=new Map(state.run.fixtures?.flatMap(f=>f.slots.map(slot=>[f.id+"/"+slot.id,{fixture:f,slot}] as const)));
  const days=[...new Set(board.map(b=>b.date))];
  const date=days.includes(day)?day:days[0];
  const active=board.find(b=>b.division==="teams"&&b.id===selected&&b.status==="scheduled");
  const destination=active&&byId.get(active.id);
  const label=(id:string)=>{
    const source=byId.get(id);
    return source?source.fixture.teams.join(" vs ")+" · "+slotName(source.slot):id;
  };
  async function command(input:Record<string,unknown>){
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({event,revision:state!.revision,action:"shift-court",fixture:destination!.fixture.id,match:destination!.slot.id,...input})});
    const data=await response.json();
    return {response,data};
  }
  return <section className="es-run-card" aria-label={tr("Shared team court timeline")}>
    <h2>{tr("Shared court timeline")}</h2>
    <p>{tr("Saved team and individual bookings. From here, delay upcoming matches in one team fixture. Other divisions stay put.")}</p>
    {days.length>1&&<label>{tr("Day")}<select value={date} onChange={e=>setDay(e.target.value)}>{days.map(d=><option key={d}>{d}</option>)}</select></label>}
    {notice&&<p role="status" className="es-message">{localMessage(notice)}</p>}
    <CourtTimeline items={board.filter(b=>b.date===date).map(b=>({
      id:b.division+"/"+b.id,time:clock(b.start),court:b.court,
      title:b.division==="teams"?label(b.id):divisionNames.get(b.division)??"Individual division",
      state:b.status==="playing"?"In play":b.status==="complete"?"Finished":"Upcoming",
      delay:b.division==="teams"&&b.status==="scheduled"&&byId.get(b.id)?.fixture.stage===state.run.phase?
        ()=>{setNotice("");setSelected(b.id);}:undefined,
      action:b.stream?<div className="es-court-fixture-actions">
        {b.stream&&<a href={b.stream.url} target="_blank" rel="noreferrer">{tr("Watch")}</a>}
      </div>:undefined,
    }))}/>
    {active&&destination&&<CourtDelayPanel key={selected+":"+state.revision} court={active.court} time={clock(active.start)}
      scope="This checks the selected match and later matches in the same team fixture on this court. Nothing else moves."
      onClose={()=>setSelected("")}
      preview={async delay=>{
        const {response,data}=await command({delay,preview:true});
        if(!response.ok||!data.preview)return {error:data.error??"Couldn’t preview the delay.",stale:response.status===409};
        const review=data.preview as {receipt:string;changes:{id:string;before:number;after:number}[]};
        return {value:{receipt:review.receipt,changes:review.changes.map(c=>({id:c.id,label:label(c.id),before:clock(c.before),after:clock(c.after)}))}};
      }}
      confirm={async(delay,review)=>{
        const {response,data}=await command({delay,confirmed:true,receipt:review.receipt});
        if(!response.ok||!data.run){
          if(response.status===409)setRefresh(n=>n+1);
          return {error:data.error??"Couldn’t confirm the delay.",stale:response.status===409};
        }
        setState(data);setNotice("Delay confirmed. "+review.changes.length+" "+(review.changes.length===1?"match":"matches")+" moved.");
        return {value:undefined};
      }}/>}
  </section>;
}

