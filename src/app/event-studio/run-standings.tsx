import PlayerLabel from "./player-label";
import { standingsRule, type Standing } from "@/lib/tournaments/round-robin";
import { leagueRule, tieReason, type LeagueScoring } from "@/lib/tournaments/league";

export default function RunStandings({rows,pairs,scoring,title="Standings",advances,totalPointTieBreak}:{rows:Standing[];pairs:string[];scoring?:LeagueScoring;title?:string;advances?:number;totalPointTieBreak?:boolean}) {
  return <section className="es-run-card" aria-label={title}>
    <h2>{title}</h2>
    {scoring&&<p>{leagueRule(scoring)}. League points are not WPU ranking points.</p>}
    <div className="es-league-table"><table>
      <thead><tr><th scope="col">Place</th><th scope="col">Pair</th><th scope="col">W–L</th><th scope="col" className="es-league-extra">For / against</th><th scope="col" className="es-league-extra">Diff.</th>{scoring&&<th scope="col">League pts</th>}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.pair} className={advances&&r.place<=advances?"es-league-advances":undefined}><td>{r.place}</td>
        <th scope="row"><PlayerLabel name={pairs[r.pair]}/>{advances&&r.place<=advances&&<span className="es-league-tag">Advanced</span>}{r.reason&&<span className="es-league-tag">{tieReason[r.reason]}</span>}</th>
        <td>{r.wins}–{r.losses}</td><td className="es-league-extra">{r.pointsFor===undefined?"—":r.pointsFor+" / "+r.pointsAgainst}</td>
        <td className="es-league-extra">{r.difference>0?"+":""}{r.difference}</td>{scoring&&<td>{r.leaguePoints??"—"}</td>}</tr>)}</tbody>
    </table></div>
    <details><summary>How standings are decided</summary>{advances&&totalPointTieBreak?<p>Match wins or league points, then total point difference across all games, then a recorded draw.</p>:advances?<p>Resolve tied league points or match wins with head-to-head for a two-way tie. For larger ties use wins and capped point difference in games between tied pairs, then a recorded draw.</p>:
      <p>{scoring?"League points, then point difference from played games. Equal records share a place. Walkovers add no score points.":standingsRule}</p>}</details>
  </section>;
}
