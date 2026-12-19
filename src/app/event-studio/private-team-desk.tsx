import {isManagedPilotEvent} from "@/lib/events/tournament-test-event";
import OfficialMatchControls,{OfficialScoreReview} from "./official-match-controls";
import {useState} from "react";
import {slotName,teamLineGameRules} from "@/lib/team-events/fixture";
import {nextTeamRound,stageLabels,teamFormats,teamGroupCounts,teamMaxGroupSize} from "@/lib/team-events/tournament";
import {outcomeText,outcomeWinner} from "@/lib/tournaments/round-robin";
import type {TeamPublicationView} from "@/lib/team-events/publication";
import type {privateView} from "@/lib/team-events/private-run";
import {CountbackSummary} from "./pool-scoring-settings";
import {poolPointsRule} from "@/lib/tournaments/league";
import DrawLadder from "./draw-ladder";
import ScoreEditor from "./score-editor";
import type {MatchBoardActions} from "./match-actions";
import EditGroups from "./edit-groups";
import ResultPodium from "./result-podium";
import {verifiedTeamPlacings} from "@/lib/tournaments/result-podium";
import PlayerLabel from "./player-label";

type Run=ReturnType<typeof privateView>&{publication?:TeamPublicationView;scheduleDays?:{date:string;day:number;opening:number}[]};
type BoardFixture=NonNullable<Run["fixtures"]>[number];
const at=(start:number)=>Math.floor(start/60)+":"+String(start%60).padStart(2,"0");
export default function PrivateTeamDesk({event,divisionName,initialMatch,revision,run,busy,send,resultsOnly=false,overview=false,focusedMatch,onDraw,nextScore}:{event:string;divisionName:string;initialMatch?:{fixture:string;line:string};revision:number;resultsOnly?:boolean;overview?:boolean;focusedMatch?:string;onDraw?:()=>void;nextScore?:MatchBoardActions["nextScore"];run:Run;busy:boolean;send:(action:string,body:Record<string,unknown>,success?:string,onSaved?:()=>void|Promise<void>)=>Promise<boolean>}){
  const [swap,setSwap]=useState<[string,string]>(["",""]);
  const [reviewSwap,setReviewSwap]=useState(false);
  const slots=run.openingPositions??[];
  const pair=swap.map(id=>slots.find(slot=>slot.id===id));
  const swapReady=!!pair[0]&&!!pair[1]&&swap[0]!==swap[1]&&pair[0].qualifier.place===pair[1].qualifier.place;
  const [confirmResults,setConfirmResults]=useState<number>();
  const [selection,setSelection]=useState(initialMatch?.fixture);
  const [allocationDay,setAllocationDay]=useState("");
  const dateChoice=run.scheduleDays?.find(d=>d.date===allocationDay)??run.scheduleDays?.[0];
  const [reviewNote,setReviewNote]=useState("");
  const [scoring,setScoring]=useState<string|undefined>(()=> {
    const tie=run.fixtures?.find(f=>f.id===initialMatch?.fixture);
    return focusedMatch&&tie?.stage===run.phase&&tie?.lineupsLocked&&tie.started.includes(focusedMatch)&&!tie.scores[focusedMatch]&&!tie.officials?.[focusedMatch]?.held&&!tie.officials?.[focusedMatch]?.report?focusedMatch:undefined;
  });
  const [showWholeTie,setShowWholeTie]=useState(false);
  const [queueMessage,setQueueMessage]=useState("");
  const [confirm,setConfirm]=useState<"advance"|"lock-lineups">();
  const counts=teamGroupCounts(run.format,run.teams.length);
  const rows=run.fixtures??[];
  const current=rows.filter(f=>f.stage===run.phase);
  const verifiedFinal=rows.find(f=>f.stage==="final"&&!f.placement&&f.verified&&run.champion&&f.teams.includes(run.champion));
  const bronze=rows.find(f=>f.placement==="third-place"&&f.verified);
  const podium=run.publication?.ready?verifiedTeamPlacings(run.champion,verifiedFinal?.teams,bronze?.winner?{teams:bronze.teams,winner:bronze.winner}:undefined):[];
  const currentDone=current.length>0&&current.every(f=>f.verified);
  const open=rows.find(f=>f.id===selection);
  const editable=open?.stage===run.phase;
  const mayReviewPool=!!open&&open.stage==="pool"&&open.verified&&run.format==="pools-knockout"&&run.phase!=="pool";
  const previous=rows.filter(f=>f.stage!==run.phase);
  const pending=run.pending;
  const poolMatchup=(fixture:BoardFixture)=>fixture.stage==="pool"&&fixture.teams.every(team=>run.poolLabels?.[team])?fixture.teams.map(team=>run.poolLabels?.[team]).join(" vs "):"";
  const picked=open?.slots.find(s=>s.id===scoring);
  const playersFor=(f:BoardFixture,side:"a"|"b",match:string)=>{
    const team=run.teams.find(t=>t.name===f.teams[side==="a"?0:1]);
    return (f.lineups?.[side]?.[match]??[]).flatMap(id=>{
      const p=team?.members?.find(player=>player.id===id);
      return p?[{name:p.name,photo:p.photo}]:[];
    });
  };
  const nameFor=(f:BoardFixture,side:"a"|"b",match:string)=>
    playersFor(f,side,match).map(p=>p.name).join(" / ")||f.teams[side==="a"?0:1];
  const rosterName=(team:string,id:number)=>run.teams.find(t=>t.name===team)?.members?.find(p=>p.id===id)?.name??"Player "+id;
  const body=(f:BoardFixture)=>({fixture:f.id});
  if(focusedMatch&&(!open||!open.slots.some(slot=>slot.id===focusedMatch)))return <p role="status">This match is no longer in the current draw. Close the panel and check the updated court board.</p>;
  const visibleSlots=open?.slots.filter(slot=>!focusedMatch||showWholeTie||slot.id===focusedMatch)??[];
  return <section className="es-fields" aria-label="Private team tournament desk">
    {open&&poolMatchup(open)&&<p>{poolMatchup(open)}</p>}
    {open?.placement==="third-place"&&<p><strong>Third-place playoff</strong></p>}
    <h3>{resultsOnly?"Verified team results":open?open.teams.join(" vs "):"Run team ties"}</h3>
    <p>{teamFormats[run.format]} · {run.champion?run.champion+" wins":run.phase==="registration"?"Waiting for teams":run.format==="round-robin"?"Round robin":stageLabels[run.phase]} · {run.publication?.revision?"Published results available":"Private results"}</p>
    {!resultsOnly&&!overview&&!open&&counts.length>0&&!!run.standings&&<EditGroups key={event} entries={run.teams.map(team=>({id:team.name,name:team.name,code:run.poolLabels?.[team.name]}))}
      groups={Object.values(run.standings??{}).map(group=>group.map(row=>row.team))}
      counts={counts} maxSize={teamMaxGroupSize(run.teams.length)} revision={revision} locked={run.groupsLocked} busy={busy} scoring={run.scoring} team
      standing={(id,index)=>{
        const row=Object.values(run.standings??{})[index]?.find(row=>row.team===id);
        return row&&row.played>0?<small>{row.wins} wins · {row.points} pts</small>:null;
      }}
      fixtures={rows.map(fixture=>({a:fixture.teams[0],b:fixture.teams[1],active:fixture.started.length>0,
        courts:Object.keys(fixture.courts).length,hasSetup:!!(fixture.deadline||fixture.lineupsLocked||
          Object.keys(fixture.lineups??{}).length||Object.keys(fixture.officials??{}).length)}))}
      onApply={async(groups,basis,poolScoring)=>{
        if(!await send("edit-groups",{groups,basis,poolScoring},"Group settings saved. Unchanged ties kept their setup."))return "The groups could not be saved. Check the message in Team event setup.";
      }}/>}
    {run.publication&&!open&&(resultsOnly||run.publication.ready||run.publication.revision!==null)&&<section className="es-connected-surface es-fields" aria-label="Team result publication">
      <h4>Team results</h4>
      <ResultPodium team entries={podium} division={divisionName} provisional={!run.publication.current} rosters={Object.fromEntries(run.teams.filter(t=>t.members?.length).map(t=>[t.name,t.members!.map(p=>({name:p.name,...(p.photo?{photo:p.photo}:{})}))]))}/>
      <p>{run.publication.current?"The verified results are public.":run.publication.revision?"The public page still shows the last verified edition.":"Team results aren’t public yet."}</p>
      {run.publication.revision&&<div className="es-reg-actions">
        <a className="es-secondary" href={"/events/"+run.publication.slug+"/results/"+run.publication.division}>View public team results</a>
        {(["csv","json"] as const).map(file=><a key={file} className="es-secondary" href={"/api/event-studio/private-team?"+new URLSearchParams({event,view:"export",file})} download>
          {file==="csv"?"Download verified matches (CSV)":"Download organiser audit (JSON)"}</a>)}
      </div>}
      {!run.publication.current&&(run.publication.ready?confirmResults===revision?<div className="es-fields">
        <p>Confirm that you checked the champion, standings and all match scores. This won’t award ranking points.</p>
        <div className="es-reg-actions"><button className="es-secondary" type="button" onClick={()=>setConfirmResults(undefined)}>Cancel</button>
          <button className="es-primary" type="button" disabled={busy} onClick={()=>void send("publish-results",{confirmed:true},"Verified team results are public.").then(ok=>{if(ok)setConfirmResults(undefined);})}>Confirm publication</button></div>
      </div>:<button className="es-primary" type="button" onClick={()=>setConfirmResults(revision)}>{run.publication.revision?"Review corrected results":"Review team results"}</button>:
      <p>Verify all team ties and resolve any pending correction before publishing.</p>)}
    </section>}
    {resultsOnly?<button className="es-secondary" type="button" onClick={onDraw}>Open team draw</button>:<>
    {pending&&<form className="es-connected-surface es-fields" onSubmit={e=>{
      e.preventDefault();
      void send("resolve-correction",{accept:true,note:reviewNote},"Correction accepted.").then(ok=>{if(ok)setReviewNote("");});
    }}>
      <h4>Review the score correction</h4>
      <p>{pending.blocked?"A knockout match has started. This correction would change the draw and cannot be accepted here.":
        pending.changesDraw?"Accepting the correction changes who qualifies. Affected ties need new lineups and courts.":"This correction does not change the knockout draw."}</p>
      <p>Reason given · {pending.reason}</p>
      {pending.changesDraw&&<div className="es-team-grid">
        <section><h5>Current draw</h5><ul>{pending.previousDraw.map(pair=><li key={pair}>{pair}</li>)}</ul></section>
        <section><h5>Proposed draw</h5><ul>{pending.proposedDraw.map(pair=><li key={pair}>{pair}</li>)}</ul></section>
      </div>}
      <label>Review note<input value={reviewNote} required maxLength={240} onChange={e=>setReviewNote(e.target.value)}/></label>
      <div className="es-reg-actions"><button type="button" className="es-secondary" disabled={busy||!reviewNote.trim()} onClick={()=>void send("resolve-correction",{accept:false,note:reviewNote},"Correction dismissed.").then(ok=>{if(ok)setReviewNote("");})}>Dismiss correction</button>
        {!pending.blocked&&<button type="submit" className="es-primary" disabled={busy||!reviewNote.trim()}>Accept correction</button>}</div>
    </form>}
    {open?<>
      {!focusedMatch&&<button className="es-back" type="button" onClick={()=>{setSelection(undefined);setScoring(undefined);setConfirm(undefined);}}>Back to team ties</button>}
      {focusedMatch&&<><p>{divisionName} · {open.slots.filter(slot=>!!open.scores[slot.id]).length} of {open.slots.length} matches scored</p>
        {queueMessage&&<p role="status">{queueMessage}</p>}
        {open.slots.length>1&&<button className="es-secondary" type="button" aria-expanded={showWholeTie} onClick={()=>{setScoring(undefined);setShowWholeTie(value=>!value);}}>{showWholeTie?"Show selected match only":"Show all matches in this tie"}</button>}</>}
      {!open.lineupsLocked&&<div className="es-fields">
        <p>{open.teams.map((t,i)=>t+(open.lineups?.[i===0?"a":"b"]?" submitted":" hasn’t submitted")).join(" · ")}</p>
        {editable&&<DeadlineEditor key={open.id+":"+open.deadline} tie={open} busy={busy} send={send}/>}
        {editable&&open.lineups?.a&&open.lineups?.b&&(confirm==="lock-lineups"?<>
          <p>Locking reveals both lineups to the teams. They can no longer edit their picks.</p>
          <div className="es-reg-actions"><button type="button" className="es-secondary" onClick={()=>setConfirm(undefined)}>Cancel</button>
            <button type="button" className="es-primary" disabled={busy} onClick={()=>void send("lock-lineups",body(open),"Lineups locked.").then(ok=>{if(ok)setConfirm(undefined);})}>Confirm lineup lock</button></div>
        </>:<button type="button" className="es-primary" disabled={busy} onClick={()=>setConfirm("lock-lineups")}>Review lineup lock</button>)}
      </div>}
      {open.lineupsLocked&&<>
        {editable&&!Object.keys(open.courts).length&&(dateChoice?<fieldset className="es-fields">
          <legend>Allocate courts</legend>
          <label>Event day for this tie<select value={dateChoice.date} onChange={e=>setAllocationDay(e.currentTarget.value)}>
            {run.scheduleDays!.map(d=><option key={d.date} value={d.date}>{d.date}</option>)}
          </select></label>
          <p>Find available courts within the saved venue hours, avoiding reservations and player conflicts.</p>
          <button type="button" className="es-primary" disabled={busy} onClick={()=>void send("schedule",{...body(open),day:dateChoice.day,start:dateChoice.opening},"Courts allocated.")}>Find courts</button>
        </fieldset>:run.scheduleDays?<p role="status">No numbered team courts are available on the saved event days. Review the court plan before allocating.</p>:<button type="button" className="es-primary" disabled={busy} onClick={()=>void send("schedule",body(open),"Courts allocated.")}>Allocate courts</button>)}
        <ol className="es-team-list">{visibleSlots.map(slot=>{
          const names:[string,string]=[nameFor(open,"a",slot.id),nameFor(open,"b",slot.id)],court=open.courts[slot.id],score=open.scores[slot.id];
          const official=open.officials?.[slot.id];
          const officialMatch={id:slot.id,official:official?.name?{name:official.name}:undefined,
            officialReport:official?.report,rally:{device:official?.held},officialFlag:official?.flag?{kind:official.flag}:undefined};
          const sendOfficial=(data:Record<string,unknown>)=>{
            const {action,receipt,reason,...fields}=data;
            const next=action==="official-assign"?"team-official-assign":action==="official-return"?"team-official-return":
              action==="official-clear-flag"?"team-official-clear-flag":String(action);
            void send(next,{...body(open),...fields,...(action==="official-return"?{officialReceipt:receipt,note:reason}:{})});
          };
          const requests=open.substitutions.filter(p=>p.match===slot.id);
          const waiting=requests.some(p=>p.status==="pending");
          const next=!score&&!official&&!waiting&&!pending&&editable&&focusedMatch===slot.id?nextScore:undefined;
          return <li key={slot.id}><h4>{slotName(slot)}</h4><p><PlayerLabel name={names[0]} players={playersFor(open,"a",slot.id)}/> <span className="es-run-versus">vs</span> <PlayerLabel name={names[1]} players={playersFor(open,"b",slot.id)}/></p>
            <p>{court?"Court "+court.court+" · Day "+(court.day+1)+" · "+at(court.start):"No court assigned"}</p>
            {score&&<p><strong>{names[outcomeWinner(score)==="a"?0:1]} won</strong> · {outcomeText(score)}</p>}
            {requests.map(request=>{
              const team=open.teams[request.side==="a"?0:1];
              return <SwapReview key={request.side+":"+request.status+":"+request.out+":"+request.in} request={request} team={team}
                outgoing={rosterName(team,request.out)} incoming={rosterName(team,request.in)} busy={busy} editable={editable}
                review={(approve,note)=>void send("review-substitution",{...body(open),match:slot.id,side:request.side,approve,note},
                  approve?"Substitution approved.":"Substitution declined.")}/>;
            })}
            {editable&&court&&!score&&isManagedPilotEvent(event)&&<OfficialMatchControls key={open.id+":"+slot.id}
              match={officialMatch} busy={busy} send={sendOfficial}/>}
            {editable&&official?.report&&<OfficialScoreReview key={official.report.id} match={officialMatch} busy={busy} send={sendOfficial}/>}
            {editable&&court&&<div className="es-reg-actions">
              {!open.started.includes(slot.id)&&<button type="button" className="es-secondary" disabled={busy||waiting} onClick={()=>void send("start",{...body(open),match:slot.id},"Match started.").then(ok=>{if(ok&&focusedMatch===slot.id)setScoring(slot.id);})}>Start match</button>}
              {open.started.includes(slot.id)&&!official?.held&&!official?.report&&scoring!==slot.id&&<button type="button" className="es-secondary" disabled={busy} onClick={()=>setScoring(slot.id)}>{score?"Correct score":"Enter score"}</button>}
            </div>}
            {mayReviewPool&&!pending&&score&&scoring!==slot.id&&<button type="button" className="es-secondary" onClick={()=>setScoring(slot.id)}>Propose score correction</button>}
            {!pending&&!official?.report&&!official?.held&&(editable&&!!court&&open.started.includes(slot.id)||mayReviewPool)&&picked?.id===slot.id&&<ScoreEditor key={slot.id} names={names} previous={score} publicRevision={!!run.publication?.revision} format={slot.bestOf} gameRules={teamLineGameRules(slot)} busy={busy}
              nextLabel={next?.label} onCancel={()=>setScoring(undefined)} onSave={(outcome,reason,_confirmed,_exception,advance)=>void send(score?"correct-score":"score",{...body(open),match:slot.id,outcome,reason},mayReviewPool?"Correction ready to review.":"Score saved.",async()=>{
                setScoring(undefined);if(advance&&next&&!await next.advance())setQueueMessage("Score saved. The next booking changed or could not be loaded. Close to check the court board.");
              })}/>}
          </li>;
        })}</ol>
        {editable&&Object.keys(open.scores).length===open.slots.length&&(()=>{
          const wins=Object.values(open.scores).filter(score=>outcomeWinner(score)==="a").length;
          const level=wins*2===open.slots.length;
          return <>{level&&<div className="es-fields">
            <p>{open.decider?"Deciding game · "+outcomeText(open.decider):"This tie is level. Play a deciding game and record the score."}</p>
            {scoring==="decider"?<ScoreEditor key="decider" names={[open.teams[0],open.teams[1]]} previous={open.decider} busy={busy} reportOnly
              onCancel={()=>setScoring(undefined)} onSave={(outcome,reason)=>void send("record-decider",{...body(open),outcome,reason},"Deciding score saved.").then(ok=>{if(ok)setScoring(undefined);})}/>:
              <button type="button" className="es-secondary" onClick={()=>setScoring("decider")}>{open.decider?"Correct deciding score":"Record deciding score"}</button>}
          </div>}
          {open.verified?<p>Result verified.</p>:(!level||!!open.decider)&&<button type="button" className="es-primary" disabled={busy} onClick={()=>void send("verify",body(open),"Team tie verified.")}>Verify tie result</button>}</>;
        })()}
      </>}
    </>:<>
      {currentDone&&!run.champion&&run.format!=="round-robin"&&run.phase!=="final"&&run.phase!=="registration"&&(confirm==="advance"?<div className="es-fields">
        <p>All ties in this stage are verified. Review the results before creating the next round.</p>
        <div className="es-reg-actions"><button type="button" className="es-secondary" onClick={()=>setConfirm(undefined)}>Cancel</button>
          <button type="button" className="es-primary" disabled={busy} onClick={()=>void send("advance",{},"Next round created.").then(ok=>{if(ok)setConfirm(undefined);})}>Create {run.phase==="semi"&&run.thirdPlace?"final and third-place playoff":nextTeamRound(run.phase,run.poolCount)}</button></div>
      </div>:<button className="es-primary" type="button" onClick={()=>setConfirm("advance")}>Review next round</button>)}
      <ul className="es-team-list">{current.map(f=><li key={f.id}><h4>{f.teams.join(" vs ")}</h4>{f.stage==="final"&&<p><strong>{f.placement==="third-place"?"Third-place playoff":"Final"}</strong></p>}{poolMatchup(f)&&<p>{poolMatchup(f)}</p>}
        <p>{f.verified?"Verified":f.lineupsLocked?"Lineups locked":"Waiting for lineups"}</p>
        <button type="button" className="es-secondary" onClick={()=>setSelection(f.id)} aria-label={"Open "+f.teams.join(" vs ")}>Open tie</button>
      </li>)}</ul>
      {overview&&onDraw&&<button type="button" className="es-secondary" onClick={onDraw}>View full team draw</button>}
      {!!previous.length&&<details><summary>Previous rounds</summary>
        <ul className="es-team-list">{previous.map(f=><li key={f.id}><button type="button" className="es-secondary" onClick={()=>setSelection(f.id)}>{f.teams.join(" vs ")}</button></li>)}</ul>
      </details>}
      {run.standings&&run.scoring&&<><p>{poolPointsRule(run.scoring)}.</p><CountbackSummary scoring={run.scoring} team/></>}
      {run.standings&&Object.entries(run.standings).map(([pool,standings])=><details className="es-connected-surface es-group-editor-section" key={pool}>
        <summary>{run.poolCount===1?"Standings":"Pool "+pool} <small>{standings.length} teams</small></summary>
        <table className="es-team-standings"><thead><tr><th scope="col">Team</th><th scope="col">Played</th><th scope="col">Won</th><th scope="col">Points</th></tr></thead>
          <tbody>{standings.map(row=><tr key={row.team}><th scope="row">{row.team}</th><td>{row.played}</td><td>{row.wins}</td><td>{row.points}</td></tr>)}</tbody></table>
      </details>)}
      {!overview&&!!slots.length&&<details>
        <summary>Swap team qualifiers</summary>
        <div className="es-fields">
          {(["First position","Second position"] as const).map((label,i)=><label key={label}>{label}
            <select value={swap[i]} onChange={e=>{const value=e.currentTarget.value;setSwap(i===0?[value,swap[1]]:[swap[0],value]);setReviewSwap(false);}}>
              <option value="">Choose a position</option>
              {slots.map(slot=><option key={slot.id} value={slot.id}>{slot.label} · {slot.name??"Pool "+slot.qualifier.pool+" · "+(slot.qualifier.place===1?"Winner":"Runner-up")}</option>)}
            </select>
          </label>)}
          {reviewSwap&&swapReady&&<p role="status">{pair.map((slot,i)=>slot!.label+" receives Pool "+pair[1-i]!.qualifier.pool+
            " "+(pair[1-i]!.qualifier.place===1?"winner":"runner-up")).join(". ")}.</p>}
          {reviewSwap?<button type="button" className="es-primary" disabled={busy||!swapReady}
            onClick={()=>void send("swap-opening-qualifiers",{first:swap[0],second:swap[1],confirmed:true},"Team knockout draw updated.")
              .then(ok=>{if(ok){setSwap(["",""]);setReviewSwap(false);}})}>Save team draw</button>:
            <button type="button" className="es-secondary" disabled={!swapReady||busy} onClick={()=>setReviewSwap(true)}>Review swap</button>}
        </div>
      </details>}
      {!overview&&!!run.bracket?.length&&<DrawLadder label="Team knockout bracket" stackOnMobile matches={run.bracket.map(({fixture,...node})=>({...node,action:fixture&&
        <button type="button" className="es-secondary" onClick={()=>setSelection(fixture)}>Open {node.label.toLowerCase()}</button>}))}/>}
    </>}
    </>}
  </section>;
}

