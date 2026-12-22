"use client";

import type { TimelineItem } from "./court-timeline";

export function minuteOfDay(time:string){
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
  const [h,m]=time.split(":").map(Number);
  return h*60+m;
}
function clock(minute:number){
  if(minute===1440)return "24:00";
  return String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0");
}

/** Only show a time block when the schedule supplies its end. Match cards remain the actionable schedule. */
export default function CourtStartMap({lanes,onCourt,t=(text:string)=>text}:{
  lanes:{id:string;name:string;items:TimelineItem[]}[];onCourt:(id:string)=>void;t?:(text:string)=>string;
}){
  const rows=lanes.map(lane=>({...lane,spots:lane.items.flatMap(item=>{
    const minute=minuteOfDay(item.time);
    const end=item.end==="24:00"?1440:item.end?minuteOfDay(item.end):null;
    return minute===null?[]:[{id:item.id,minute,end:end!==null&&end>minute?end:undefined,state:item.state,title:item.title,time:item.time}];
  })})).filter(lane=>lane.spots.length);
  const positions=rows.flatMap(lane=>lane.spots.flatMap(s=>s.end===undefined?[s.minute]:[s.minute,s.end-1]));
  if(!positions.length)return null;
  const from=Math.floor(Math.min(...positions)/60)*60;
  const until=Math.min(1440,Math.max(from+60,Math.ceil((1+Math.max(...positions))/60)*60));
  const step=Math.ceil((until-from)/60/6)*60;
  const ticks=Array.from({length:Math.floor((until-from)/step)+1},(_,i)=>from+i*step);
  if(ticks.at(-1)!==until)ticks.push(until);
  const position=(minute:number)=>((minute-from)/(until-from)*100)+"%";
  return <section className="es-court-start-map" aria-label={t("Start times across courts")}>
    <header><h3>{t("Start times across courts")}</h3><p>{t("A dot marks a scheduled start. A block shows a booked time window. Select a court for match details.")}</p></header>
    <div className="es-court-map-axis" aria-hidden="true">{ticks.map(minute=><span key={minute} style={{left:position(minute)}}>{clock(minute)}</span>)}</div>
    {rows.map(lane=><div className="es-court-map-lane" key={lane.id}>
      <button type="button" className="es-secondary" onClick={()=>onCourt(lane.id)} aria-label={t("Show schedule for")+" "+lane.name}>{lane.name}</button>
      <div className="es-court-map-track" aria-hidden="true">
        {ticks.map(minute=><i key={minute} style={{left:position(minute)}}/>)}
        {lane.spots.map(spot=><span key={spot.id} style={{left:position(spot.minute),width:spot.end===undefined?undefined:position(from+spot.end-spot.minute)}}
          title={spot.time+" · "+spot.title} data-state={spot.state} data-window={spot.end!==undefined||undefined}>{spot.end!==undefined?spot.time:undefined}</span>)}
      </div>
    </div>)}
    <p className="es-court-map-key" aria-hidden="true"><span>{t("Upcoming")}</span><span>{t("In play")}</span><span>{t("Finished")}</span></p>
  </section>;
}
