
import {useLiveLocale} from "./live-locale";
import PlayerLabel,{type PlayerIdentity} from "./player-label";
import {CountbackSummary} from "./pool-scoring-settings";
import { standingsRule, type Standing } from "@/lib/tournaments/round-robin";
import { DEFAULT_POOL_SCORING, leagueRule, poolPoints, poolPointsRule, tieReason, type LeagueScoring } from "@/lib/tournaments/league";

export default function RunStandings({rows,pairs,scoring,title="Standings",advances,totalPointTieBreak,identities}:{rows:Standing[];pairs:string[];scoring?:LeagueScoring;title?:string;advances?:number;totalPointTieBreak?:boolean;identities?:Readonly<Record<number,readonly PlayerIdentity[]>>}) {
  const {t,locale}=useLiveLocale();
  const pool=advances!==undefined, pointsRule=scoring??(pool?DEFAULT_POOL_SCORING:undefined);
  return <section className="es-run-card" aria-label={t(title)}>
    <h2>{t(title)}</h2>
    {pointsRule&&<p>{pool?poolPointsRule(pointsRule):leagueRule(pointsRule)}{t(". These are not WPU ranking points.")}</p>}
    <div className="es-league-table"><table>
      <thead><tr><th scope="col">{t("Place")}</th><th scope="col">{t("Pair")}</th>{pointsRule&&<th scope="col" className="es-pool-points"><abbr title={pool?t("Pool points"):t("League points")}>{t("Pts")}</abbr></th>}<th scope="col">{t("W–L")}</th><th scope="col" className="es-league-extra">{t("For / against")}</th><th scope="col"><abbr title={t("Total point difference")}>+/−</abbr></th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.pair} className={advances&&r.place<=advances?"es-league-advances":undefined}><td>{r.place}</td>
        <th scope="row"><PlayerLabel name={pairs[r.pair]} players={identities?.[r.pair]}/>{advances&&r.place<=advances&&<span className="es-league-tag">{t("Advanced")}</span>}{r.reason&&<span className="es-league-tag">{t(tieReason[r.reason])}</span>}</th>
        {pointsRule&&<td className="es-pool-points">{poolPoints(r,pointsRule)}</td>}<td>{r.wins}–{r.losses}</td><td className="es-league-extra">{r.pointsFor===undefined?"—":r.pointsFor+" / "+r.pointsAgainst}</td>
        <td>{r.difference>0?"+":""}{r.difference}</td></tr>)}</tbody>
    </table></div>
    <details><summary>{t("How standings are decided")}</summary>{pointsRule?.countback?<CountbackSummary scoring={pointsRule}/>:pool&&totalPointTieBreak?<p>{t("Pool points, then total point difference across all games, then a recorded draw.")}</p>:pool?<p>{t("Resolve tied pool points with head-to-head for a two-way tie. For larger ties use wins and capped point difference in games between tied entries, then a recorded draw.")}</p>:
      <p>{scoring?t("League points, then point difference from played games. Equal records share a place. Walkovers add no score points."):t(standingsRule)}</p>}</details>
  </section>;
}


