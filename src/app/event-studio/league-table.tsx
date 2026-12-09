import PlayerLabel from "./player-label";
import { Fragment, useState, type ReactNode } from "react";
import { poolPointsRule, tieReason, type LeagueRow, type LeagueScoring } from "@/lib/tournaments/league";

type Entry={id:string;name:string};
export default function LeagueTable<T extends Entry>({rows,scoring,title="Pool standings",complete,advances,ineligible,projection,action,drag}:{
  rows:LeagueRow<T>[];scoring?:LeagueScoring;title?:string;complete:boolean;advances?:Set<string>;ineligible?:string;
  projection?:(row:LeagueRow<T>)=>ReactNode;action?:(row:LeagueRow<T>)=>ReactNode;drag?:(row:LeagueRow<T>)=>React.ComponentPropsWithoutRef<"th">;
}){
  const [expanded,setExpanded]=useState<string>();
  const detailColumns=7+(scoring?1:0)+(action?1:0);
  return <>
    <div className="es-league-table">
      <table><caption className="es-sr-only">{title}</caption><thead><tr>
        <th scope="col">Entry</th>{scoring&&<th scope="col" className="es-pool-points"><abbr title="Pool points">Pts</abbr></th>}<th scope="col" className="es-league-extra">Played</th><th scope="col" className="es-league-wide">Won</th><th scope="col" className="es-league-wide">Lost</th>
        <th scope="col" className="es-league-narrow"><abbr title="Wins and losses">W–L</abbr></th>
        <th scope="col" className="es-league-extra">For</th><th scope="col" className="es-league-extra">Against</th><th scope="col"><abbr title="Total point difference">+/−</abbr></th>
        {action&&<th scope="col">Move</th>}
      </tr></thead>
      <tbody>{rows.map(r=>{
        const id=r.entry.id,open=expanded===id;
        const status=id===ineligible?"Withdrawn":complete&&advances?.has(id)?"Advances":null;
        return <Fragment key={id}><tr className={status==="Advances"?"es-league-advances":undefined}>
          <th scope="row" {...drag?.(r)}>
            <button type="button" className="es-league-name" aria-label={r.entry.name+" · Standings details"} aria-expanded={open} onClick={()=>setExpanded(open?undefined:id)}><PlayerLabel name={r.entry.name}/></button>
            {status&&<span className="es-league-tag">{status}</span>}
            {projection?.(r)}
          </th>
          {scoring&&<td className="es-pool-points">{r.leaguePoints}</td>}<td className="es-league-extra">{r.played}</td><td className="es-league-wide">{r.wins}</td><td className="es-league-wide">{r.losses}</td>
          <td className="es-league-narrow">{r.wins}–{r.losses}</td>
          <td className="es-league-extra">{r.pointsFor}</td><td className="es-league-extra">{r.pointsAgainst}</td><td>{r.difference>0?"+":""}{r.difference}</td>
          {action&&<td>{action(r)}</td>}
        </tr>{open&&<tr><td className="es-league-detail" colSpan={detailColumns+1}>
          {complete?"Place "+r.place+" · ":"Current place "+r.place+" · "}{r.pointsFor} scored · {r.pointsAgainst} conceded
          {r.reason&&<> · {tieReason[r.reason]}</>}
        </td></tr>}</Fragment>;
      })}</tbody></table>
    </div>
    <p className="es-league-rule">{scoring?poolPointsRule(scoring):"Most match wins"}{complete?" · Final pool standings":" · Final places pending"}. Choose an entry for details.</p>
  </>;
}
