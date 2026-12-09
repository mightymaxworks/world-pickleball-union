import PlayerLabel from "./player-label";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import type { LeagueRow } from "@/lib/tournaments/league";

type Entry={id:string;name:string};
type Props<T extends Entry>={
  name:string;rows:LeagueRow<T>[];players?:(entry:T)=>readonly string[];leaguePoints?:boolean;advances?:ReadonlySet<string>;provisional?:ReadonlySet<string>;ineligible?:string;
  projection?:(row:LeagueRow<T>)=>ReactNode;action?:(row:LeagueRow<T>)=>ReactNode;dragRow?:(row:LeagueRow<T>)=>ComponentPropsWithoutRef<"tr">;
};

export default function PoolStandingsSummary<T extends Entry>({name,rows,players,leaguePoints,advances,provisional,ineligible,projection,action,dragRow}:Props<T>){
  const started=rows.some(row=>row.played>0);
  return <table className="es-pool-summary-table">
    <caption className="es-sr-only">{name} standings</caption>
    <thead><tr>
      <th scope="col"><abbr title="Place">#</abbr></th>
      <th scope="col">Players</th>
      {leaguePoints&&<th scope="col" className="es-pool-points"><abbr title="Pool points">Pts</abbr></th>}
      <th scope="col"><abbr title="Wins and losses">W–L</abbr></th>
      <th scope="col"><abbr title="Total point difference">+/−</abbr></th>
      {action&&<th scope="col"><span className="es-sr-only">Move or swap</span></th>}
    </tr></thead>
    <tbody>{rows.map(row=>{
      const status=row.entry.id===ineligible?"Withdrawn":advances?.has(row.entry.id)?"Advances":started&&provisional?.has(row.entry.id)?"Above cut":null;
      const names=players?.(row.entry)??row.entry.name.split(" / ");
      const faces=names.length>0&&names.length<=2?names:[row.entry.name];
      return <tr key={row.entry.id} data-qualifies={!!advances?.has(row.entry.id)||started&&!!provisional?.has(row.entry.id)&&row.entry.id!==ineligible||undefined} {...dragRow?.(row)}>
        <td>{started?row.place:"—"}</td>
        <th scope="row"><div className="es-pool-identity">
          <span><PlayerLabel name={row.entry.name} players={players&&faces.length<=2?faces.map(name=>({name})):undefined}/>{status&&<small className="es-pool-summary-status">{status}</small>}{projection?.(row)}</span>
        </div></th>
        {leaguePoints&&<td className="es-pool-points">{row.leaguePoints}</td>}
        <td>{started?row.wins+"–"+row.losses:"—"}</td>
        <td>{started?(row.difference>0?"+":"")+row.difference:"—"}</td>
        {action&&<td>{action(row)}</td>}
      </tr>;
    })}</tbody>
  </table>;
}
