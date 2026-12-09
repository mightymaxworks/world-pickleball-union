import type { RoundPoints, RoundPointsEntry } from "@/lib/tournaments/round-ranking-preview";
import type { Match } from "@/lib/tournaments/round-robin";

export function RoundRankingNote({preview,awaitingDraw=false}:{preview?:RoundPoints;awaitingDraw?:boolean}){
  if(!preview)return null;
  return <p className="es-round-points-note"><strong>Projected WPU points per player.</strong>{" "}
    {preview.paused?"Estimates paused because a walkover was recorded.":awaitingDraw?"Qualifiers get an estimate once the knockout draw is locked. ":""}
    {" "}Trial only. No points awarded. Official points require approved rules and post-event verification.</p>;
}
export function RoundRankingLine({entry,showNext=true}:{entry?:RoundPointsEntry;showNext?:boolean}){
  if(!entry)return null;
  return <span className="es-round-points-line">
    <span>{entry.now.label} · <strong>{entry.now.points} pts</strong></span>
    {showNext&&entry.nextWin&&<span>{entry.nextWin.label} · <strong>{entry.nextWin.points} pts</strong></span>}
  </span>;
}
export function MatchRankingPreview({preview,match,names}:{preview:RoundPoints;match:Match;names:string[]}){
  const entries=[match.a,match.b].flatMap(pair=>{
    const entry=preview.entries[pair];
    return entry&&(match.stage!=="knockout"||entry.match===match.id)?[{pair,entry}]:[];
  });
  if(!entries.length&&!preview.paused)return null;
  return <aside className="es-match-round-points" aria-label="Projected WPU points">
    <RoundRankingNote preview={preview}/>
    {entries.map(({pair,entry})=><p key={pair}><strong>{names[pair]}</strong><RoundRankingLine entry={entry} showNext={!match.outcome}/></p>)}
  </aside>;
}
