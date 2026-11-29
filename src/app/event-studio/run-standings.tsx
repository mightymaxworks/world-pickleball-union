import { standingsRule, type Standing } from "@/lib/tournaments/round-robin";

export default function RunStandings({rows,pairs}:{rows:Standing[];pairs:string[]}) {
  return <section className="es-run-card" aria-label="Standings">
    <h2>Standings</h2><p>{standingsRule}</p>
    <div className="es-run-table"><table>
      <thead><tr><th scope="col">Place</th><th scope="col">Pair</th><th scope="col">Wins</th><th scope="col">Losses</th><th scope="col">Point diff.</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.pair}><td>{r.place}</td><th scope="row">{pairs[r.pair]}</th><td>{r.wins}</td><td>{r.losses}</td><td>{r.difference>0?"+":""}{r.difference}</td></tr>)}</tbody>
    </table></div>
  </section>;
}
