"use client";
import {useOperationsLocale} from "./operations-locale";
import PlayerLabel from "./player-label";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import type { LeagueRow } from "@/lib/tournaments/league";

type Entry={id:string;name:string};
type Props<T extends Entry>={
  name:string;simplified?:boolean;playersHeading?:string;rows:LeagueRow<T>[];players?:(entry:T)=>readonly string[];leaguePoints?:boolean;advances?:ReadonlySet<string>;provisional?:ReadonlySet<string>;ineligible?:string;
  projection?:(row:LeagueRow<T>)=>ReactNode;action?:(row:LeagueRow<T>)=>ReactNode;dragRow?:(row:LeagueRow<T>)=>ComponentPropsWithoutRef<"tr">;
};

export default function PoolStandingsSummary<T extends Entry>({name,rows,players,simplified=false,playersHeading="Players",leaguePoints,advances,provisional,ineligible,projection,action,dragRow}:Props<T>){
  const {t,pool}=useOperationsLocale();
  const started=rows.some(row=>row.played>0);
  const stats=!simplified||started;
  return <div className="es-pool-table-scroll" role="region" aria-label={pool(name)+t(" standings table")} tabIndex={0}><table className="es-pool-summary-table" data-simplified={simplified||undefined}>
    <caption className="es-sr-only">{pool(name)} {t(stats?"standings":"entries")}</caption>
    <thead><tr>
      {stats&&<th scope="col"><abbr title={t("Place")}>#</abbr></th>}
      <th scope="col" className="es-pool-players">{t(playersHeading)}</th>
      {stats&&leaguePoints&&<th scope="col" className="es-pool-points"><abbr title={t("Pool points")}>{t("Pts")}</abbr></th>}
      {stats&&<th scope="col"><abbr title={t("Wins and losses")}>{t("W–L")}</abbr></th>}
      {stats&&<th scope="col"><abbr title={t("Total point difference")}>+/−</abbr></th>}
      {action&&<th scope="col"><span className="es-sr-only">{t("Move or swap")}</span></th>}
    </tr></thead>
    <tbody>{rows.map(row=>{
      const status=row.entry.id===ineligible?"Withdrawn":advances?.has(row.entry.id)?"Advances":started&&provisional?.has(row.entry.id)?(simplified?"Provisional qualifier":"Above cut"):null;
      const names=players?.(row.entry)??row.entry.name.split(" / ");
      const faces=names.length>0&&names.length<=2?names:[row.entry.name];
      return <tr key={row.entry.id} data-qualifies={!!advances?.has(row.entry.id)||started&&!!provisional?.has(row.entry.id)&&row.entry.id!==ineligible||undefined} {...dragRow?.(row)}>
        {stats&&<td>{started?row.place:"—"}</td>}
        <th scope="row"><div className="es-pool-identity">
          <span><PlayerLabel name={row.entry.name} players={players&&faces.length<=2?faces.map(name=>({name})):undefined}/>{status&&<small className="es-pool-summary-status">{t(status)}</small>}{projection?.(row)}</span>
        </div></th>
        {stats&&leaguePoints&&<td className="es-pool-points">{row.leaguePoints}</td>}
        {stats&&<td>{started?row.wins+"–"+row.losses:"—"}</td>}
        {stats&&<td>{started?(row.difference>0?"+":"")+row.difference:"—"}</td>}
        {action&&<td>{action(row)}</td>}
      </tr>;
    })}</tbody>
  </table></div>;
}
