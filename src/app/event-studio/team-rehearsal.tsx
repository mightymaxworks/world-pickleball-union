import { useState } from "react";
import type { View } from "@/lib/events/workspace";
import { clock } from "@/lib/rehearsal/schedule";
import { outcomeText, outcomeWinner } from "@/lib/tournaments/round-robin";
import { assignCourts, categories, fixtureResult, lineupCandidates, lineupIssues, lockLineups, newFixture, playerName, recordDecider, rulesIssue, saveScore, seats, shiftFixtureCourts, simulateFixture,
  slotName, startMatch, submitLineup, substitute, suggestLineup, teams, verifyFixture, winningPlayers,
  type FixtureState, type Lineup, type MatchSlot, type Rules, type Team } from "@/lib/team-events/fixture";
import PlayerLabel from "./player-label";
import ScoreEditor from "./score-editor";
import WorkspacePanel from "./workspace-panel";
import CourtTimeline from "./court-timeline";
import CourtDelayPanel from "./court-delay-panel";

type Panel = {type:"rules"} | {type:"decider"} | {type:"lineup";team:Team;slot?:string} | {type:"score";slot:MatchSlot};
const slotTime = (slot:FixtureState["courts"][string]) => "Court "+slot.court+" · "+clock(slot.start);
const seatLabel=(slot:MatchSlot,i:number)=>slot.category==="mixed-doubles"?(i===0?"Men’s position":"Women’s position"):"Player "+(i+1);
const names = (state:FixtureState,team:Team,id:string) => (state.submitted[team]?.[id]??[]).map(p=>playerName(state,team,p)).join(" / ");

function ScoredMatch({state,id}:{state:FixtureState;id:string}){
  const outcome=state.scores[id], side=outcomeWinner(outcome);
  const players=winningPlayers(state,id);
  return <div className="es-team-match-result">
    <div><strong>{state.sides[side].name} won</strong><span> · {outcomeText(outcome)}</span></div>
    {players.length>0?<div className="es-team-winning-players">
      <span>{players.length===1?"Winning player":"Winning pair"}</span>
      <PlayerLabel name={players.map(p=>p.name).join(" / ")} players={players}/>
    </div>:outcome.kind==="walkover"&&<small>No match played</small>}
  </div>;
}

export default function TeamRehearsal({rules,view,onView,onExit}:{rules?:Rules;view:View;onView:(v:View)=>void;onExit:()=>void}){
  const [state,setState]=useState(()=>newFixture(rules));
  return <TeamFixtureWorkspace state={state} onChange={setState} view={view} onView={onView} onExit={onExit}/>;
}

