"use client";
import {useCourtLocale} from "./court-locale";


import {useEffect,useState} from "react";
import type {EventCourtReview} from "@/lib/tournaments/event-court-plan";
import type {recommendOpenCourt} from "@/lib/scheduling/court-recommendations";

type Advice=ReturnType<typeof recommendOpenCourt>&{live?:boolean};
type Option=Advice["keep"];
type Kind=Advice["recommendation"];
const title={keep:"Leave the court free","same-time":"Change courts, keep the start time",early:"Ask to start earlier"} as const;
function clock(time?:string,zh=false){
  if(!time)return zh?"开赛时间未定":"Start time unknown";
  if(zh)return time;
  const hour=Number(time.slice(0,2));
  return (hour%12||12)+time.slice(2)+" "+(hour%24<12?"AM":"PM");
}
const timing=(court?:string,time?:string,zh=false)=>time?(zh?(court?court+" · ":"")+clock(time,true):clock(time)+(court?" on "+court:"")):(zh?"开赛时间未定":"Start time unknown");
const optionsFor=(data:Advice)=>[["keep",data.keep],["same-time",data.sameTime],["early",data.early]] as const;

function benefit(option:Option,zh=false){
  const count=option.improved;
  if(zh)return count===0?"预计没有比赛能够提前开赛。":`有 ${count} 场比赛可能提前开赛。`;
  return count===0?"No matches are expected to start sooner.":count===1?"1 match could start sooner.":count+" matches could start sooner.";
}

export function CourtRecommendation({data,action}:{data:Advice;action?:(option:Option)=>React.ReactNode}){
  const {t,locale}=useCourtLocale(),zh=locale==="zh-Hans";
  const [alternative,setAlternative]=useState<Kind>();
  const options=optionsFor(data);
  const active=options.find(([kind])=>kind===data.recommendation)?.[1]??data.keep;
  const comparison=options.find(([kind])=>kind===alternative)?.[1];
  const move=active.move;
  const keepReason=data.blockedBy.checkIn?"Some players have not checked in yet.":
    data.blockedBy.unknown||data.keep.unknown?"We don’t know all the match times or who will play yet.":
      "Moving a match wouldn’t make it start sooner.";
  return <aside className="es-court-recommendation" aria-label={t("Court recommendation")}>
    <p className="es-court-advice-status">{t("Suggestion only. Nothing has changed.")}</p>
    <h3>{move?active.kind==="early"?t("Ask to start earlier"):(zh?"建议改用 "+move.court:"Try "+move.court+" instead"):t("Leave the court free")}</h3>
    {move?<><p>{move.title}</p>
      <p className="es-court-advice-time">{active.kind==="early"?timing(move.court,move.start,zh):clock(move.start,zh)+(zh?" · 开赛时间不变":" · Same start time")}</p>
      {active.kind==="early"&&<p>{zh?`原预约时间为 ${clock(move.published,true)}。须先获得所有球员同意。`:`Currently booked for ${clock(move.published)}. Every player must agree first.`}</p>}
      <p>{benefit(active,zh)}</p>{action?.(active)}</>:<p>{t(keepReason)}</p>}
    <details className="es-advice-details"><summary>{t("See who’s affected")}</summary>
      <Impact option={active}/>
      <details className="es-advice-details"><summary>{t("Other options")}</summary>
        <div className="es-advice-options" role="group" aria-label={t("Alternative options")}>
          {options.filter(([kind])=>kind!==data.recommendation).map(([kind,option])=><button key={kind} type="button" className="es-secondary"
            disabled={!option} aria-pressed={alternative===kind} onClick={()=>setAlternative(kind)}>
            <strong>{t(title[kind])}</strong><small>{option?t("See what would happen"):t("No match fits this option")}</small>
          </button>)}
        </div>
        {comparison&&<section className="es-advice" aria-label={t(title[comparison.kind])}>
          {comparison.move&&<p><strong>{comparison.move.title}</strong>. {timing(comparison.move.court,comparison.move.start,zh)}
            {comparison.kind==="early"?(zh?`。原预约时间为 ${clock(comparison.move.published,true)}。须先获得所有球员同意。`:". Currently booked for "+clock(comparison.move.published)+". Every player must agree first."):(zh?"。开赛时间不变。":". Same start time.")}</p>}
          <p>{benefit(comparison,zh)}</p>
          <Impact option={comparison}/>{action?.(comparison)}
        </section>}
      </details>
      <p className="es-note">{zh?`以上为预计开赛时间，检查于 ${clock(data.from,true)}。未调整比赛，也未发送通知。`:`These are estimated start times, checked at ${clock(data.from)}. No matches move and no messages are sent.`}</p>
    </details>
  </aside>;
}

