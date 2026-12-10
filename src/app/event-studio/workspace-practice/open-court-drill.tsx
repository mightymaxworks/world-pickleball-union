"use client";

import {useState} from "react";
import {confirmEarlyOffer,findEarlyOffers,missingReadiness,type EarlyOffer,type EarlyReadiness} from "@/lib/scheduling/fill-open-court";
import {localClock,openCourtPractice,practiceNames} from "@/lib/scheduling/fill-open-court-practice";
import WorkspacePanel from "../workspace-panel";

export default function OpenCourtDrill(){
  const [board,setBoard]=useState(openCourtPractice);
  const [open,setOpen]=useState(false);
  const [chosen,setChosen]=useState<EarlyOffer>();
  const [ready,setReady]=useState<EarlyReadiness[]>([]);
  const [receipt,setReceipt]=useState("");
  const [error,setError]=useState("");
  const [checked,setChecked]=useState(false);
  const {gap}=board;
  const result=findEarlyOffers(board);
  const close=()=>{setOpen(false);setChosen(undefined);setReady([]);setError("");};
  return <section className="es-fill-court" aria-labelledby="es-open-court-practice">
    <div className="es-connected-surface">
      <p className="es-kicker">Practice only · {localClock(board.now)} venue time</p>
      <h2 id="es-open-court-practice">An open court</h2>
      <p>{gap.court} is free from {localClock(gap.from)} to {localClock(gap.until)}. Check for a match that can finish before the next booking.</p>
      <div className="rh-actions">
        <button type="button" className="es-primary" onClick={()=>{setOpen(true);setChecked(false);}}>Fill an open court</button>
        {receipt&&<button type="button" className="es-secondary" onClick={()=>{setBoard(openCourtPractice());setReceipt("");}}>Reset open-court practice</button>}
      </div>
    </div>
    {receipt&&<p className="es-message" role="status">{receipt}</p>}
    <ul className="es-run-matches" aria-label="Sample schedule">{board.matches.filter(m=>m.status==="scheduled").map(m=><li key={m.id}>
      <div><strong>{m.label}</strong><p>{m.division} · {m.court} · <time>{localClock(m.start)}</time></p>
      {m.start!==m.publishedStart&&<small>Published time {localClock(m.publishedStart)}. No early walkover.</small>}</div>
    </li>)}</ul>
    {open&&<WorkspacePanel title={chosen?"Review early offer":"Fill an open court"} onClose={close}>
      {chosen?<form className="es-fields" onSubmit={e=>{
        e.preventDefault();
        const next=confirmEarlyOffer(board,chosen.key,ready);
        if("error" in next){setError(next.error??"Check this offer again.");return;}
        setBoard(next.board);
        setReceipt(next.offer.match.label+" moved in rehearsal to "+next.offer.gap.court+" at "+localClock(next.offer.start)+". No walkover before the published "+localClock(next.offer.match.publishedStart)+" start.");
        close();
      }}>
        <h3>{chosen.match.label}</h3>
        <dl className="es-fill-times">
          <div><dt>Published</dt><dd>{chosen.match.court} · {localClock(chosen.match.publishedStart)}</dd></div>
          <div><dt>Early offer</dt><dd>{chosen.gap.court} · {localClock(chosen.start)}–{localClock(chosen.end)}</dd></div>
        </dl>
        <p>{chosen.minutesEarlier} minutes earlier. The original court booking is freed only after you confirm.</p>
        <p>Nothing has changed yet. Declining or missing this offer cannot cause an early walkover.</p>
        <fieldset className="es-delay-choices">
          <legend>Confirm each player is ready for this court and time</legend>
          <p>In this exercise you’re the event desk. Only tick players who agreed to this exact offer.</p>
          {chosen.match.players.map(player=><label className="es-fill-ready" key={player}>
            <input type="checkbox" checked={ready.some(r=>r.offer===chosen.key&&r.player===player)} onChange={e=>{
              const confirmed=e.target.checked;
              setReady(rs=>confirmed?[...rs,{offer:chosen.key,player}]:rs.filter(r=>r.offer!==chosen.key||r.player!==player));
            }}/>{practiceNames[player]??player} is ready
          </label>)}
        </fieldset>
        <p role="status">{missingReadiness(chosen,ready).length?missingReadiness(chosen,ready).length+" player confirmations still needed.":"Everyone has confirmed this offer."}</p>
        {error&&<p className="es-error" role="alert">{error}</p>}
        <div className="rh-actions">
          <button type="button" className="es-secondary" onClick={()=>{setChosen(undefined);setReady([]);setError("");}}>Back to options</button>
          <button className="es-primary" type="submit" disabled={missingReadiness(chosen,ready).length>0}>Confirm in rehearsal</button>
        </div>
      </form>:<>
        <p>Check the next {board.lookahead} minutes for matches that fit {gap.court}. Early offers are optional.</p>
        {!checked?<button className="es-primary" type="button" onClick={()=>setChecked(true)}>Find an early offer</button>:<>
          {result.options.length?<ul className="es-run-matches" aria-label="Early offers to review">{result.options.slice(0,2).map(offer=><li key={offer.key}>
            <div><strong>{offer.match.label}</strong><p>{localClock(offer.match.start)} → {localClock(offer.start)} · {offer.minutesEarlier} minutes earlier</p><small>Needs player confirmation</small></div>
            <button type="button" className="es-secondary" onClick={()=>setChosen(offer)}>Review early offer</button>
          </li>)}</ul>:<p role="status">No safe early offer. Keep the court free.</p>}
          <details><summary>Why other matches stayed put</summary><ul>{result.skipped.map(item=><li key={item.id}><strong>{item.label}</strong> · {item.reason}</li>)}</ul></details>
        </>}
      </>}
    </WorkspacePanel>}
  </section>;
}
