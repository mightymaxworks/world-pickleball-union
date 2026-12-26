"use client";
import {useOperationsLocale} from "./operations-locale";
import type { RoundPoints, RoundPointsEntry } from "@/lib/tournaments/round-ranking-preview";
import type { Match } from "@/lib/tournaments/round-robin";

export function RoundRankingNote({preview,awaitingDraw=false}:{preview?:RoundPoints;awaitingDraw?:boolean}){
  const {t}=useOperationsLocale();
  if(!preview)return null;
  return <p className="es-round-points-note"><strong>{t("Projected WPU points per player.")}</strong>{" "}
    {t(preview.paused?"Estimates paused because a walkover was recorded.":awaitingDraw?"Qualifiers get an estimate once the knockout draw is locked. ":"")}
    {" "}{t("Trial only. No points awarded. Official points require approved rules and post-event verification.")}</p>;
}
export function RoundRankingLine({entry,showNext=true}:{entry?:RoundPointsEntry;showNext?:boolean}){
  const {t,rank}=useOperationsLocale();
  if(!entry)return null;
  return <span className="es-round-points-line">
    <span>{rank(entry.now.label)} · <strong>{entry.now.points} {t("pts")}</strong></span>
    {showNext&&entry.nextWin&&<span>{rank(entry.nextWin.label)} · <strong>{entry.nextWin.points} {t("pts")}</strong></span>}
  </span>;
}
export function MatchRankingPreview({preview,match,names}:{preview:RoundPoints;match:Match;names:string[]}){
  const {t}=useOperationsLocale();
  const entries=[match.a,match.b].flatMap(pair=>{
    const entry=preview.entries[pair];
    return entry&&(match.stage!=="knockout"||entry.match===match.id)?[{pair,entry}]:[];
  });
  if(!entries.length&&!preview.paused)return null;
  return <aside className="es-match-round-points" aria-label={t("Projected WPU points")}>
    <RoundRankingNote preview={preview}/>
    {entries.map(({pair,entry})=><p key={pair}><strong>{names[pair]}</strong><RoundRankingLine entry={entry} showNext={!match.outcome}/></p>)}
  </aside>;
}