function Impact({option}:{option:Option}){
  const {t,locale}=useCourtLocale(),zh=locale==="zh-Hans";
  const affected=option.impact.filter(r=>r.before!==r.after||r.beforeCourt!==r.afterCourt);
  return <section className="es-advice" aria-label={t("Schedule impact")}>
    {affected.length>0?<><h4>{t("Matches that could change")}</h4><ImpactRows rows={affected}/></>:<p>{t("No match is expected to change.")}</p>}
    {option.finishAfter&&<p>{zh?"预计结束时间 ":"Estimated finish "}{clock(option.finishAfter,zh)}{option.finishBefore===option.finishAfter?(zh?" · 无变化":" · No change"):option.finishBefore?(zh?" · 原预计 ":" · Was ")+clock(option.finishBefore,zh):""}</p>}
    {option.unknown>0&&<p>{zh?`有 ${option.unknown} 场比赛暂无可靠的开赛时间估计。`:`${option.unknown} ${option.unknown===1?"match does":"matches do"} not have a reliable start estimate.`}</p>}
    <details><summary>{zh?`查看全部比赛（${option.impact.length}）`:`See all matches (${option.impact.length})`}</summary>
      <ImpactRows rows={option.impact}/>
    </details>
  </section>;
}

function ImpactRows({rows}:{rows:Option["impact"]}){
  const {t,locale}=useCourtLocale(),zh=locale==="zh-Hans";
  return <ul className="es-run-matches es-advice-impact">{rows.map(row=><li key={row.id}>
    <div><strong>{row.title}</strong><p>{row.division}{row.published?(zh?" · 已预约 ":" · Booked for ")+clock(row.published,zh):(zh?" · 未分配":" · Unassigned")}</p>
      {row.state==="upcoming"?<dl className="es-advice-times"><div><dt>{t("If nothing changes")}</dt><dd>{timing(row.beforeCourt,row.before,zh)}</dd></div><div><dt>{t("With this suggestion")}</dt><dd>{timing(row.afterCourt,row.after,zh)}</dd></div></dl>:<p>{t(row.state==="playing"?"In play":"Finished")}{zh?" · 保持不变":" · unchanged"}</p>}
    </div>
  </li>)}</ul>;
}

