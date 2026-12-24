"use client";
import {useEffect,useState} from "react";
import {beginChampionship,championshipCSV,commandChampionship,slotTime,type Championship,type Drill,type Mode,type Step} from "@/lib/rehearsal/championship-drill";
import {clock,dayLabel} from "@/lib/rehearsal/schedule";
import {projection,resultsFor} from "@/lib/rehearsal/session";
import {CourtDelayReview,Outputs} from "./workspace-panels";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import {rehearsalControl,rehearsalTerm,rehearsalLabel,rehearsalLog,rehearsalError} from "@/lib/rehearsal/championship-language";
const sections=["Entries","Courts","Draw and scoring","Results"];
type Save={mode:Mode;steps:Step[]};
function restore(text:string|null,drill:Drill){
 if(!text)return null;
 const save=JSON.parse(text) as Save;
 if((save.mode!=="clean"&&save.mode!=="disrupted")||!Array.isArray(save.steps)||save.steps.length>24)return null;
 let state=beginChampionship(save.mode,drill);
 for(const step of save.steps){
  if(step!==state.step||step==="complete")return null;
  const next=commandChampionship(state,{type:step});
  if("error" in next)return null;
  state=next.value;
 }
 return {state,steps:save.steps};
}
function CourtContext({state,locale}:{state:Championship;locale:WaypointLocale}){
 const t=(en:string,zh:string)=>locale==="zh-Hans"?zh:en,label=(value:string)=>rehearsalLabel(locale,value);
 const [day,setDay]=useState(0),[court,setCourt]=useState(1);
 const lab=state.lab!,games=projection(lab);
 const shown=[...lab.schedule.slots.values()].filter(s=>s.day===day&&s.court===court).sort((a,b)=>a.start-b.start);
 return <details className="champ-card"><summary>{t("View the full court schedule","查看完整球场赛程")}</summary>
 <div className="champ-pickers">
 <label>{t("Day","日期")}<select value={day} onChange={e=>setDay(Number(e.target.value))}>{lab.fixture.days.map((d,i)=><option key={d} value={i}>{locale==="zh-Hans"?new Intl.DateTimeFormat("zh-CN",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(d+"T00:00:00Z")):dayLabel(d)}</option>)}</select></label>
 <label>{t("Court","球场")}<select value={court} onChange={e=>setCourt(Number(e.target.value))}>{lab.fixture.courts.map(c=><option key={c.id} value={c.id}>{label(c.name)}{c.id===1&&state.drill==="championship"?t(" · Livestream"," · 直播"):""}</option>)}</select></label>
 </div><p className="champ-muted">{t(shown.length+" slots on this court. Times belong to this rehearsal.","本球场共有"+shown.length+"个时段，均为演练时间。")}</p>
 <ul className="champ-list">{shown.map(slot=>{const p=games.get(slot.game),game=lab.draw.byId.get(slot.game)!,d=lab.draw.divisions.find(d=>d.id===game.division)!;
 return <li key={slot.id}><strong>{clock(slot.start)} · {label(d.name)}{game.team?t(" · Line "+(slot.line+1)," · 第"+(slot.line+1)+"场"):""}</strong>
 <span>{label(p?p.a.name+" vs "+p.b.name:game.stage)}</span>{lab.started?.has(slot.game)&&!lab.played.has(slot.game)&&<small>{t("In play","比赛中")}</small>}</li>;})}</ul>
 </details>;
}
export default function ChampionshipWorkspace({drill="championship",locale="en"}:{drill?:Drill;locale?:WaypointLocale}){
 const t=(en:string,zh:string)=>locale==="zh-Hans"?zh:en,label=(value:string)=>rehearsalLabel(locale,value),log=(value:string)=>rehearsalLog(locale,value);
 const matchDay=drill==="match-day";
 const key=matchDay?"wpu-match-day-cup-v1":"wpu-championship-rehearsal-v1";
 const [run,setRun]=useState<Championship>(),[steps,setSteps]=useState<Step[]>([]),[error,setError]=useState(""),[canSave,setCanSave]=useState(true);
 useEffect(()=>{const id=window.setTimeout(()=>{try{const saved=restore(localStorage.getItem(key),drill);if(saved){setRun(saved.state);setSteps(saved.steps);}}catch{setCanSave(false);}},0);return ()=>window.clearTimeout(id);},[key,drill]);
 function remember(value:Championship,nextSteps:Step[]){setRun(value);setSteps(nextSteps);setError("");try{localStorage.setItem(key,JSON.stringify({mode:value.mode,steps:nextSteps}));}catch{setCanSave(false);}}
 function start(mode:Mode){remember(beginChampionship(mode,drill),[]);}
 const control=run&&rehearsalControl(locale,run.step,drill);
 function advance(){if(!run||run.step==="complete")return;const result=commandChampionship(run,{type:run.step});if("error" in result){setError(result.error);return;}remember(result.value,[...steps,run.step]);}
 function exportResults(format:"csv"|"json"="csv"){
 if(!run?.published)return;const text=format==="csv"?championshipCSV(run.published):JSON.stringify({practiceOnly:true,edition:run.published,activity:run.log},null,2);
 const url=URL.createObjectURL(new Blob([text],{type:format==="csv"?"text/csv;charset=utf-8":"application/json"}));const a=document.createElement("a");a.href=url;a.download=(matchDay?"wpu-practice-match-day":"wpu-practice-championship")+"."+format;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <div className="champ">
 <header className="champ-intro"><p className="es-kicker">{t("Practice only · No sign-in","仅供演练 · 无需登录")}</p>
 <h1>{matchDay?t("Match Day Test Cup","比赛日测试杯"):t("Hive Championship rehearsal","锦标赛演练")}</h1>
 <p>{matchDay?t("Two days · Eight singles players · Eight doubles pairs · Two shared courts","两天 · 八名单打选手 · 八对双打组合 · 两块共用球场"):t("Two days · 120 fictional players · Five divisions · Seven shared courts","两天 · 120名虚构选手 · 五个组别 · 七块共用球场")}</p>
 <p>{matchDay?t("Run the guided practice on this device. Nothing is sent to Manshi Cup, real Passports or rankings.","在此设备上完成引导演练，不会修改受保护的历史赛事、真实护照或排名。"):t("Run the championship by yourself. The practice roles change as you go. Nothing here changes real events, Passports or rankings.","独立演练锦标赛，按步骤切换模拟角色。本演练不会修改真实赛事、护照或排名。")}</p></header>
 {!canSave&&<p className="champ-muted" role="status">{t("This browser may not keep your progress after you close the page.","关闭页面后，此浏览器可能无法保留演练进度。")}</p>}
 {!run&&matchDay?<section className="champ-card"><h2>{t("Run match day","演练比赛日")}</h2><p>{t("Start with confirmed fictional entries, handle a court delay, then correct and republish a practice final.","从虚构的已确认报名开始，处理球场延误，更正并重新发布演练决赛结果。")}</p>
 <button type="button" className="es-primary" onClick={()=>start("disrupted")}>{t("Start Match Day Test Cup","开始比赛日测试杯")}</button></section>:!run?
 <div className="champ-modes" aria-label={t("Choose a run","选择演练模式")}>
 <section className="champ-card"><h2>{t("Clean run","正常流程")}</h2><p>{t("Register, check in, schedule, score and publish the practice results.","报名、签到、安排赛程、计分并发布演练结果。")}</p><button className="es-primary" onClick={()=>start("clean")}>{t("Start clean run","开始正常流程")}</button></section>
 <section className="champ-card"><h2>{t("Disrupted run","异常情况演练")}</h2><p>{t("Handle a withdrawal, lineup rejection, court closure, score conflict and corrected results.","处理退赛、不合格阵容、球场关闭、比分冲突及赛果更正。")}</p><button className="es-primary" onClick={()=>start("disrupted")}>{t("Start disrupted run","开始异常情况演练")}</button></section>
 </div>:<>
 <nav className="champ-progress" aria-label={t("Championship progress","锦标赛演练进度")}><ol>{sections.map((section,i)=><li key={section} aria-current={rehearsalTerm(locale,section)===control!.section?"step":undefined}><span>{i+1}</span> {rehearsalTerm(locale,section)}</li>)}</ol></nav>
 <section className="champ-card champ-task" aria-label={t("Current task","当前任务")}>
 <div className="champ-task-header"><span className="es-pill">{matchDay?t("Match-day practice","比赛日演练"):run.mode==="clean"?t("Clean run","正常流程"):t("Disrupted run","异常情况演练")}</span><span className="champ-muted">{t("Acting as ","当前角色：")}{control!.role}</span></div>
 <h2>{run.step==="complete"?(matchDay?t("Match day complete","比赛日演练完成"):t("Championship complete","锦标赛演练完成")):control!.section}</h2><p>{control!.task}</p>
 {run.pending&&<p className="champ-note">{t("Doubles entry pending. The partner hasn’t confirmed yet.","双打报名待确认。搭档尚未接受邀请。")}</p>}
 {run.mode==="disrupted"&&run.step==="captain"&&<p className="champ-note">{t("The first sheet places a women’s pair in Men’s Doubles 35+. The system checks it before accepting a replacement.","首份名单将一对女子组合列入35岁以上男子双打。系统将先核查，再接受合格替补。")}</p>}
 {run.incident&&["prepareDelay","applyDelay"].includes(run.step)&&<p className="champ-note">{label("Court "+run.incident.slot.court)} · {clock(run.incident.slot.start)} · {t("In play.","比赛中。")} {matchDay?t("15-minute overrun.","延误15分钟。"):t("Court 5 is closed for the rest of this day.","5号球场今日剩余时段关闭。")}</p>}
 {run.step==="applyDelay"&&run.delay&&run.lab&&<CourtDelayReview state={run} locale={locale}/>}
 {run.step==="lockDraw"&&run.qualifiers&&<div className="champ-moves" aria-label={t("Qualification changes","晋级名单变化")}><div><strong>{t("Before correction","更正前")}</strong><ul>{run.qualifiers.before.map(row=><li key={row}>{label(row)}</li>)}</ul></div><div><strong>{t("After correction","更正后")}</strong><ul>{run.qualifiers.after.map(row=><li key={row}>{label(row)}</li>)}</ul></div></div>}
 {run.pendingCorrection&&<p className="champ-note">{t("Practice edition "+run.published?.number+" is still published. The corrected final is not visible in the published views yet.","当前仍发布演练版本"+run.published?.number+"。更正后的决赛暂未对外展示。")}</p>}
 {error&&<p className="es-error" role="alert">{rehearsalError(locale,error)}</p>}
 {run.step!=="complete"?<button type="button" className="es-primary" onClick={advance}>{control!.label}</button>:<div className="champ-pickers"><button type="button" className="es-primary" onClick={()=>exportResults()}>{t("Export practice results","导出演练赛果")}</button>
 {matchDay?<button type="button" className="es-secondary" onClick={()=>exportResults("json")}>{t("Export practice audit","导出演练审核记录")}</button>:<button type="button" className="es-secondary" onClick={()=>start(run.mode==="clean"?"disrupted":"clean")}>{run.mode==="clean"?t("Start disrupted run","开始异常情况演练"):t("Start clean run","开始正常流程")}</button>}</div>}
 {run.log.at(-1)&&<p className="champ-feedback" role="status">{log(run.log.at(-1)!)}</p>}</section>
 {run.delay&&run.lab&&!["applyDelay","prepareDelay"].includes(run.step)&&<aside className="champ-card champ-player" aria-label={t("Affected player's schedule","受影响选手的赛程")}><h2>{t("Player’s revised booking","选手的新比赛时间")}</h2><p><strong>{label(run.delay.player.name)}</strong> · {label(run.delay.player.move.label)}</p><p>{label(slotTime(run.lab,run.lab.schedule.slots.get(run.delay.player.move.id)??run.delay.player.move.after))}</p></aside>}
 {run.published&&<Outputs publication={run.published} locale={locale}/>}
 {run.lab&&<><p className="champ-muted">{t(run.lab.schedule.slots.size+" court slots · "+resultsFor(run.lab).size+" matches or team ties scored",run.lab.schedule.slots.size+"个球场时段 · "+resultsFor(run.lab).size+"场比赛或团体对抗已计分")}</p><CourtContext state={run} locale={locale}/></>}
 {!!run.log.length&&<details className="champ-card"><summary>{t("See the rehearsal log","查看演练记录")}</summary><ol className="champ-list">{run.log.map((item,i)=><li key={i}>{log(item)}</li>)}</ol></details>}
 <details className="champ-card champ-reset"><summary>{t("Reset rehearsal","重置演练")}</summary><p>{t("This clears the saved run on this device.","这将清除此设备保存的演练进度。")}</p><button type="button" className="es-secondary" onClick={()=>{setRun(undefined);setSteps([]);setError("");try{localStorage.removeItem(key);}catch{setCanSave(false);}}}>{t("Clear this run","清除本次演练")}</button></details>
 </>}
 </div>;
}