export function TeamFixtureWorkspace({state,onChange,view,onView,onExit,fixtureLabel,readOnly=false,practiceOnly=false}:{
  state:FixtureState; onChange:(s:FixtureState)=>void; view:View; onView:(v:View)=>void; onExit:()=>void; fixtureLabel?:string; readOnly?:boolean; practiceOnly?:boolean;
}){
  const teamName={a:state.sides.a.name,b:state.sides.b.name};
  const [panel,setPanel]=useState<Panel>();
  const [notice,setNotice]=useState("");
  const [timeline,setTimeline]=useState(true);
  const [delayFor,setDelayFor]=useState<string>();
  const anchor=delayFor&&state.courts[delayFor];
  function delayReview(id:string,minutes:number){
    const shift=shiftFixtureCourts(state,id,minutes);
    if(!shift.ok)return {error:shift.error};
    const changes=shift.changes.map(id=>({id,label:slotName(state.rules.slots.find(s=>s.id===id)!),
      before:clock(state.courts[id].start),after:clock(shift.courts[id].start)}));
    return {value:{changes,receipt:JSON.stringify(changes)},courts:shift.courts};
  }
  const result=fixtureResult(state), submitted=teams.filter(t=>state.submitted[t]).length;
  const scheduled=Object.keys(state.courts).length;
  function apply(next:FixtureState|undefined,message:string) {
    if(!next||readOnly) return false;
    onChange(next);setPanel(undefined);setNotice(message);return true;
  }
  function simulate(){
    const next=simulateFixture(state);
    const count=fixtureResult(next).played-result.played;
    apply(next,count?count+" practice "+(count===1?"score":"scores")+" recorded.":"No scheduled matches were ready to simulate.");
  }
  const status=state.verified?"Verified in rehearsal":result.complete?"Ready to verify":result.clinched?teamName[result.clinched]+" clinched · "+(result.total-result.played)+" still to play":
    scheduled?result.played+" of "+result.total+" scored":state.locked?"Lineups locked":submitted+" of 2 lineups submitted";
  return <section className="es-team" aria-label="Team event rehearsal">
    {!practiceOnly&&<header className="es-team-head">
      <div><p className="es-kicker">Team event rehearsal</p><h1>{teamName.a} vs {teamName.b}</h1><p>{fixtureLabel??"Single-fixture rehearsal"} · {result.total} matches · Fictional rosters</p></div>
      {!practiceOnly&&<button className="es-secondary" type="button" onClick={onExit}>{fixtureLabel?"Back to tournament":"Division rehearsal"}</button>}
    </header>}
    {!practiceOnly&&<p className="es-team-result" role="status"><strong>{teamName.a} {result.wins.a}–{result.wins.b} {teamName.b}</strong><span>{status}</span></p>}
    {notice&&<p className="es-message es-team-notice" role="status">{notice}</p>}
    {view==="home"&&<div className="es-connected-surface">
      <h2>Run the team fixture</h2>{!fixtureLabel&&<p>Rehearse one meeting between two teams. This doesn’t run a pool or knockout tournament.</p>}<p>Practise both captain roles on this device. No accounts, invitations or live results are created.</p>
      <dl className="es-team-rules"><div><dt>Roster per team</dt><dd>{state.rules.minRoster}–{state.rules.maxRoster} players</dd></div>
        <div><dt>Appearances</dt><dd>{state.rules.maxAppearances===0?"No limit":state.rules.maxAppearances===1?"No repeats":state.rules.maxAppearances+" matches per player"}</dd></div>
        <div><dt>Minimum rest</dt><dd>{state.rules.rest} minutes</dd></div></dl>
      <div className="es-reg-actions">
        <button className="es-primary" onClick={()=>onView(state.verified||result.complete?"results":state.locked?"courts":submitted===2?"draw":"entries")}>
          {state.verified||result.complete?"View results":state.locked?"Open courts":submitted===2?"Review draw":"Open players"}
        </button>
        {!fixtureLabel&&!submitted&&<button className="es-secondary" onClick={()=>setPanel({type:"rules"})}>Edit fixture rules</button>}
      </div>
    </div>}
    {view==="entries"&&<section aria-label="Team rosters">
      <h2>Rosters and lineups</h2><p>Choose who is on each practice roster. In the captain view, fill the slots or load a valid sample lineup.</p>
      <div className="es-team-grid">{teams.map(team=><section className="es-connected-surface" key={team}>
        <h3>{teamName[team]}</h3><p>{state.roster[team].length} on roster · {state.locked?"Lineup locked":state.submitted[team]?"Lineup submitted":"Lineup needed"}</p>
        <details><summary>View roster</summary><fieldset className="es-team-roster" disabled={state.locked||!!state.submitted[team]}>
          <legend>{teamName[team]} practice roster</legend>{state.sides[team].players.map(player=><label key={player.id}>
            <input type="checkbox" checked={state.roster[team].includes(player.id)} onChange={e=>{
              const roster=e.target.checked?[...state.roster[team],player.id]:state.roster[team].filter(p=>p!==player.id);
              onChange({...state,roster:{...state.roster,[team]:roster}});
            }}/><PlayerLabel name={player.name}/> <small>{player.age} · {player.gender==="men"?"Man":"Woman"}</small>
          </label>)}
        </fieldset></details>
        {!state.locked&&<button className="es-secondary" onClick={()=>setPanel({type:"lineup",team})}>{state.submitted[team]?"Edit ":"Build "}{teamName[team]} lineup</button>}
      </section>)}</div>
      {submitted===2&&!state.locked&&<button className="es-primary" onClick={()=>onView("draw")}>Review draw</button>}
    </section>}
    {(view==="draw"||view==="groups")&&<section aria-label="Team fixture draw">
      <h2>Fixture draw</h2>
      {!fixtureLabel&&<p>This draw shows the lineup for one fixture. It isn’t a tournament bracket.</p>}
      <p>{state.locked?"Lineups are locked. An organiser can substitute before a match starts.":submitted===2?"Both captains have submitted. Lock to reveal the lineups.":"Submit both lineups in Players to reveal them here."}</p>
      <div className="es-reg-actions">{!state.locked&&(submitted===2?<button className="es-primary" onClick={()=>apply(lockLineups(state),"Lineups locked and revealed.")}>Lock and reveal lineups</button>:
        <button className="es-primary" onClick={()=>onView("entries")}>Open players</button>)}{state.locked&&<button className="es-primary" onClick={()=>onView("courts")}>Open courts</button>}</div>
      <ol className="es-team-list">{state.rules.slots.map(slot=><li key={slot.id}>
        <h3>{slotName(slot)}</h3>
        {state.locked&&<div className="es-team-grid">{teams.map(t=><div key={t}>
          <strong>{teamName[t]}</strong><PlayerLabel name={names(state,t,slot.id)}/>
          {!state.started.includes(slot.id)&&<button className="es-secondary" onClick={()=>setPanel({type:"lineup",team:t,slot:slot.id})}>Substitute for {teamName[t]}</button>}
        </div>)}</div>}
      </li>)}</ol>
    </section>}
    {view==="courts"&&<section aria-label="Team courts">
      {!practiceOnly&&<h2>Courts and scoring</h2>}
      {!state.locked?<><p>Lock both lineups in Draw before assigning courts.</p><button className="es-primary" onClick={()=>onView("draw")}>Open draw</button></>:<>
        <div className="es-reg-actions">{!practiceOnly&&!readOnly&&<button className={scheduled?"es-secondary":"es-primary"} onClick={()=>{
          const plan=assignCourts(state);
          apply({...state,courts:plan.courts},plan.unplaced.length?plan.unplaced.length+" matches need more court time.":result.total+" matches assigned without court or player clashes.");
        }}>{scheduled?"Recalculate upcoming courts":"Assign courts"}</button>}
        {!practiceOnly&&scheduled>0&&<button type="button" className="es-secondary" aria-pressed={timeline} onClick={()=>setTimeline(v=>!v)}>{timeline?"Match list":"Court timeline"}</button>}
        {!practiceOnly&&!readOnly&&scheduled>0&&!result.complete&&<button className="es-secondary" onClick={simulate}>Simulate remaining scheduled matches</button>}
        {!practiceOnly&&result.complete&&<button className="es-primary" onClick={()=>onView("results")}>Review results</button>}</div>
        {timeline?<CourtTimeline items={state.rules.slots.flatMap(match=>{
          const court=state.courts[match.id];
          return court?[{id:match.id,time:clock(court.start),court:"Court "+court.court,title:slotName(match),
            state:state.scores[match.id]?"Finished":state.started.includes(match.id)?"In play":"Upcoming",
            delay:!readOnly&&!state.started.includes(match.id)&&!state.scores[match.id]?()=>setDelayFor(match.id):undefined,
            action:practiceOnly||readOnly?undefined:state.scores[match.id]?<ScoredMatch state={state} id={match.id}/>:
              state.started.includes(match.id)?<button className="es-primary" onClick={()=>setPanel({type:"score",slot:match})}>Enter score</button>:
              <button className="es-secondary" onClick={()=>{if(!apply(startMatch(state,match.id),slotName(match)+" is in play."))setNotice("That court or player is still in use. Finish the active match first.");}}>Start match</button>}]:[];
        })}/>:
        <ol className="es-team-list">{[...state.rules.slots].sort((a,b)=>(state.courts[a.id]?.start??Infinity)-(state.courts[b.id]?.start??Infinity)||(state.courts[a.id]?.court??0)-(state.courts[b.id]?.court??0)).map(slot=>{
          const outcome=state.scores[slot.id],court=state.courts[slot.id], started=state.started.includes(slot.id);
          return <li key={slot.id} aria-label={slotName(slot)}>
            <h3>{slotName(slot)}</h3><p>{court?slotTime(court):"Unassigned"}{started&&!outcome?" · In play":""}</p>
            <div className="es-team-grid">{teams.map(t=><PlayerLabel key={t} name={names(state,t,slot.id)}/>)}</div>
            {outcome?<ScoredMatch state={state} id={slot.id}/>:court&&(started?
              <button className="es-primary" onClick={()=>setPanel({type:"score",slot})}>Enter score</button>:
              <button className="es-secondary" onClick={()=>{if(!apply(startMatch(state,slot.id),slotName(slot)+" is in play."))setNotice("That court or player is still in use. Finish the active match first.");}}>Start match</button>)}
          </li>;
        })}</ol>}
        {delayFor&&anchor&&<CourtDelayPanel court={"Court "+anchor.court} time={clock(anchor.start)} practice
          scope="This checks the selected match and later matches in this fixture on this court. Nothing goes live."
          onClose={()=>setDelayFor(undefined)}
          preview={async minutes=>delayReview(delayFor,minutes)}
          confirm={async(minutes,review)=>{
            const next=delayReview(delayFor,minutes);
            if("error" in next||next.value.receipt!==review.receipt)
              return {error:"The rehearsal changed. Preview the delay again.",stale:true};
            apply({...state,courts:next.courts},"Rehearsal delay confirmed. "+next.value.changes.length+" "+(next.value.changes.length===1?"match":"matches")+" moved.");
            return {value:undefined};
          }}/>}
      </>}
    </section>}
    {view==="results"&&<section aria-label="Team results">
      <h2>Fixture results</h2>{readOnly&&<p>Scores are locked because the next stage was created.</p>}
      {!result.complete?<p>Record all {result.total} scores before verifying this rehearsal fixture.</p>:!result.clinched?<p>The match lines are tied. Record a deciding game before you verify.</p>:
        <p><strong>{teamName[result.clinched]} wins the fixture.</strong> {state.verified?"Verified in this rehearsal only.":"Check the scores, then verify."}</p>}
      {state.decider&&<p>Deciding game · {outcomeText(state.decider)}</p>}
      <div className="es-reg-actions">{!readOnly&&result.complete&&result.wins.a===result.wins.b&&
        <button className={state.decider?"es-secondary":"es-primary"} onClick={()=>setPanel({type:"decider"})}>{state.decider?"Correct deciding score":"Enter deciding score"}</button>}
        {!result.complete&&<button className="es-secondary" onClick={()=>onView("courts")}>Open courts</button>}
        {result.complete&&result.clinched&&!state.verified&&<button className="es-primary" onClick={()=>apply(verifyFixture(state),"Fixture verified in rehearsal. Nothing was published.")}>Verify rehearsal result</button>}</div>
      <ol className="es-team-list">{state.rules.slots.map(slot=>{
        const score=state.scores[slot.id];
        return <li key={slot.id} aria-label={slotName(slot)}><h3>{slotName(slot)}</h3>
          {score?<><ScoredMatch state={state} id={slot.id}/>
            {!readOnly&&<button className="es-secondary" onClick={()=>setPanel({type:"score",slot})}>Correct score</button>}</>:<p>No score</p>}</li>;
      })}</ol>
      {!!state.log.length&&<details><summary>Change history</summary><ul>{state.log.map((item,i)=><li key={i}>{item}</li>)}</ul></details>}
    </section>}
    {panel?.type==="rules"&&<WorkspacePanel title="Edit fixture rules" onClose={()=>setPanel(undefined)}>
      <RuleEditor initial={state.rules} save={rules=>apply({...newFixture(rules),roster:state.roster},"Fixture rules updated.")}/>
    </WorkspacePanel>}
    {panel?.type==="lineup"&&<WorkspacePanel title={panel.slot?"Substitute for "+teamName[panel.team]:teamName[panel.team]+" captain lineup"} onClose={()=>setPanel(undefined)}>
      <LineupEditor state={state} team={panel.team} onlySlot={panel.slot} save={(lineup,reason)=>{
        const t=panel.team,s=panel.slot;
        return apply(s?substitute(state,t,s,lineup,reason):submitLineup(state,t,lineup),s?"Substitution recorded. Any affected upcoming court assignments were recalculated.":teamName[t]+" lineup submitted.");
      }}/>
    </WorkspacePanel>}
    {panel?.type==="decider"&&<WorkspacePanel title="Deciding game" onClose={()=>setPanel(undefined)}>
      <p>Record the final game score. Rotation and court allocation for a shoot-off are separate.</p>
      <ScoreEditor names={[teamName.a,teamName.b]} previous={state.decider} busy={false} reportOnly
        onCancel={()=>setPanel(undefined)} onSave={(score,reason)=>{
          if(score.kind!=="score"){setNotice("Enter the deciding game score, not a walkover.");return;}
          apply(recordDecider(state,score,reason),"Deciding score saved. Check the result before verifying.");
        }}/>
    </WorkspacePanel>}
    {panel?.type==="score"&&<WorkspacePanel title={(state.scores[panel.slot.id]?"Correct score":"Enter score")+" · "+slotName(panel.slot)} onClose={()=>setPanel(undefined)}>
      <ScoreEditor names={[names(state,"a",panel.slot.id),names(state,"b",panel.slot.id)]} previous={state.scores[panel.slot.id]} format={panel.slot.bestOf} busy={false}
        onCancel={()=>setPanel(undefined)} onSave={(score,reason)=>apply(saveScore(state,panel.slot.id,score,reason),reason?"Correction saved. Verify the revised fixture again when complete.":"Practice score recorded.")}/>
    </WorkspacePanel>}
  </section>;
}