type Send=(action:string,body:Record<string,unknown>,success?:string)=>Promise<boolean>;
function localInput(iso:string){
  const d=new Date(iso);
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
function DeadlineEditor({tie,busy,send}:{tie:BoardFixture;busy:boolean;send:Send}){
  const [value,setValue]=useState(()=>tie.deadline?localInput(tie.deadline):"");
  return <details>
    <summary>{tie.deadline?"Lineup deadline · "+new Date(tie.deadline).toLocaleString():"Set lineup deadline"}</summary>
    <form className="es-fields" onSubmit={e=>{
      e.preventDefault();const date=new Date(value);
      if(Number.isFinite(date.getTime()))void send("set-lineup-deadline",{fixture:tie.id,deadline:date.toISOString()},"Lineup deadline saved.");
    }}>
      <p>Captains can submit until this time. The deadline does not reveal either lineup or lock the tie. You do that separately.</p>
      <label>Lineup deadline (this device’s time)<input type="datetime-local" required value={value} onChange={e=>setValue(e.target.value)}/></label>
      <div className="es-reg-actions"><button className="es-primary" type="submit" disabled={busy||!value}>Save deadline</button>
        {tie.deadline&&<button className="es-secondary" type="button" disabled={busy}
          onClick={()=>void send("set-lineup-deadline",{fixture:tie.id,deadline:null},"Deadline removed. Captains can submit again.")}>Remove deadline</button>}</div>
    </form>
  </details>;
}
function SwapReview({request,team,outgoing,incoming,busy,editable,review}:{
  request:BoardFixture["substitutions"][number];team:string;outgoing:string;incoming:string;
  busy:boolean;editable:boolean;review:(approve:boolean,note:string)=>void;
}){
  const [note,setNote]=useState("");
  return <div className="es-connected-surface es-fields">
    <p><strong>{team} · {request.status==="pending"?"Substitution waiting for review":request.status==="approved"?"Substitution approved":"Substitution declined"}</strong></p>
    <p>{outgoing} out · {incoming} in</p><p>Reason · {request.reason}</p>
    {request.note&&<p>Review note · {request.note}</p>}
    {editable&&request.status==="pending"&&<form className="es-fields" onSubmit={e=>{e.preventDefault();if(note.trim())review(true,note);}}>
      <p>Decide before starting this match. The lineup changes only if you approve.</p>
      <label>Substitution review note<input required value={note} maxLength={240} onChange={e=>setNote(e.target.value)}/></label>
      <div className="es-reg-actions"><button type="submit" className="es-primary" disabled={busy||!note.trim()}>Approve substitution</button>
        <button type="button" className="es-secondary" disabled={busy||!note.trim()} onClick={()=>review(false,note)}>Decline substitution</button></div>
    </form>}
  </div>;
}
