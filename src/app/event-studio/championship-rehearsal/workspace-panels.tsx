"use client";
import {useState} from "react";
import {slotTime,type Championship,type Revision} from "@/lib/rehearsal/championship-drill";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import {rehearsalLabel} from "@/lib/rehearsal/championship-language";
export function CourtDelayReview({state,locale="en"}:{state:Championship;locale?:WaypointLocale}){
 const t=(en:string,zh:string)=>locale==="zh-Hans"?zh:en,label=(value:string)=>rehearsalLabel(locale,value);
 const delay=state.delay!,lab=state.lab!,rows=[delay.player.move,...delay.moves.filter(move=>move.id!==delay.player.move.id)];
 return <section className="champ-preview" aria-label={t("Court recovery preview","球场赛程调整预览")}>
 <p><strong>{t(delay.moves.length+" slots would move.",delay.moves.length+"个时段将调整。")}</strong> {t("No changes applied yet. The in-play match keeps its original start and court.","尚未应用任何更改。已开始的比赛保持原开赛时间和球场。")}</p>
 <p>{t(delay.restCheck,label(delay.player.name)+"结束比赛后五分钟不能开始另一场比赛。本演练要求休息"+lab.settings.rest+"分钟。")}</p>
 {delay.streamMove&&<p><strong>{t("Livestream check:","直播检查：")}</strong> {label(delay.streamMove.label)} {t("moves from Court "+delay.streamMove.before.court+" to Court "+delay.streamMove.after.court+". The practice stream stays on Court 1.","从"+delay.streamMove.before.court+"号球场调整至"+delay.streamMove.after.court+"号球场。演练直播仍绑定1号球场。")}</p>}
 <p><strong>{t("Affected player:","受影响选手：")}</strong> {label(delay.player.name)} {t("has a revised booking.","的比赛时间已更新。")}</p>
 <ol className="champ-list">{rows.slice(0,3).map(move=><li key={move.id}><strong>{label(move.label)}</strong><div className="champ-moves"><span>{t("Before","调整前")} <b>{label(slotTime(lab,move.before))}</b></span><span>{t("After","调整后")} <b>{label(slotTime(lab,move.after))}</b></span></div></li>)}</ol>
 {rows.length>3&&<details><summary>{t("See all "+rows.length+" affected slots","查看全部"+rows.length+"个受影响时段")}</summary><ol className="champ-list" start={4}>{rows.slice(3).map(move=><li key={move.id}><strong>{label(move.label)}</strong><div className="champ-moves"><span>{t("Before","调整前")} <b>{label(slotTime(lab,move.before))}</b></span><span>{t("After","调整后")} <b>{label(slotTime(lab,move.after))}</b></span></div></li>)}</ol></details>}
 </section>;
}
export function Outputs({publication,locale="en"}:{publication:Revision;locale?:WaypointLocale}){
 const t=(en:string,zh:string)=>locale==="zh-Hans"?zh:en,label=(value:string)=>rehearsalLabel(locale,value);
 const [view,setView]=useState<"results"|"passport"|"rankings">("results"),[player,setPlayer]=useState<string>();
 const names=[...publication.awards].sort((a,b)=>a.player.localeCompare(b.player)),record=names.find(row=>row.player===player)??names[0];
 const practiceNames=[...new Set(publication.records?.map(row=>row.player)??[])].sort((a,b)=>a.localeCompare(b)),practicePlayer=player&&practiceNames.includes(player)?player:practiceNames[0];
 return <section className="champ-card" aria-label={t("Published practice edition","已发布演练版本")}>
 <h2>{t("Published practice edition "+publication.number,"已发布演练版本 "+publication.number)}</h2>
 <div role="group" aria-label={t("Choose result view","选择赛果视图")} className="champ-pickers">
 <button type="button" className="es-secondary" aria-pressed={view==="results"} onClick={()=>setView("results")}>{t("Results","赛果")}</button>
 <button type="button" className="es-secondary" aria-pressed={view==="passport"} onClick={()=>setView("passport")}>{t("Practice Passport","演练护照")}</button>
 {!publication.records&&<button type="button" className="es-secondary" aria-pressed={view==="rankings"} onClick={()=>setView("rankings")}>{t("Practice rankings","演练排名")}</button>}</div>
 {view==="results"&&<ul className="champ-list">{publication.winners.map(row=><li key={row.division}><strong>{label(row.division)}</strong><span>{label(row.name)}</span></li>)}</ul>}
 {view==="passport"&&publication.records&&practicePlayer&&<><label htmlFor="match-day-player">{t("Practice player","演练选手")}</label><select id="match-day-player" value={practicePlayer} onChange={e=>setPlayer(e.target.value)}>{practiceNames.map(name=><option key={name} value={name}>{label(name)}</option>)}</select>
 <ul className="champ-list">{publication.records.filter(item=>item.player===practicePlayer).map(item=><li key={item.division}><strong>{label(item.division)}</strong><span>{t("Place "+item.place,"第"+item.place+"名")}</span></li>)}</ul><p>{t("Practice placements only. No ranking points are awarded.","仅为演练名次，不授予排名积分。")}</p></>}
 {view==="passport"&&record&&<><label htmlFor="champ-passport-player">{t("Mixed doubles player","混双选手")}</label><select id="champ-passport-player" value={record.player} onChange={e=>setPlayer(e.target.value)}>{names.map(row=><option key={row.player} value={row.player}>{label(row.player)}</option>)}</select><p><strong>{label(record.player)}</strong> · {t("Place "+record.place+" · "+record.points+" provisional practice points","第"+record.place+"名 · "+record.points+"个演练临时积分")}</p></>}
 {view==="rankings"&&<><p>{t("Practice points for mixed doubles only. One entry per player for the current edition.","仅计算混双演练积分。当前版本每名选手只有一条记录。")}</p><ol className="champ-list">{[...names].sort((a,b)=>b.points-a.points||a.player.localeCompare(b.player)).map(row=><li key={row.player}><strong>{label(row.player)}</strong><span>{t(row.points+" points",row.points+"分")}</span></li>)}</ol></>}
 </section>;
}
