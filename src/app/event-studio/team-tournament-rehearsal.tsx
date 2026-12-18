import { useState } from "react";
import type { View } from "@/lib/events/workspace";
import { fixtureResult, manshiRules, type Rules } from "@/lib/team-events/fixture";
import { advanceTournament, competitionPools, currentStage, defaultTeamFormat, defaultTeamPoolCount, defaultTeamNames, fixtureLocked, teamFormatDetail, knockoutBracket, newTournament, newSeededTournament, practiceSeedOrder, poolNames, pools, pointsPerPoolWin, stageLabels, replaceFixture, simulateStage,
  stageReady, standings, teamFixtureCount, teamFormats, tournamentWinner, nextTeamRound, type TeamPoolCount, type TeamFormat, type Stage, type TournamentFixture } from "@/lib/team-events/tournament";
import {CountbackSummary} from "./pool-scoring-settings";
import DrawLadder from "./draw-ladder";
import PlayerLabel from "./player-label";
import { TeamFixtureWorkspace } from "./team-rehearsal";

const score=(fixture:TournamentFixture)=>{
  const {wins,complete}=fixtureResult(fixture.state);
  return complete?wins.a+"–"+wins.b+(fixture.state.verified?" · Verified":" · Awaiting verification"):"";
};

export default function TeamTournamentRehearsal({rules,format=defaultTeamFormat,names,poolCount=defaultTeamPoolCount(format),scoring,thirdPlace=false,view,onView,onExit}:{rules?:Rules;format?:TeamFormat;names?:string[];poolCount?:TeamPoolCount;thirdPlace?:boolean;scoring?:import("@/lib/tournaments/league").LeagueScoring;view:View;onView:(v:View)=>void;onExit:()=>void}) {
  const [event,setEvent]=useState(()=>!names||(poolCount===defaultTeamPoolCount(format)&&names.length===6&&names.every((name,i)=>name===defaultTeamNames[i]))?
    {...newTournament(pools,rules,format,thirdPlace),...(scoring?{scoring}:{})}:newSeededTournament(practiceSeedOrder(names,rules??manshiRules()),rules??manshiRules(),format,poolCount,scoring,thirdPlace));
  const [selected,setSelected]=useState<string>();
  const [notice,setNotice]=useState("");
  const stage=currentStage(event), winner=tournamentWinner(event), finished=!!winner||!!event.groupedRoundRobin&&stageReady(event,"pool");
  const roundRobin=format==="round-robin", groupKeys=competitionPools(format,event), title=teamFormats[format];
  const count=names?.length??6;
  const nextLabel=stage==="semi"&&event.thirdPlace?"final and third-place playoff":nextTeamRound(stage,poolCount);
  const played=event.fixtures.filter(f=>f.state.verified).length;
  const opened=event.fixtures.find(f=>f.id===selected);

  function open(f:TournamentFixture,from:View) {
    setSelected(f.id);
    onView(fixtureLocked(event,f)||f.state.verified?"results":from==="courts"?"courts":"home");
  }
  function simulate(){
    const next=simulateStage(event), added=next.fixtures.filter(f=>f.state.verified).length-played;
    setEvent(next);
    setNotice(added?added+" rehearsal "+(added===1?"fixture":"fixtures")+" verified.":"No new fixtures were verified. Open a fixture to check lineups and courts.");
    if(tournamentWinner(next))onView("results");
  }
  function nextStage(){
    const next=advanceTournament(event);
    if(next===event)return;
    setEvent(next);
    setNotice(stage==="pool"?"The top two teams per pool advanced. Pool results are locked.":"Winners advanced to the "+nextLabel+". Results from the previous round are locked.");
    onView("draw");
  }

  if(opened)return <TeamFixtureWorkspace key={opened.id} fixtureLabel={title+" · "+opened.label} state={opened.state}
    readOnly={fixtureLocked(event,opened)} onChange={state=>setEvent(current=>replaceFixture(current,opened.id,state))}
    view={view} onView={onView} onExit={()=>{setSelected(undefined);onView("draw");}}/>;

  const stageActions=<div className="es-reg-actions">
    {!stageReady(event,stage)&&<button type="button" className="es-primary" onClick={simulate}>{roundRobin?"Simulate round robin":"Simulate "+stageLabels[stage].toLowerCase()}</button>}
    {!roundRobin&&stage!=="final"&&stageReady(event,stage)&&<button type="button" className="es-primary" onClick={nextStage}>{"Create "+nextLabel}</button>}
    {finished&&view!=="results"&&<button type="button" className="es-primary" onClick={()=>onView("results")}>View results</button>}
  </div>;
  function card(f:TournamentFixture){
    const isLocked=fixtureLocked(event,f),result=score(f);
    return <li key={f.id}>
      <h3>{f.state.sides.a.name} vs {f.state.sides.b.name}</h3>
      <p>{f.label}{result?" · "+result:" · Not completed"}</p>
      <button type="button" className="es-secondary" onClick={()=>open(f,view)}>{isLocked?"View ":"Open "}{f.state.sides.a.name} vs {f.state.sides.b.name}</button>
    </li>;
  }

  return <section className="es-team" aria-label="Team tournament rehearsal">
    <header className="es-team-head">
      <div><p className="es-kicker">Team event rehearsal</p><h1>{title}</h1><p>{count} teams · {teamFormatDetail(format,count,poolCount)}</p></div>
      <button className="es-secondary" type="button" onClick={onExit}>Division rehearsal</button>
    </header>
    <p className="es-team-result" role="status"><strong>{winner?winner.name+" wins the tournament":roundRobin?title:stageLabels[stage]}</strong><span>{played} of {teamFixtureCount(format,count,poolCount,thirdPlace)} fixtures verified · Fictional rosters</span></p>
    {notice&&<p className="es-message es-team-notice" role="status">{notice}</p>}
    {view==="home"&&<section className="es-connected-surface">
      <h2>Run the team tournament</h2>
      <p>{teamFormatDetail(format,count,poolCount)}</p>
      <p>Each fixture has {event.rules?.slots.length??5} matches. Play one by hand or simulate a stage with fictional rosters. This cannot change your event, entries or published results.</p>
      <div className="es-reg-actions"><button type="button" className="es-primary" onClick={()=>onView("draw")}>Open tournament draw</button></div>
    </section>}
    {view==="entries"&&<section aria-label="Tournament rosters">
      <h2>Practice teams</h2><p>Rosters are fictional. To build or edit a lineup, open that fixture and choose Players.</p>
      <div className="es-team-grid">{(format==="pools-knockout"?groupKeys:poolNames).map(pool=><section className="es-connected-surface" key={pool}>
        <h3>{format==="pools-knockout"?"Pool "+pool:"Practice teams "+pool}</h3>{event.groups[pool]?.map(team=><details key={team.name}><summary>{team.name} · {team.players.length} players</summary>
          <ul>{team.players.map(player=><li key={player.id}><PlayerLabel name={player.name}/> <small>{player.age}</small></li>)}</ul>
        </details>)}
      </section>)}</div>
      <div className="es-reg-actions"><button type="button" className="es-primary" onClick={()=>onView("draw")}>Open tournament draw</button></div>
    </section>}
    {(view==="draw"||view==="groups")&&<section aria-label="Team tournament draw">
      <h2>Tournament draw</h2>
      {groupKeys.length>0&&<p>Only verified fixtures count. A tie win earns {scoring?.win??pointsPerPoolWin} points and a loss earns {scoring?.loss??0}.</p>}
      {scoring?.countback?<CountbackSummary scoring={scoring} team/>:groupKeys.length>0&&<p>Tied teams are ordered by match-line difference, then point difference, then rehearsal seed.</p>}
      {stageActions}
      <div className="es-team-grid">{groupKeys.map(pool=><section className="es-connected-surface" key={pool}>
        <h3>{roundRobin&&!event.groupedRoundRobin?"Standings":"Pool "+pool}</h3>
        <table className="es-team-standings" aria-label={roundRobin&&!event.groupedRoundRobin?"Round robin standings":"Pool "+pool+" standings"}>
          <thead><tr><th scope="col">Team</th><th scope="col"><abbr title="Played">P</abbr></th><th scope="col"><abbr title="Won">W</abbr></th><th scope="col" aria-label="Points earned"><abbr title="Points earned">Pts</abbr></th>
            <th scope="col"><abbr title="Match difference">MD</abbr></th><th scope="col"><abbr title="Point difference">PD</abbr></th></tr></thead>
          <tbody>{standings(event,pool).map((row,index)=><tr key={row.team.name}>
            <th scope="row">{row.team.name} <small>Seed {row.seed}</small>{!roundRobin&&stageReady(event,"pool")&&index<2&&<span className="es-team-qualifier">Qualified</span>}</th>
            <td>{row.played}</td><td>{row.wins}</td><td><strong>{row.points}</strong></td><td>{row.matchDiff}</td><td>{row.pointDiff}</td>
          </tr>)}</tbody>
        </table>
        <ol className="es-team-list">{event.fixtures.filter(f=>f.pool===pool).map(card)}</ol>
      </section>)}</div>
      {!roundRobin&&<DrawLadder label="Knockout bracket" stackOnMobile matches={knockoutBracket(event).map(({fixture,...node})=>({...node,action:fixture&&
        <button type="button" className="es-secondary" onClick={()=>open(fixture,view)}>
          {fixtureLocked(event,fixture)||fixture.state.verified?"View ":"Open "}{fixture.state.sides.a.name} vs {fixture.state.sides.b.name}
        </button>}))}/>}
    </section>}
    {view==="courts"&&<section aria-label="Tournament courts">
      <h2>Courts and scoring</h2><p>Rehearse one fixture at a time. Court assignments are local to each fixture, not a tournament-wide timetable.</p>
      {stageActions}
      <ol className="es-team-list">{event.fixtures.filter(f=>f.stage===stage).map(card)}</ol>
    </section>}
    {view==="results"&&<section aria-label="Tournament results">
      <h2>Tournament results</h2>
      <p>{winner?<><strong>{winner.name} wins the tournament.</strong> Tournament verified in rehearsal. Nothing was published.</>:<>{event.groupedRoundRobin?(finished?"All pool standings are verified.":"Finish the pool fixtures to verify the standings."):roundRobin?"The winner appears here after all round-robin fixtures are verified.":event.thirdPlace?"Complete and verify the final and the third-place playoff.":"Champion appears here after the final is verified."}</>}</p>
      <ol className="es-team-list">{event.fixtures.filter(f=>f.state.verified).map(card)}</ol>
      {!finished&&<div className="es-reg-actions"><button type="button" className="es-primary" onClick={()=>onView("draw")}>Back to draw</button></div>}
    </section>}
  </section>;
}
