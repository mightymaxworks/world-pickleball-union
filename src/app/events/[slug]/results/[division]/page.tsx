import { outcomeText, outcomeWinner } from "@/lib/tournaments/round-robin";
import DrawLadder from "../../../../event-studio/draw-ladder";
import { buildMatchLadder } from "../../../../event-studio/match-ladder";
import MatchWinner from "../../../../event-studio/match-winner";
import PlayerLabel from "../../../../event-studio/player-label";
import "../../../../event-studio/connected.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { displayDate, isEventId, isEventSlug } from "@/lib/events/model";
import { publicResultFor } from "@/lib/tournaments/service";
import RunStandings from "../../../../event-studio/run-standings";
import "../../../../event-studio/studio.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Tournament results | WPU"};

export default async function ResultsPage({params}:{params:Promise<{slug:string;division:string}>}) {
  const {slug,division}=await params;
  if(!isEventSlug(slug)||!isEventId(division))notFound();
  const published=await publicResultFor(slug,division);
  if(!published)notFound();
  const {matches,pairs,standings,scoring,pools,final,bracket,totalPointTieBreak}=published.result;
  return <main className="es">
    <header className="es-header"><Link href={"/events/"+slug}>← Back to event</Link><Link className="es-passport" href="/competitions">WPU Competitions</Link></header>
    <div className="es-shell es-run-results">
      <header className="es-reg-head"><p className="es-kicker">Organiser-verified results</p><h1>{published.name}</h1>
        <p>{published.title} · {displayDate(published.eventDate)} · {pools?"Pools, then knockout":bracket?"Single elimination":"Round robin"}</p></header>
      {final&&<section className="es-run-card"><h2>Final placings</h2><MatchWinner name={pairs[final.winner]}/>
        <p><strong>Runner-up</strong> · <PlayerLabel name={pairs[final.runnerUp]}/></p></section>}
      {bracket&&<DrawLadder slots={bracket.seats.length} matches={buildMatchLadder(pairs,bracket,matches.filter(m=>m.stage==="knockout"),true)}/>}
      {pools?<details className="es-run-card"><summary>View pool standings</summary>
        {pools.map(p=><RunStandings key={p.name} title={p.name} rows={p.rows} pairs={pairs} scoring={scoring} advances={p.advances} totalPointTieBreak={totalPointTieBreak}/>)}
      </details>:!bracket&&<RunStandings rows={standings} pairs={pairs} scoring={scoring}/>}
      <section className="es-run-card"><h2>Match outcomes</h2><ul className="es-run-matches">{matches.map(m=><li key={m.id}>
        <p className="es-kicker">{m.stage==="knockout"?"Knockout · ":m.pool===undefined?"":(pools?.[m.pool]?.name??"Pool")+" · "}Round {m.round}{m.court?" · "+(m.date?displayDate(m.date)+" · ":"")+m.court:""}</p>
        <strong><PlayerLabel name={pairs[m.a]}/> <span className="es-run-versus">vs</span> <PlayerLabel name={pairs[m.b]}/></strong>
        {m.outcome&&<MatchWinner name={pairs[m[outcomeWinner(m.outcome)]]} detail={outcomeText(m.outcome)}/>}
      </li>)}</ul></section>
      <p className="es-comp-help">Official WPU ranking points are not calculated by this pilot.</p>
    </div>
    <footer className="es-footer">Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.</footer>
  </main>;
}
