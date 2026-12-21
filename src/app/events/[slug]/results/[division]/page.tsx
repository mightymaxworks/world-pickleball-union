import {CountbackSummary} from "@/app/event-studio/pool-scoring-settings";
import {poolPointsRule} from "@/lib/tournaments/league";
import { publicTeamResult } from "@/lib/team-events/public-results-service";
import { stageLabels,teamFormats } from "@/lib/team-events/tournament";
import { gameRuleLabel } from "@/lib/events/starting-score";
import { matchReference } from "@/lib/tournaments/match-reference";
import { outcomeText, outcomeWinner } from "@/lib/tournaments/round-robin";
import DrawLadder from "../../../../event-studio/draw-ladder";
import { buildMatchLadder } from "../../../../event-studio/match-ladder";
import MatchWinner from "../../../../event-studio/match-winner";
import ResultPodium from "../../../../event-studio/result-podium";
import VerifiedResultShare from "../../../../event-studio/verified-result-share";
import {instanceName} from "../../../../event-studio/studio-brand";
import {individualPodium,teamPodium,type PodiumEntry} from "@/lib/tournaments/result-podium";
import PlayerLabel from "../../../../event-studio/player-label";
import "../../../../event-studio/connected.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { displayDate, isEventId, isEventSlug } from "@/lib/events/model";
import {publishedPortraits} from "@/lib/passport/public-portrait-service";
import {publicRotationResult} from "@/lib/tournaments/rotation-publication";
import { publicResultFor } from "@/lib/tournaments/service";
import RunStandings from "../../../../event-studio/run-standings";
import "../../../../event-studio/studio.css";

export const dynamic="force-dynamic";
export async function generateMetadata({params}:{params:Promise<{slug:string;division:string}>}):Promise<Metadata>{
  const {slug,division}=await params;
  const team=isEventSlug(slug)&&isEventId(division)?await publicTeamResult(slug,division):undefined;
  const rotation=isEventSlug(slug)&&isEventId(division)?await publicRotationResult(slug,division):undefined;
  return {title:"Tournament results | WPU",...(team||rotation?{robots:{index:false,follow:false}}:{})};
}

