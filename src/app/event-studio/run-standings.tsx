"use client";

import {useLiveLocale} from "./live-locale";
import PlayerLabel,{type PlayerIdentity} from "./player-label";
import {CountbackSummary} from "./pool-scoring-settings";
import { standingsRule, type Standing } from "@/lib/tournaments/round-robin";
import { DEFAULT_POOL_SCORING, leagueRule, poolPoints, poolPointsRule, tieReason, type LeagueScoring } from "@/lib/tournaments/league";

export default function RunStandings({rows,pairs,scoring,title="Standings",advances,totalPointTieBreak,identities}:{rows:Standing[];pairs:string[];scoring?:LeagueScoring;title?:string;advances?:number;totalPointTieBreak?:boolean;identities?:Readonly<Record<number,readonly PlayerIdentity[]>>}) {
  const {t:tr,locale}=useLiveLocale();
  const pool=advances!==undefined, pointsRule=scoring??(pool?DEFAULT_POOL_SCORING:undefined);
  return <section className="es-run-card" aria-label={tr(title)}>
    <h2>{tr(title)}</h2>
    {pointsRule&&<p>{pool?poolPointsRule(pointsRule):leagueRule(pointsRule)}{tr(". These are not WPU ranking points.")}</p>}
    <div className="es-league-table"><table>
      <thead><tr><th scope="col">{tr("Place")}</th><th scope="col">{tr("Pair")}</th>{pointsRule&&<th scope="col" className="es-pool-points"><abbr title={pool?tr("Pool points"):tr("League points")}>{tr("Pts")}</abbr></th>}<th scope="col">{tr("W–L")}</th><th scope="col" className="es-league-extra">{tr("For / against")}</th><th scope="col"><abbr title={tr("Total point difference")}>+/−</abbr></th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.pair} className={advances&&r.place<=advances?"es-league-advances":undefined}><td>{r.place}</td>
        <th scope="row"><PlayerLabel name={pairs[r.pair]} players={identities?.[r.pair]}/>{advances&&r.place<=advances&&<span className="es-league-tag">{tr("Advanced")}</span>}{r.reason&&<span className="es-league-tag">{tr(tieReason[r.reason])}</span>}</th>
        {pointsRule&&<td className="es-pool-points">{poolPoints(r,pointsRule)}</td>}<td>{r.wins}–{r.losses}</td><td className="es-league-extra">{r.pointsFor===undefined?"—":r.pointsFor+" / "+r.pointsAgainst}</td>
        <td>{r.difference>0?"+":""}{r.difference}</td></tr>)}</tbody>
    </table></div>
    <details><summary>{tr("How standings are decided")}</summary>{pointsRule?.countback?<CountbackSummary scoring={pointsRule}/>:pool&&totalPointTieBreak?<p>{tr("Pool points, then total point difference across all games, then a recorded draw.")}</p>:pool?<p>{tr("Resolve tied pool points with head-to-head for a two-way tie. For larger ties use wins and capped point difference in games between tied entries, then a recorded draw.")}</p>:
      <p>{scoring?tr("League points, then point difference from played games. Equal records share a place. Walkovers add no score points."):tr(standingsRule)}</p>}</details>
  </section>;
}