export default function CourtAdvisory({event,day,reload,onChanged,onDelay}:{event:string;day:string;reload:number;onChanged:()=>void;onDelay:(id:string,minutes:number)=>void}){
  const {t,locale,message}=useCourtLocale(),zh=locale==="zh-Hans";
  const [refresh,setRefresh]=useState(0);
  const [response,setResponse]=useState<{key:string;data?:Advice;unavailable?:boolean;error?:boolean}>();
  const [review,setReview]=useState<{option:Option;preview:EventCourtReview}>();
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const key=JSON.stringify([event,day,reload]);
  useEffect(()=>{
    const abort=new AbortController();
    async function update(){
      try{
        const res=await fetch("/api/event-studio/run?"+new URLSearchParams({event,view:"court-recommendations",date:day}),
          {method:"GET",cache:"no-store",signal:abort.signal});
        const data=res.ok?await res.json():undefined;
        if(!abort.signal.aborted)setResponse(res.ok?{key,data}:{key,unavailable:res.status===422,error:res.status!==422});
      }catch{if(!abort.signal.aborted)setResponse({key,error:true});}
    }
    void update();
    const interval=window.setInterval(()=>{if(!document.hidden)void update();},30000);
    return ()=>{abort.abort();window.clearInterval(interval);};
  },[event,day,key,refresh]);
  async function submit(option:Option,preview?:EventCourtReview){
    const {move,kind}=option;
    if(!move?.courtId||!move.start||kind==="keep"||busy)return;
    setBusy(true);setNotice("");
    try{
      const res=await fetch("/api/event-studio/run",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,action:"event-court-suggestion",kind,move:{id:move.id,date:day,courtId:move.courtId,time:move.start},
          ...(preview?{confirmed:true,receipt:preview.receipt,allPlayersAgreed:consent}:{preview:true})})});
      const data=await res.json();
      if(!res.ok){
        setNotice(data.error??"Couldn’t review this change.");
        if(res.status===409){setReview(undefined);setRefresh(n=>n+1);}
        return;
      }
      if(preview){
        setReview(undefined);
        setNotice("Match moved. Players with a registered entry can see the update in Player Passport. No messages were sent.");
        onChanged();
      }else {setConsent(false);setReview({option,preview:data.preview});}
    }catch{setNotice("Couldn’t reach the schedule. Check again before retrying.");}
    finally{setBusy(false);}
  }
  const view=response?.key===key?response:undefined;
  return <>
    {notice&&<p className="es-message" role="status">{message(notice)}</p>}
    {review&&<aside className="es-court-recommendation" aria-label={t("Review match change")}>
      <h3>{t("Review match change")}</h3>
      {review.preview.changes.map(change=><div key={change.id}><strong>{change.title}</strong><p>{zh?"调整前 ":"Was "}{timing(change.before?.court,change.before?.time,zh)}</p>
        <p>{zh?"调整后 ":"Now "}{timing(change.after.court,change.after.time,zh)}</p></div>)}
      <p>{t("Only this booking changes. Other booked times stay as they are.")}</p>
      {review.option.kind==="early"&&<><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t("Every player is here and agreed to start earlier.")}</label><p>{t("Keep the original booking if anyone hasn’t agreed. No early walkover.")}</p></>}
      <div className="es-reg-actions">
        <button type="button" className="es-primary" disabled={busy||review.option.kind==="early"&&!consent}
          onClick={()=>void submit(review.option,review.preview)}>{t("Confirm match change")}</button>
        <button type="button" className="es-secondary" disabled={busy} onClick={()=>setReview(undefined)}>{t("Keep original booking")}</button>
      </div>
    </aside>}
    {view?.error?<p role="status">{t("Court recommendation unavailable.")} <button type="button" className="es-secondary" onClick={()=>setRefresh(n=>n+1)}>{t("Check again")}</button></p>:
      view?.unavailable?null:view?.data?<CourtRecommendation key={key} data={view.data} action={option=>view.data?.live&&!review&&option.move?.courtId?
        <button type="button" className="es-primary" disabled={busy} onClick={()=>void submit(option)}>{busy?t("Checking…"):t("Review match change")}</button>:null}/>:
      <p role="status" className="es-note">{t("Checking the schedule for a suggestion…")}</p>}
    {view?.data?.live&&view.data.recommendation==="keep"&&view.data.recovery&&<aside className="es-court-recommendation" aria-label={t("Court running late")}>
      <h3>{view.data.recovery.court}{zh?" 比赛延误":" is running late"}</h3>
      <p>{view.data.recovery.title} · {view.data.recovery.expected?(zh?"预计时间 ":"Expected at ")+clock(view.data.recovery.expected,zh):t("The match in play has no reliable finish time yet.")}</p>
      <button type="button" className="es-secondary" onClick={()=>{const recovery=view.data?.recovery;if(recovery)onDelay(recovery.id,recovery.minutes);}}>{t("Review a later start")}</button>
    </aside>}
  </>;
}