function RuleEditor({initial,save}:{initial:Rules;save:(rules:Rules)=>void}){
  const [rules,setRules]=useState(initial);
  const [error,setError]=useState("");
  const update=(id:string,change:Partial<MatchSlot>)=>setRules({...rules,slots:rules.slots.map(s=>s.id===id?{...s,...change}:s)});
  return <form className="es-fields" onSubmit={e=>{e.preventDefault();const error=rulesIssue(rules);if(error)setError(error);else save(rules);}}>
    <p>Both teams play every slot. This rehearsal uses the most match wins to decide an outright winner.</p>
    <div className="es-team-grid">
      <label>Minimum roster<input type="number" required min="1" max="12" value={rules.minRoster} onChange={e=>setRules({...rules,minRoster:e.target.valueAsNumber})}/></label>
      <label>Maximum roster<input type="number" required min="1" max="12" value={rules.maxRoster} onChange={e=>setRules({...rules,maxRoster:e.target.valueAsNumber})}/></label>
      <label>Appearances per player (0 = no limit)<input type="number" required min="0" max="30" value={rules.maxAppearances} onChange={e=>setRules({...rules,maxAppearances:e.target.valueAsNumber})}/></label>
      <label>Courts<input type="number" required min="1" max="12" value={rules.courtCount} onChange={e=>setRules({...rules,courtCount:e.target.valueAsNumber})}/></label>
      <label>Rest minutes<input type="number" required min="0" max="60" value={rules.rest} onChange={e=>setRules({...rules,rest:e.target.valueAsNumber})}/></label>
    </div>
    {rules.slots.map((slot,i)=><fieldset key={slot.id} className="es-fields es-setup-fields"><legend>Match slot {i+1}</legend>
      <label>Match type<select value={slot.category} onChange={e=>update(slot.id,{category:e.target.value as MatchSlot["category"]})}>
        {Object.entries(categories).map(([value,name])=><option value={value} key={value}>{name}</option>)}</select></label>
      {slot.category==="any-doubles"&&<small>Any two eligible players, regardless of gender composition.</small>}
      <div className="es-team-grid"><label>Minimum age (0 = all ages)<input type="number" required min="0" max="99" value={slot.minAge} onChange={e=>update(slot.id,{minAge:e.target.valueAsNumber})}/></label>
      <label>Scoring<select value={slot.bestOf} onChange={e=>update(slot.id,{bestOf:e.target.value==="3"?3:1})}><option value={1}>One game to 11</option><option value={3}>Best of three games</option></select></label></div>
      <div className="es-reg-actions">
        {i>0&&<button className="es-secondary" type="button" onClick={()=>{const slots=[...rules.slots];[slots[i-1],slots[i]]=[slots[i],slots[i-1]];setRules({...rules,slots});}}>Move earlier</button>}
        {rules.slots.length<30&&<button className="es-secondary" type="button" onClick={()=>setRules({...rules,slots:[...rules.slots.slice(0,i+1),{...slot,id:crypto.randomUUID()},...rules.slots.slice(i+1)]})}>Duplicate</button>}
        {rules.slots.length>3&&<button className="es-secondary" type="button" onClick={()=>setRules({...rules,slots:rules.slots.filter(s=>s.id!==slot.id)})}>Remove slot</button>}
      </div>
    </fieldset>)}
    {error&&<p role="alert" className="es-error">{error}</p>}
    <div className="es-reg-actions">{rules.slots.length<30&&<button className="es-secondary" type="button" onClick={()=>setRules({...rules,slots:[...rules.slots,{id:crypto.randomUUID(),category:"any-doubles",minAge:19,bestOf:1}]})}>Add match slot</button>}
      <button className="es-primary" type="submit">Save fixture rules</button></div>
  </form>;
}
function LineupEditor({state,team,onlySlot,save}:{state:FixtureState;team:Team;onlySlot?:string;save:(lineup:Lineup,reason:string)=>boolean}){
  const [lineup,setLineup]=useState<Lineup>(state.submitted[team]??{});
  const [reason,setReason]=useState("");
  const [errors,setErrors]=useState<string[]>([]);
  return <form className="es-fields" onSubmit={e=>{
    e.preventDefault();
    const issues=lineupIssues(state,team,lineup);
    if(issues.length)setErrors(issues);
    else if(!save(lineup,reason))setErrors([onlySlot?"Choose a different eligible player or pair and enter a reason. Started matches can’t change.":"This lineup can’t be submitted. Check fixture rules."]);
  }}>
    {onlySlot?<p>Update only this match. The original lineup and reason are kept in Change history.</p>:
      <><p>Only this team’s lineup is shown. Both lineups are revealed together in Draw. Each dropdown lists only players who meet that position’s age and gender rules.</p>
      <button className="es-secondary" type="button" onClick={()=>{
        const suggestion=suggestLineup(state,team);
        if(suggestion){setLineup(suggestion);setErrors([]);}else setErrors(["No sample lineup fit these rules. Check roster size, eligibility and appearance limits."]);
      }}>Fill sample lineup</button></>}
    {state.rules.slots.filter(s=>!onlySlot||s.id===onlySlot).map(slot=><fieldset className="es-fields es-setup-fields" key={slot.id}><legend>{slotName(slot)}</legend>
      <div className="es-team-grid">{Array.from({length:seats(slot)},(_,i)=>{
        const candidates=lineupCandidates(state,team,slot,i);
        return <label key={i}>{seatLabel(slot,i)}
          <select aria-label={seatLabel(slot,i)} value={lineup[slot.id]?.[i]??0} disabled={!candidates.length} onChange={e=>{
            const ids=Array.from({length:seats(slot)},(_,index)=>lineup[slot.id]?.[index]??0);ids[i]=Number(e.target.value);
            setLineup({...lineup,[slot.id]:ids});setErrors([]);
          }}><option value={0}>{candidates.length?"Choose player":"No eligible roster players"}</option>{candidates.map(p=>
            <option key={p.id} value={p.id}>{p.name} · {p.age}</option>)}</select>
        </label>;
      })}</div>
    </fieldset>)}
    {onlySlot&&<label>Substitution reason<input required maxLength={200} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
    {!!errors.length&&<ul className="es-error" role="alert">{errors.map((error,i)=><li key={i}>{error}</li>)}</ul>}
    <button className="es-primary" type="submit">{onlySlot?"Save substitution":"Submit "+state.sides[team].name+" lineup"}</button>
  </form>;
}
