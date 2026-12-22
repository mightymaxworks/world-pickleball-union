
import {useLiveLocale} from "./live-locale";
import PlayerLabel from "./player-label";
import { Fragment, useState, type ReactNode } from "react";
import { poolPointsRule, tieReason, type LeagueRow, type LeagueScoring } from "@/lib/tournaments/league";

type Entry={id:string;name:string};
export default function LeagueTable<T extends Entry>({rows,scoring,title="Pool standings",complete,advances,ineligible,projection,action,drag,compactGames}:{
  rows:(LeagueRow<T>&{gameRecord?:[number,number]})[];compactGames?:boolean;scoring?:LeagueScoring;title?:string;complete:boolean;advances?:Set<string>;ineligible?:string;
  projection?:(row:LeagueRow<T>)=>ReactNode;action?:(row:LeagueRow<T>)=>ReactNode;drag?:(row:LeagueRow<T>)=>React.ComponentPropsWithoutRef<"th">;
}){
  const {t:tr,locale}=useLiveLocale();
  const [expanded,setExpanded]=useState<string>();
  const detailColumns=(compactGames?7:8)+(scoring?1:0)+(action?1:0);
  return <>
    <p className="es-standing-hint">{tr("Select an entry to view all statistics.")}</p>
    <div className={"es-league-table es-responsive-standings"+(compactGames?" es-league-full":"")} role="region" aria-label={tr(title)+" "+tr("table")} tabIndex={0}>
      <table><caption className="es-sr-only">{tr(title)}</caption><thead><tr>
        <th scope="col" className="es-standing-entry">{tr("Entry")}</th>{compactGames&&<th scope="col" className="es-standing-rank">{tr("Rank")}</th>}{scoring&&<th scope="col" className="es-pool-points"><abbr title={tr("Pool points")}>{tr("Pts")}</abbr></th>}<th scope="col" className="es-league-extra">{tr("Played")}</th>{!compactGames&&<><th scope="col" className="es-league-wide">{tr("Won")}</th><th scope="col" className="es-league-wide">{tr("Lost")}</th></>}
        <th scope="col" className="es-league-narrow"><abbr title={tr("Wins and losses")}>W–L</abbr></th>
        {compactGames?<><th scope="col" className="es-standing-games"><abbr title={tr("Games won and lost")}>{tr("Games")}</abbr></th><th scope="col" className="es-standing-for-against"><abbr title={tr("Points for and against")}>{tr("For–against")}</abbr></th></>:
          <><th scope="col" className="es-league-extra">{tr("For")}</th><th scope="col" className="es-league-extra">{tr("Against")}</th></>}<th scope="col" className="es-standing-diff"><abbr title={tr("Total point difference")}>+/−</abbr></th>
        {action&&<th scope="col">{tr("Move")}</th>}
      </tr></thead>
      <tbody>{rows.map(r=>{
        const id=r.entry.id,open=expanded===id;
        const status=id===ineligible?"Withdrawn":complete&&advances?.has(id)?"Advances":null;
        return <Fragment key={id}><tr className={status==="Advances"?"es-league-advances":undefined}>
          <th scope="row" {...drag?.(r)}>
            <button type="button" className="es-league-name" aria-label={r.entry.name+" "+tr("· Standings details")} aria-expanded={open} onClick={()=>setExpanded(open?undefined:id)}><PlayerLabel name={r.entry.name}/><span className="es-standing-chevron" aria-hidden="true">›</span></button>
            {compactGames&&<span className="es-standing-inline-rank">{complete?"Rank ":"Current rank "}{r.place}</span>}
            {status&&<span className="es-league-tag">{status}</span>}
            {projection?.(r)}
          </th>
          {compactGames&&<td className="es-standing-rank">{r.place}</td>}{scoring&&<td className="es-pool-points">{r.leaguePoints}</td>}<td className="es-league-extra">{r.played}</td>{!compactGames&&<><td className="es-league-wide">{r.wins}</td><td className="es-league-wide">{r.losses}</td></>}
          <td className="es-league-narrow">{r.wins}–{r.losses}</td>
          {compactGames?<><td className="es-standing-games">{r.gameRecord?.join("–")??"–"}</td><td className="es-standing-for-against">{r.pointsFor}–{r.pointsAgainst}</td></>:<><td className="es-league-extra">{r.pointsFor}</td><td className="es-league-extra">{r.pointsAgainst}</td></>}<td className="es-standing-diff">{r.difference>0?"+":""}{r.difference}</td>
          {action&&<td>{action(r)}</td>}
        </tr>{open&&<tr><td className="es-league-detail" colSpan={detailColumns}>
          <dl className="es-standing-details" aria-label={tr("Entry statistics")}>
            <div><dt>{complete?tr("Place"):tr("Current place")}</dt><dd>{r.place}</dd></div>
            <div><dt>{tr("Played")}</dt><dd>{r.played}</dd></div>
            <div><dt>{tr("Wins–losses")}</dt><dd>{r.wins}–{r.losses}</dd></div>
            {scoring&&<div><dt>{tr("Pool points")}</dt><dd>{r.leaguePoints}</dd></div>}
            {compactGames&&<div><dt>{tr("Games won–lost")}</dt><dd>{r.gameRecord?.join("–")??"–"}</dd></div>}
            <div><dt>{tr("Points for")}</dt><dd>{r.pointsFor}</dd></div>
            <div><dt>{tr("Points against")}</dt><dd>{r.pointsAgainst}</dd></div>
            <div><dt>{tr("Point difference")}</dt><dd>{r.difference>0?"+":""}{r.difference}</dd></div>
          </dl>
          {r.reason&&<p className="es-standing-countback">{tieReason[r.reason]}</p>}
        </td></tr>}</Fragment>;
      })}</tbody></table>
    </div>
    <p className="es-league-rule">{scoring?poolPointsRule(scoring):tr("Most match wins")}{complete?" · Final pool standings":" · Final places pending"}.</p>
  </>;
}