export default async function ResultsPage({params}:{params:Promise<{slug:string;division:string}>}) {
  const {slug,division}=await params;
  if(!isEventSlug(slug)||!isEventId(division))notFound();
  const team=await publicTeamResult(slug,division);
  const sharePath="/events/"+slug+"/results/"+division;
  const brand=instanceName()||"World Pickleball Union";
  if(team)return <main className="es">
    <header className="es-header"><Link href={"/events/"+slug}>← Back to event</Link></header>
    <div className="es-shell es-run-results">
      <header className="es-reg-head"><p className="es-kicker">Organiser-verified test results</p><h1>{team.result.name}</h1>
        <p>{team.title} · {displayDate(team.result.eventDate)} · {teamFormats[team.result.format]}</p></header>
      <ResultPodium team entries={teamPodium(team.result)} division={team.result.name}/>
      <VerifiedResultShare path={sharePath} facts={{brand,event:team.title,division:team.result.name,date:displayDate(team.result.eventDate),team:true,entries:teamPodium(team.result).map(({place,name})=>({place,name}))}}/>
      {team.result.standings.length>0&&<details className="es-run-card"><summary>View standings</summary>
        {team.result.scoring&&<><p>{poolPointsRule(team.result.scoring)}.</p><CountbackSummary scoring={team.result.scoring} team/></>}
        {team.result.standings.map(pool=><div key={pool.pool}><h3>{team.result.format==="round-robin"&&team.result.standings.length===1?"Round robin":"Pool "+pool.pool}</h3>
          <table className="es-team-standings"><thead><tr><th scope="col">Team</th><th scope="col">Played</th><th scope="col">Won</th><th scope="col">Points</th></tr></thead>
            <tbody>{pool.rows.map(row=><tr key={row.team}><th scope="row">{row.team}</th><td>{row.played}</td><td>{row.wins}</td><td>{row.points}</td></tr>)}</tbody>
          </table></div>)}
      </details>}
      <section className="es-run-card"><h2>Team ties</h2>
        {team.result.ties.map(tie=><details key={tie.id}><summary>{tie.placement==="third-place"?"Third-place playoff":stageLabels[tie.stage]} · {tie.teams.join(" vs ")} · {tie.wins.a}–{tie.wins.b}</summary>
          <p>Winner · {tie.teams[tie.winner==="a"?0:1]}</p>
          <ul>{tie.matches.map(m=><li key={m.id}>{m.label} · {matchReference(slug,division,tie.id+"/"+m.id)} · {outcomeText(m.outcome)} · {tie.teams[outcomeWinner(m.outcome)==="a"?0:1]}</li>)}</ul>
          {tie.decider&&<p>Deciding game · {outcomeText(tie.decider)}</p>}
        </details>)}
      </section>
      <p className="es-comp-help">This test result does not award WPU ranking points.</p>
    </div>
  </main>;
  const rotation=await publicRotationResult(slug,division);
  if(rotation){
    const {result}=rotation;
    const podium=result.standings.flatMap<PodiumEntry>(p=>p.rank===1||p.rank===2||p.rank===3?[{place:p.rank,name:p.name}]:[]);
    return <main className="es">
      <header className="es-header"><Link href={"/events/"+slug}>← Back to event</Link></header>
      <div className="es-shell es-run-results">
        <header className="es-reg-head"><p className="es-kicker">Organiser-verified rotation results</p><h1>{rotation.name}</h1><p>{rotation.title} · {displayDate(rotation.eventDate)} · {result.totalMatches} matches</p></header>
        <ResultPodium entries={podium} division={rotation.name}/>
        <VerifiedResultShare path={sharePath} facts={{brand,event:rotation.title,division:rotation.name,date:displayDate(rotation.eventDate),team:false,entries:podium}}/>
        <section className="es-run-card"><h2>Individual standings</h2><ol className="es-multi-list" style={{listStyle:"none",padding:0}}>
          {result.standings.map((p,i)=><li key={i}><div><strong>{p.rank??"–"} · {p.name}</strong><p>{p.played} played · {p.wins} wins · {p.losses} losses · {p.pointDifference>0?"+":""}{p.pointDifference} net points</p></div></li>)}
        </ol></section>
        <section className="es-run-card"><h2>Round results</h2>{result.rounds.map(r=><details key={r.number}><summary>Round {r.number}</summary>
          <ul className="es-run-matches">{r.matches.map(m=><li key={m.id}><p>{m.id} · {m.court}</p><strong>{m.sideA.join(" & ")} vs {m.sideB.join(" & ")}</strong><p>{m.games.map(g=>g.join("–")).join(" · ")}</p></li>)}</ul>
        </details>)}</section>
        <p className="es-comp-help">Official WPU ranking points are not awarded for these rotational doubles results.</p>
      </div>
    </main>;
  }
  const published=await publicResultFor(slug,division);
  if(!published)notFound();
  const {matches,pairs,standings,scoring,pools,bracket,format,totalPointTieBreak}=published.result;
  const identities:Awaited<ReturnType<typeof publishedPortraits>>=await publishedPortraits(slug,division,published.revision,pairs).catch(()=>({}));
  return <main className="es">
    <header className="es-header"><Link href={"/events/"+slug}>← Back to event</Link><Link className="es-passport" href="/competitions">WPU Competitions</Link></header>
    <div className="es-shell es-run-results">
      <header className="es-reg-head"><p className="es-kicker">Organiser-verified results</p><h1>{published.name}</h1>
        <p>{published.title} · {displayDate(published.eventDate)} · {pools?(pools.some(pool=>pool.advances>0)?"Pools, then knockout":"Pool standings"):format==="double-elimination"?"Double elimination":bracket?"Single elimination":"Round robin"}</p></header>
      <ResultPodium identities={identities} entries={individualPodium(published.result)} division={published.name}/>
      <VerifiedResultShare path={sharePath} facts={{brand,event:published.title,division:published.name,date:displayDate(published.eventDate),team:false,entries:individualPodium(published.result).map(({place,name})=>({place,name}))}}/>
      {bracket&&format!=="double-elimination"&&<DrawLadder slots={bracket.seats.length} matches={buildMatchLadder(pairs,bracket,matches.filter(m=>m.stage==="knockout"),true,undefined,undefined,undefined,undefined,identities)}/>}
      {pools?<details className="es-run-card"><summary>View pool standings</summary>
        {pools.map(p=><RunStandings key={p.name} title={p.name} rows={p.rows} pairs={pairs} identities={identities} scoring={scoring} advances={p.advances} totalPointTieBreak={totalPointTieBreak}/>)}
      </details>:!bracket&&<RunStandings rows={standings} pairs={pairs} identities={identities} scoring={scoring}/>}
      <section className="es-run-card"><h2>Match outcomes</h2><ul className="es-run-matches">{matches.map(m=><li key={m.id}>
        <p className="es-kicker">{m.placement?"Third-place playoff":m.bracketPhase?m.bracketPhase+" · Match "+m.bracketNumber:(m.stage==="knockout"?"Knockout · ":m.pool===undefined?"":(pools?.[m.pool]?.name??"Pool")+" · ")+"Round "+m.round}{m.court?" · "+(m.date?displayDate(m.date)+" · ":"")+m.court:""}</p>
        <p>{matchReference(slug,division,m.id)}</p>
        <strong><PlayerLabel name={pairs[m.a]} players={identities[m.a]} position={m.a*2}/> <span className="es-run-versus">vs</span> <PlayerLabel name={pairs[m.b]} players={identities[m.b]} position={m.b*2}/></strong>
        {m.gameRules&&<p>{gameRuleLabel(m.gameRules)}{m.gameRules.start.some(Boolean)?" · Starts "+m.gameRules.start.join("–"):""}</p>}
        {m.outcome&&<MatchWinner name={pairs[m[outcomeWinner(m.outcome)]]} players={identities[m[outcomeWinner(m.outcome)]]} detail={outcomeText(m.outcome)}/>}
      </li>)}</ul></section>
      <p className="es-comp-help">Official WPU ranking points are not calculated by this pilot.</p>
    </div>
    <footer className="es-footer">Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.</footer>
  </main>;
}



