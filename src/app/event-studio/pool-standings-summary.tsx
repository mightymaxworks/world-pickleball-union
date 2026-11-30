import type { ComponentPropsWithoutRef, ReactNode } from "react";
import type { LeagueRow } from "@/lib/tournaments/league";

type Entry={id:string;name:string};
type Props<T extends Entry>={
  name:string;rows:LeagueRow<T>[];players?:(entry:T)=>readonly string[];leaguePoints?:boolean;advances?:ReadonlySet<string>;provisional?:ReadonlySet<string>;ineligible?:string;
  action?:(row:LeagueRow<T>)=>ReactNode;dragRow?:(row:LeagueRow<T>)=>ComponentPropsWithoutRef<"tr">;
};

function initials(name:string){
  return name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]??"").join("").toUpperCase()||"–";
}

export default function PoolStandingsSummary<T extends Entry>({name,rows,players,leaguePoints,advances,provisional,ineligible,action,dragRow}:Props<T>){
  const started=rows.some(row=>row.played>0);
  return <table className="es-pool-summary-table">
    <caption className="es-sr-only">{name} standings</caption>
    <thead><tr>
      <th scope="col"><abbr title="Place">#</abbr></th>
      <th scope="col">Entry</th>
      <th scope="col"><abbr title="Wins and losses">W–L</abbr></th>
      <th scope="col"><abbr title={leaguePoints?"League points":"Point difference"}>{leaguePoints?"Pts":"Diff"}</abbr></th>
      {action&&<th scope="col"><span className="es-sr-only">Move or swap</span></th>}
    </tr></thead>
    <tbody>{rows.map(row=>{
      const status=row.entry.id===ineligible?"Withdrawn":advances?.has(row.entry.id)?"Advances":started&&provisional?.has(row.entry.id)?"In qualifying position":null;
      const names=players?.(row.entry)??row.entry.name.split(" / ");
      const faces=names.length>0&&names.length<=2?names:[row.entry.name];
      return <tr key={row.entry.id} {...dragRow?.(row)}>
        <td>{started?row.place:"—"}</td>
        <th scope="row"><div className="es-pool-identity">
          <span className="es-pool-avatars" aria-hidden="true">{faces.map((face,i)=><span key={i}>{initials(face)}</span>)}</span>
          <span>{row.entry.name}{status&&<small className="es-pool-summary-status">{status}</small>}</span>
        </div></th>
        <td>{row.wins}–{row.losses}</td>
        <td>{leaguePoints?row.leaguePoints:(row.difference>0?"+":"")+row.difference}</td>
        {action&&<td>{action(row)}</td>}
      </tr>;
    })}</tbody>
  </table>;
}
