"use client";
import {useRoleLocale} from "../role-locale";
import {publicCourtName,publicTimeZone} from "@/lib/waypoint/public-messages";


import {useCallback,useEffect,useRef,useState} from "react";
import RallyDesk from "./rally-desk";
import ScoreEditor from "../score-editor";
import PlayerLabel from "../player-label";
import {officialFlagLabel,outcomeText,type Outcome,type OfficialFlag} from "@/lib/tournaments/round-robin";
import type {OfficialFixture} from "@/lib/tournaments/official-reporting";

const endpoint="/api/event-studio/official";
const key=(m:OfficialFixture)=>m.event+":"+m.division+":"+m.id;
type Pending={target:string;receipt:string;outcome:Outcome};
const statuses={upcoming:"Upcoming",playing:"In play","court-free":"Court free · Score needed",reported:"With tournament desk",verified:"Verified"};

export default function OfficialDesk({account}:{account:string}){
  const {t,locale,message:localMessage,outcome:localOutcome,date}=useRoleLocale();
  const storageKey="wpu:official-pending:"+account;
  const [fixtures,setFixtures]=useState<OfficialFixture[]>();
  const [selected,setSelected]=useState("");
  const [editing,setEditing]=useState(false);
  const [pending,setPending]=useState<Pending>();
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const list=useRef<HTMLElement>(null),matchHeading=useRef<HTMLHeadingElement>(null);
  const lock=useRef(false);
  const version=useRef(0);
  const load=useCallback(async (quiet=false)=>{
    const requested=++version.current;
    try{
      const res=await fetch(endpoint,{cache:"no-store"});
      const data=await res.json();
      if(!res.ok)throw Error(data.error??"Couldn’t load your matches.");
      if(!lock.current&&version.current===requested){
        setFixtures(data.fixtures);
        if(!quiet)setError("");
      }
    }catch(e){if(!quiet&&!lock.current&&version.current===requested)setError(e instanceof Error?e.message:"Couldn’t load your matches.");}
  },[]);
  useEffect(()=>{
    queueMicrotask(()=>{
      try{
        const saved=localStorage.getItem(storageKey);
        if(saved){const draft=JSON.parse(saved) as Pending;setPending(draft);setSelected(draft.target);}
      }catch{/* An unavailable local store never prevents live reporting. */}
      void load();
    });
    const timer=window.setInterval(()=>{if(!document.hidden&&!lock.current)void load(true);},12000);
    return ()=>window.clearInterval(timer);
  },[load,storageKey]);
  // A completed-but-unreported match is an outstanding task, not history.
  // The server still controls which fixtures this account can see and update.
  const ready=fixtures?.filter(m=>m.status==="playing"||m.status==="court-free"||m.status==="upcoming")??[];
  const match=fixtures?.find(m=>key(m)===selected);
  const next=ready.find(m=>m.status==="playing")??ready.find(m=>m.status==="court-free")??ready.find(m=>m.status==="upcoming");
  const reportNext=next?.status==="court-free"&&!next.rally?.held;
  function openFixture(m:OfficialFixture){
    setSelected(key(m));
    setEditing(!pending&&m.status==="court-free"&&!m.rally?.held);
    requestAnimationFrame(()=>matchHeading.current?.focus());
  }
  function clearPending(){
    try{localStorage.removeItem(storageKey);}catch{}
    setPending(undefined);
  }
  async function send(action:string,m:OfficialFixture,more:Record<string,unknown>={}){
    if(lock.current)return;
    lock.current=true;++version.current;setBusy(true);setError("");setNotice("");
    let refresh=false;
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event:m.event,division:m.division,match:m.id,revision:m.revision,action,...more})});
      const data=await response.json();
      if(!response.ok){
        setError(data.error??"Couldn’t send this update.");
        refresh=response.status===409||response.status===404;
        return;
      }
      setFixtures(old=>old?.map(x=>key(x)===key(m)?data.match:x));
      if(action==="official-report"){clearPending();setEditing(false);}
      setNotice(action==="start-match"?"Match started. The desk can see that the court is occupied.":
        action==="official-finish"?"Court marked free. You can submit the score when ready.":
        action==="official-report"?"Score sent to the desk for verification.":"Update sent to the tournament desk.");
    }catch{
      setError(action==="official-report"?"Score not confirmed as sent. Reconnect and retry the saved report.":"Update not confirmed as sent. Refresh and check before retrying.");
    }finally{
      lock.current=false;setBusy(false);
      if(refresh)void load(true);
    }
  }
  function submit(m:OfficialFixture,outcome:Outcome){
    if(lock.current||pending)return;
    const draft={target:key(m),receipt:crypto.randomUUID(),outcome};
    try{localStorage.setItem(storageKey,JSON.stringify(draft));}catch{}
    setPending(draft);
    void send("official-report",m,draft);
  }
  return <>
    {notice&&<p className="es-message" role="status">{localMessage(notice)}</p>}
    {error&&<p className="es-error" role="alert">{localMessage(error)}</p>}
    <div className="es-reg-actions">{error&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>void load()}>{t("Reload matches")}</button>}
      {selected&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>{setSelected("");setEditing(false);requestAnimationFrame(()=>list.current?.focus());}}>{t("All assigned matches")}</button>}</div>
    {pending&&<section className="es-run-card" aria-label={t("Saved score to sync")}>
      <h2>{t("Saved score to sync")}</h2><p>{localOutcome(outcomeText(pending.outcome))} {t("· Waiting for confirmation from WPU.")}</p><p>{t("When you reconnect, retry this saved score. There’s no need to enter it again.")}</p>
      <button type="button" disabled={busy||!fixtures?.some(m=>key(m)===pending.target)} className="es-primary" onClick={()=>{
        const target=fixtures?.find(m=>key(m)===pending.target);
        if(target)void send("official-report",target,pending);
      }}>{t("Retry saved score")}</button>
      <details><summary>{t("Discard local copy")}</summary><p>{t("This does not change anything already received by the tournament desk.")}</p>
        <button type="button" className="es-secondary" disabled={busy} onClick={clearPending}>{t("Discard saved copy")}</button></details>
    </section>}
    {!match?<section aria-label={t("Assigned matches")} ref={list} tabIndex={-1}>
      {next&&!pending&&<section className="es-run-card es-next-official" aria-label={t("Next referee action")}>
        <h2>{next.status==="playing"?t("Match in progress"):next.status==="court-free"?t("Score needed"):t("Your next match")}</h2>
        <p className="es-role-match-names"><strong><PlayerLabel name={next.names[0]}/> {t("vs")} <PlayerLabel name={next.names[1]}/></strong></p>
        <p>{date(next.day)} · {next.time} · {publicCourtName(locale,next.court)} · {next.divisionName}</p><p>{t("Venue time ·")} {publicTimeZone(locale,next.timezone)} · {next.matchCode}</p>
        {next.note&&<p className="es-message">{t("From the desk ·")} {next.note}</p>}
        <button type="button" disabled={busy} className="es-primary" onClick={()=>openFixture(next)}>{reportNext?t("Report this score"):locale==="zh-Hans"?"打开 "+publicCourtName(locale,next.court)+" 的比赛":"Open "+next.court+" match"}</button>
      </section>}
      {!fixtures?<p role="status">{t("Loading your assignments…")}</p>:!fixtures.length?<p>{t("No matches assigned. Give your WPU Passport ID to the tournament desk.")}</p>:
        <ul className="es-run-matches">{fixtures.map(m=><li key={key(m)}><div>
          <button type="button" className="es-role-match-title" aria-label={t("Manage")+" "+m.names.join(" "+t("vs")+" ")+" — "+(m.status==="court-free"&&!m.rally?.held?t("Report score"):t("Open match"))} disabled={busy} onClick={()=>openFixture(m)}>
            <PlayerLabel name={m.names[0]}/> <span className="es-role-versus">{t("vs")}</span> <PlayerLabel name={m.names[1]}/>
            <span className="es-role-card-action">{m.status==="court-free"&&!m.rally?.held?t("Report score"):t("Open match")}</span>
          </button>
          <p>{m.title} · {m.divisionName}</p><p>{date(m.day)} · {m.time} · {publicCourtName(locale,m.court)} · {t(statuses[m.status])}</p><p>{t("Venue time ·")} {publicTimeZone(locale,m.timezone)} · {m.matchCode}</p></div></li>)}</ul>}
    </section>:<section className="es-run-card" aria-label={t("Assigned match")}>
      <h2 className="es-role-match-names" tabIndex={-1} ref={matchHeading}><PlayerLabel name={match.names[0]}/> <span className="es-role-versus">{t("vs")}</span> <PlayerLabel name={match.names[1]}/></h2><p>{match.title} · {match.divisionName}</p>
      <p>{date(match.day)} · {match.time} · {publicCourtName(locale,match.court)} · {publicTimeZone(locale,match.timezone)}</p>
      <p>{t("Match code ·")} {match.matchCode}</p>
      <p><strong>{t(statuses[match.status])}</strong>{match.flag?" "+t("· Desk update:")+" "+t(officialFlagLabel[match.flag]):null}</p>
      {match.note&&<p className="es-message">{t("From the desk ·")} {match.note}</p>}
      {match.outcome&&<p>{localOutcome(outcomeText(match.outcome))}</p>}{match.report&&<p>{t("Reported ·")} {localOutcome(outcomeText(match.report))}</p>}
      <div className="es-reg-actions">
        {match.status==="upcoming"&&<button type="button" className="es-primary" disabled={busy} onClick={()=>void send("start-match",match)}>{t("Start match")}</button>}
        {match.status==="playing"&&!match.rally?.held&&!match.pointScoring&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>void send("official-finish",match)}>{t("Court free")}</button>}
        {(match.status==="playing"||match.status==="court-free")&&!match.rally?.held&&!editing&&!pending&&(!match.pointScoring||match.status==="court-free")&&
          <button type="button" className="es-primary" disabled={busy} onClick={()=>setEditing(true)}>{t("Report game scores")}</button>}
      </div>
      {match.pointScoring&&(match.status==="playing"||!!match.rally&&(match.status==="reported"||match.status==="verified"))&&!editing&&!pending&&<RallyDesk key={key(match)} match={match} changed={next=>{++version.current;setFixtures(old=>old?.map(f=>key(f)===key(next)?next:f));}}/>}
      {match.pointScoring&&match.status==="playing"&&!match.rally?.held&&!editing&&!pending&&<details className="es-official-secondary">
        <summary>{t("Enter a finished score or free the court")}</summary>
        <div className="es-reg-actions">
          <button type="button" className="es-secondary" disabled={busy} onClick={()=>setEditing(true)}>{t("Report game scores")}</button>
          <button type="button" className="es-secondary" disabled={busy} onClick={()=>void send("official-finish",match)}>{t("Court free")}</button>
        </div>
      </details>}
      {editing&&!pending&&(match.status==="playing"||match.status==="court-free")&&<ScoreEditor key={key(match)} names={match.names}
        format={match.format} gameRules={match.gameRules} reportOnly busy={busy} onCancel={()=>setEditing(false)} onSave={outcome=>submit(match,outcome)}/>}
      {match.status!=="verified"&&<details><summary>{t("Report a court issue")}</summary><div className="es-reg-actions">
        {(Object.entries(officialFlagLabel) as [OfficialFlag,string][]).filter(([flag])=>!match.finishedAt||flag==="call-desk"||flag==="rule-mismatch").map(([flag,label])=>
          <button type="button" className="es-secondary" key={flag} disabled={busy} onClick={()=>void send("official-flag",match,{flag})}>{t(label)}</button>)}</div>
        <p>{t("If the displayed rules differ from the rules played, choose Scoring rules differ to alert the tournament desk.")}</p></details>}
    </section>}
  </>;
}



