"use client";

import {useCreatorLocale} from "./creator-locale";
import {defaultRotationConfig,type RotationConfig} from "@/lib/events/rotation-config";
import {seriesLabel,type MatchFormats} from "@/lib/tournaments/round-robin";
import { isManagedPilotEvent } from "@/lib/events/tournament-test-event";
import { useState } from "react";
import {
  changeDoublesCategory, changeSinglesCategory, divisionKinds, doublesCategoryLabel, doublesKinds, drawFormats, isDoublesKind, isSinglesKind, isStandaloneFormat,
  MAX_DIVISION_CAPACITY, MAX_DIVISION_NAME, MAX_DIVISIONS,
  newDivision, nextDivisionName, planDivisions, rankingTracks, singlesCategoryLabel, singlesKinds, tracksFor, validMinimumAge,
  type Division, type DivisionKind, type DrawFormat, type RankingTrack,
} from "@/lib/events/competition";
import {localizedDivisionName,type DisplayFields} from "@/lib/events/display-copy";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import { type EventDraft, type EventRecord } from "@/lib/events/model";
import { canSanctionDivision, tierLabel, type SanctionWorkspace } from "@/lib/events/sanction";
import { countbackNames, DEFAULT_POOL_SCORING } from "@/lib/tournaments/league";
import Sanctions from "./sanctions";
import VenuePicker from "./venue-picker";
import PoolScoringSettings from "./pool-scoring-settings";
import MatchFormatSettings from "./match-format-settings";
import { StartingScoreSettings } from "./starting-score";

type Update = <K extends keyof EventDraft>(key:K,value:EventDraft[K])=>void;
const kinds:readonly DivisionKind[]=[...singlesKinds,...doublesKinds,"rotational-doubles","team"];
const label=(kind:DivisionKind)=>isSinglesKind(kind)?singlesCategoryLabel(kind):isDoublesKind(kind)?doublesCategoryLabel(kind):divisionKinds[kind].label;
const agePresets=[null,35,50,60] as const;

export function BulkDivisions({existing,onAdd,embedded=false,oneTeam=false}:{existing:Division[];onAdd:(divisions:Division[])=>void;embedded?:boolean;oneTeam?:boolean}) {
  const {t,locale,newName}=useCreatorLocale();
  const [categories,setCategories]=useState<DivisionKind[]>([]);
  const [ages,setAges]=useState<(number|null)[]>([null]);
  const [skipped,setSkipped]=useState<string[]>([]);
  const names=[...existing];
  const rows=planDivisions(categories,ages,existing).map(d=>{const row={...d,name:newName(d,names)};names.push(row);return row;});
  const selected=rows.filter(d=>!skipped.includes(d.id));
  const available=MAX_DIVISIONS-existing.length;
  const categoriesAvailable=oneTeam&&existing.some(d=>d.kind==="team")?kinds.filter(kind=>kind!=="team"):kinds;
  const content=<div className="es-bulk-content">
      <fieldset className="es-choice-set"><legend>{t("Categories")}</legend><div className="es-choice-grid">
        {categoriesAvailable.map(kind=><label key={kind}><input type="checkbox" checked={categories.includes(kind)} onChange={e=>{
          setCategories(e.target.checked?[...categories,kind]:categories.filter(k=>k!==kind));
          setSkipped(keys=>keys.filter(key=>!key.startsWith(kind+":")));
        }}/>{t(label(kind))}</label>)}
      </div></fieldset>
      <fieldset className="es-choice-set"><legend>{t("Age brackets")}</legend><div className="es-choice-grid">
        {agePresets.map(age=><label key={age??"all"}><input type="checkbox" checked={ages.includes(age)} onChange={e=>{
          setAges(e.target.checked?[...ages,age]:ages.filter(a=>a!==age));
          setSkipped(keys=>keys.filter(key=>!key.endsWith(":"+(age??"all"))));
        }}/>{age===null?t("All ages"):age+"+"}</label>)}
      </div><p>{t("Minimum age is measured on the event date. Team presets use All ages.")}</p></fieldset>
      {rows.length>0?<fieldset className="es-choice-set"><legend>{locale==="zh-Hans"?"预览 · 已选 "+selected.length+" 个组别":"Preview · "+selected.length+" selected"}</legend><div className="es-choice-grid">
        {rows.map(d=><label key={d.id}><input type="checkbox" checked={!skipped.includes(d.id)} onChange={e=>setSkipped(e.target.checked?skipped.filter(k=>k!==d.id):[...skipped,d.id])}/>
          <span>{d.name}<small>{d.capacity} {t(divisionKinds[d.kind].units)}</small></span></label>)}
      </div></fieldset>:<p>{t("Select a category and an age bracket to preview divisions.")}</p>}
      {selected.length>available&&<p role="alert">{locale==="zh-Hans"?"此赛事最多还可选择 "+available+" 个组别。":"Choose up to "+available+" more divisions for this event."}</p>}
      <button type="button" className="es-primary" disabled={!selected.length||selected.length>available} onClick={()=>{
        onAdd(selected.map(d=>({...d,id:crypto.randomUUID()})));setCategories([]);setSkipped([]);
      }}>{locale==="zh-Hans"?"添加 "+(selected.length||"")+" 个组别至草稿":"Add "+(selected.length||"")+" "+(selected.length===1?"division":"divisions")+" to draft"}</button>
    </div>;
  return embedded?content:<details className="es-bulk"><summary>{t("Add multiple divisions")}</summary>{content}</details>;
}

export function CompetitionStatus({isPublic,liveCount=0,hasLocal=false}:{isPublic:boolean;liveCount?:number;hasLocal?:boolean}) {
  const {t,locale}=useCreatorLocale();
  return <dl className="es-comp-status" aria-label={t("Competition status")}>
    <div><dt>{t("Event page")}</dt><dd>{isPublic?t("Public"):t("Private draft")}</dd></div>
    <div><dt>{t("WPU sanction")}</dt><dd>{liveCount ? (locale==="zh-Hans"?liveCount+" 个已认证":liveCount+" sanctioned") : hasLocal ? t("T5 on publish") : t("Not sanctioned")}</dd></div>
  </dl>;
}

function EventLanguages({draft,change}:{draft:EventDraft;change:Update}){
 const {locale}=useCreatorLocale(),zh=locale==="zh-Hans";
 const [target,setTarget]=useState<WaypointLocale>(locale);
 const fields=draft.displayCopy?.[target]??{};
 const update=(key:keyof DisplayFields,value:string|Record<string,string>)=>change("displayCopy",{...draft.displayCopy,[target]:{...fields,[key]:value}});
 return <details className="es-comp-more"><summary>{zh?"赛事页面语言":"Event page languages"}</summary><div className="es-fields">
  <p>{zh?"填写对应语言的赛事名称、地点及介绍。显示文字与比赛数据相互独立，发布后生效。未填写的自定义名称将保留原文。":"Provide the event name, venue and introduction for each language. Display text is separate from competition data and takes effect on publication. Custom names without a translation retain their original wording."}</p>
  <label>{zh?"编辑语言":"Edit language"}<select value={target} onChange={e=>setTarget(e.target.value as WaypointLocale)}><option value="en">{zh?"英语":"English"}</option><option value="zh-Hans">{zh?"简体中文":"Simplified Chinese"}</option></select></label>
  <label>{zh?"显示名称":"Display title"}<input maxLength={100} value={fields.title??""} onChange={e=>update("title",e.target.value)}/></label>
  <label>{zh?"显示地点":"Display venue"}<input maxLength={160} value={fields.venue??""} onChange={e=>update("venue",e.target.value)}/></label>
  <label>{zh?"显示介绍":"Display introduction"}<textarea rows={3} maxLength={700} value={fields.description??""} onChange={e=>update("description",e.target.value)}/></label>
  {draft.divisions.map(d=><label key={d.id}>{zh?"组别名称":"Division name"} · {localizedDivisionName(d.name,locale,draft.displayCopy,d.id)}<input maxLength={100} value={fields.divisions?.[d.id]??""} onChange={e=>update("divisions",{...fields.divisions,[d.id]:e.target.value})}/></label>)}
 </div></details>;
}

export function EventDetails({draft,change,organisation,compact=false}:{draft:EventDraft;change:Update;organisation:string;compact?:boolean}) {
  const {t}=useCreatorLocale();
  const extra=<>
    <label>{t("Time zone")}<input list="es-timezones" maxLength={100} value={draft.timezone} onChange={e=>change("timezone",e.target.value)}/></label>
    <datalist id="es-timezones">{["UTC",...Intl.supportedValuesOf("timeZone")].map(z=><option key={z} value={z}/>)}</datalist>
    {draft.divisions.some(d=>d.kind==="team")&&<div className="es-fields">
      <label className="es-run-toggle"><input type="checkbox" checked={draft.showPublicTeamNames===true}
        onChange={e=>change("showPublicTeamNames",e.target.checked)}/>{t("Show team names on the public court board")}</label>
      <p>{t("Changing this takes effect when you publish. Player names and lineups are never added to the public board.")}</p>
    </div>}
    <label><span className="es-field-caption">{t("Public introduction")} <small>{t("Optional")}</small></span><textarea rows={3} maxLength={700} value={draft.description} onChange={e=>change("description",e.target.value)}/></label>
    <EventLanguages draft={draft} change={change}/>
  </>;
  const basics=<>
    <label>{t("Event name")}<input placeholder={t("Rally Day")} maxLength={100} value={draft.title} onChange={e=>change("title",e.target.value)}/></label>
    <label>{t("Date")}<input type="date" value={draft.date} onChange={e=>change("date",e.target.value)}/></label>
    <VenuePicker draft={draft} change={change} organisation={organisation}/>
  </>;
  return compact
    ? <section className="es-fields es-comp-basics" aria-labelledby="es-tournament-details">
        <h2 id="es-tournament-details">{t("Tournament details")}</h2>
        <div className="es-comp-field-row">{basics}</div>
        <details className="es-comp-more"><summary>{t("More event details")}</summary><div className="es-fields">{extra}</div></details>
      </section>
    : <aside className="es-fields es-details"><h2>{t("Event details")}</h2>{basics}{extra}</aside>;
}

export function divisionFormatPatch(division:Division,format:DrawFormat):Partial<Division> {
  if(division.kind==="rotational-doubles"||format==="rotational-doubles")return {};
  return {format,poolAdvance:format==="pools"?division.poolAdvance:undefined,knockoutSeeding:format==="pools"?division.knockoutSeeding:undefined,leagueScoring:format==="pools"||format==="round-robin"?division.leagueScoring:undefined};
}

export function DivisionDrawFormat({division,onChange,standalone=false}:{division:Division;standalone?:boolean;onChange:(format:DrawFormat)=>void}) {
  const {t,locale}=useCreatorLocale();
  if(division.kind==="rotational-doubles")return <p><strong>{t("Rotational doubles")}</strong> {t("· Individual standings, different partners every round.")}</p>;
  return <label>{t("Format")}<select aria-label={t("Format")} value={division.format} onChange={e=>onChange(e.target.value as DrawFormat)}>
    {Object.entries(drawFormats).filter(([value])=>value!=="rotational-doubles").map(([value,name])=><option key={value} value={value}>{t(name)}{division.kind==="team"||isStandaloneFormat(value)&&!standalone?(locale==="zh-Hans"?" — 仅限演练":" — rehearsal only"):""}</option>)}
  </select></label>;
}

export function DivisionRuleSummary({division}:{division:Division}){
  const {t,locale,game}=useCreatorLocale();
  if(division.kind==="rotational-doubles"&&division.rotation){
    const {rounds,courts,scoring,standings}=division.rotation;
    return <dl className="es-rule-summary"><div><dt>{t("Rounds")}</dt><dd>{rounds}</dd></div><div><dt>{t("Courts")}</dt><dd>{courts}</dd></div>
      <div><dt>{t("Scoring")}</dt><dd>{t(seriesLabel(scoring.bestOf))} · {game(scoring.settings)}</dd></div>
      <div><dt>{t("Individual standings")}</dt><dd>{standings==="win-rate"?t("Win rate, then point difference per match"):t("Most wins, then total point difference")}</dd></div></dl>;
  }
  const stages=division.format==="pools"?["pool","knockout"] as const:division.format==="round-robin"?["pool"] as const:["knockout"] as const;
  const scoring=division.leagueScoring;
  return <dl className="es-rule-summary">
    {division.format==="pools"&&<>
      <div><dt>{t("Who advances")}</dt><dd>{division.poolAdvance===1?t("Pool winners"):t("Top two from each pool")}</dd></div>
      <div><dt>{t("Knockout draw")}</dt><dd>{division.knockoutSeeding==="seeded"?t("Seeded + random"):division.knockoutSeeding==="crossover"?t("Fixed A–D / B–C crossover"):t("Full random")}</dd></div>
    </>}
    {(division.format==="pools"||division.format==="single-elimination")&&division.kind!=="team"&&<div><dt>{t("Third-place match")}</dt><dd>{division.matchFormats?.thirdPlace?t("Enabled · 3rd and 4th"):t("Not enabled")}</dd></div>}
    {stages.map(stage=><div key={stage}><dt>{stage==="pool"?t("Pool matches"):t("Knockout matches")}</dt><dd>{t(seriesLabel(division.matchFormats?.[stage]??1))} · {game(division.matchFormats?.rules?.[stage]??{target:division.startingScore?.gameTo??11})}</dd></div>)}
    {(division.format==="pools"||division.format==="round-robin")&&<div><dt>{t("Standings")}</dt>
      <dd>{scoring?.mode==="league"?(locale==="zh-Hans"?`胜 ${scoring.win} · 负 ${scoring.loss}`:`Win ${scoring.win} · loss ${scoring.loss}`):division.format==="pools"?t("Pool points"):t("Match wins")}
        {scoring?.countback?" · "+t(countbackNames[scoring.countback]):""}</dd></div>}
  </dl>;
}

function RotationRules({division,change,busy}:{division:Division;change:(patch:Partial<Division>)=>void;busy:boolean}){
  const {t}=useCreatorLocale();
  const config=division.rotation??defaultRotationConfig();
  const update=(patch:Partial<RotationConfig>)=>change({rotation:{...config,...patch}});
  const settings=config.scoring.settings;
  const changeSettings=(patch:Partial<typeof settings>)=>update({scoring:{...config.scoring,settings:{...settings,...patch}}});
  return <fieldset className="es-fields es-division-rules" disabled={busy}>
    <legend>{t("Rotation rules")}</legend>
    <p>{t("Players enter individually. Every round gives them a different partner; opponents vary as much as possible.")}</p>
    <div className="es-comp-edit-row">
      <label>{t("Number of rounds")}<input type="number" min={1} max={64} value={config.rounds}
        onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=1&&n<=64)update({rounds:n});}}/></label>
      <label>{t("Courts to use")}<select value={config.courts} onChange={e=>update({courts:Number(e.target.value)})}>
        {Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
    </div>
    <div className="es-comp-edit-row">
      <label>{t("Games per match")}<select value={config.scoring.bestOf} onChange={e=>update({scoring:{...config.scoring,bestOf:Number(e.target.value) as 1|3|5}})}>
        <option value={1}>{t("One game")}</option><option value={3}>{t("Best of 3")}</option><option value={5}>{t("Best of 5")}</option></select></label>
      <label>{t("Scoring")}<select value={settings.mode} onChange={e=>changeSettings({mode:e.target.value==="rally"?"rally":"side-out"})}>
        <option value="rally">{t("Rally scoring")}</option><option value="side-out">{t("Side-out scoring")}</option></select></label>
      <label>{t("Play to")}<input type="number" min={2} max={97} value={settings.target}
        onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=2&&n<=97)changeSettings({target:n,...(settings.cap!==undefined&&settings.cap<n?{cap:undefined}:{})});}}/></label>
      <label>{t("Win by")}<select value={settings.margin} onChange={e=>changeSettings({margin:Number(e.target.value)})}>
        {[1,2,3].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
    </div>
    <label>{t("Rank players by")}<select value={config.standings} onChange={e=>update({standings:e.target.value==="wins"?"wins":"win-rate"})}>
      <option value="win-rate">{t("Win rate (recommended when players rest)")}</option><option value="wins">{t("Most wins")}</option></select></label>
    <p>{t("Individual standings are not official WPU ranking points. Save privately; publication stays unavailable until the rotation desk is ready.")}</p>
  </fieldset>;
}
export function DivisionRules({division:d,change,saveScoring,scoringBusy=false}:{division:Division;change:(patch:Partial<Division>)=>void;saveScoring?:(formats:MatchFormats)=>void;scoringBusy?:boolean}){
  const {t,game}=useCreatorLocale();
  if(d.kind==="rotational-doubles")return <RotationRules division={d} change={change} busy={scoringBusy}/>;
  const stages=d.format==="pools"?["pool","knockout"] as const:d.format==="round-robin"?["pool"] as const:["knockout"] as const;
  return <section className="es-fields es-division-rules" aria-label={t("Division rules")}>
    <h3>{t("Division rules")}</h3>
    {d.format==="pools"&&<div className="es-comp-edit-row">
      <label>{t("Who advances?")}<select value={d.poolAdvance??2} onChange={e=>change(e.target.value==="1"?{poolAdvance:1,...(d.knockoutSeeding==="crossover"?{knockoutSeeding:"random"}:{})}:{poolAdvance:2})}>
        <option value={2}>{t("Top two from each pool")}</option><option value={1}>{t("Pool winners only")}</option>
      </select></label>
      <label>{t("Knockout draw")}<select value={d.knockoutSeeding??"random"} onChange={e=>change({knockoutSeeding:e.target.value==="seeded"?"seeded":e.target.value==="crossover"?"crossover":"random"})}>
        <option value="random">{t("Full random")}</option><option value="seeded">{t("Seeded + random")}</option>
        {(d.poolAdvance??2)===2&&<option value="crossover">{t("Fixed A–D / B–C crossover")}</option>}
      </select></label>
      {d.knockoutSeeding==="crossover"&&<p>{t("Use four pools. A first plays D second, B first plays C second, C first plays B second, and D first plays A second.")}</p>}
    </div>}
    {(d.format==="pools"||d.format==="single-elimination")&&d.kind!=="team"&&<fieldset className="es-fields es-rules-stage" disabled={scoringBusy}>
      <legend>{t("Medal and placement matches")}</legend>
      <label className="es-run-toggle"><input type="checkbox" checked={!!d.matchFormats?.thirdPlace} onChange={e=>{
        const matchFormats:MatchFormats={pool:1,knockout:1,...d.matchFormats,thirdPlace:e.target.checked?true:undefined};
        if(saveScoring)saveScoring(matchFormats);else change({matchFormats});
      }}/> {t("Play for third place")}</label>
      <div className="es-connected-columns">
        <div className="es-connected-surface"><strong>{t("Final")}</strong><p>{t("Semifinal winners → 1st and 2nd")}</p></div>
        {d.matchFormats?.thirdPlace&&<div className="es-connected-surface"><strong>{t("Bronze playoff")}</strong><p>{t("Semifinal losers → 3rd and 4th")}</p></div>}
      </div>
      <p>{d.matchFormats?.thirdPlace?t("Plan one additional match if both semifinals are played. Change its scoring in Match scoring below."):t("Enable a bronze playoff to determine third and fourth place when both semifinals have a match.")}</p>
    </fieldset>}
    <details className="es-group-editor-section"><summary>{t("Match scoring")} <small>{stages.map(stage=>
      t(stage==="pool"?"Pools":"Knockout")+" · "+t(seriesLabel(d.matchFormats?.[stage]??1))+" · "+game(d.matchFormats?.rules?.[stage]??{target:d.startingScore?.gameTo??11})
    ).join(" / ")}</small></summary>
      <MatchFormatSettings key={d.id+":"+d.format+":"+JSON.stringify(d.matchFormats)} current={d.matchFormats}
        handicapTarget={d.startingScore?.gameTo} allowKnockoutRounds={d.format==="pools"||d.format==="single-elimination"} showPlacementOption={false} stages={stages} busy={scoringBusy} onSave={saveScoring??(matchFormats=>change({matchFormats}))}/>
    </details>
    {(d.format==="round-robin"||d.format==="pools")&&<details className="es-group-editor-section"><summary>{t("Pool standings and ties")}</summary>
      {d.format==="round-robin"&&<label>{t("Rank by")}<select value={d.leagueScoring?"league":"wins"}
        onChange={e=>change({leagueScoring:e.target.value==="league"?{...DEFAULT_POOL_SCORING}:undefined})}>
        <option value="wins">{t("Most match wins")}</option><option value="league">{t("Pool points")}</option>
      </select></label>}
      {d.format==="round-robin"&&!d.leagueScoring&&<p>{t("Tied match wins are ordered by point difference.")}</p>}
      {(d.format==="pools"||d.leagueScoring)&&<PoolScoringSettings scoring={d.leagueScoring??DEFAULT_POOL_SCORING}
        onChange={leagueScoring=>change({leagueScoring})} legacyRule={t("Point difference, then the recorded draw for a pool tie.")}/>}
    </details>}
    <p>{saveScoring?t("Saving match rules applies them to upcoming matches when this division has a scoring desk. Started and scored matches keep their rules."):t("The event draft holds these scoring rules.")}</p>
  </section>;
}

export function DivisionEntryRules({division:d,date,change}:{division:Division;date:string;change:(patch:Partial<Division>)=>void}){
  const {t}=useCreatorLocale();
  const {entry}=d,tracks=tracksFor[d.kind];
  if(d.kind==="rotational-doubles")return <p>{t("Open individual entry. Official WPU ranking eligibility is not used for this format.")}</p>;
  return <>
    <label>{t("How do players qualify?")}<select value={entry.mode} onChange={e=>change({entry:e.target.value==="ranking"?{mode:"ranking",track:tracks.length===1?tracks[0]:null,minimum:null,cutoffDate:""}:{mode:"open"}})}>
      <option value="open">{t("Open entry")}</option><option value="ranking">{t("WPU ranking points")}</option>
    </select></label>
    {entry.mode==="ranking" && <>
      <div className="es-comp-edit-row es-comp-ranking-row">
        <label>{t("WPU leaderboard")}<select value={entry.track??""} onChange={e=>change({entry:{...entry,track:(e.target.value||null) as RankingTrack|null}})}>
          <option value="">{t("Choose a leaderboard")}</option>{tracks.map(track=><option key={track} value={track}>{t(rankingTracks[track])}</option>)}
        </select></label>
        <label>{t("Minimum WPU points")}<input type="number" inputMode="numeric" min={1} step={1} value={entry.minimum??""} onChange={e=>{const n=e.target.valueAsNumber;change({entry:{...entry,minimum:Number.isSafeInteger(n)&&n>=0?n:null}});}}/></label>
        <label>{t("Ranking cutoff date")}<input type="date" max={date||undefined} value={entry.cutoffDate} onChange={e=>change({entry:{...entry,cutoffDate:e.target.value}})}/></label>
      </div>
      <p className="es-comp-help">{isDoublesKind(d.kind)?t("Both partners must meet the minimum on their own.")+" ":""}{t("This shows the entry rule only. Eligibility checks begin with registration.")}</p>
    </>}
  </>;
}

export default function Competition({
  draft, change, organisation, isPublic, preview, event, ready, workspace, updateSanction, refreshSanction, sanctionError, selectedDivision, onSelectDivision, openTeamFormat, saveScoring, scoringBusy,
}: {draft:EventDraft;change:Update;organisation:string;isPublic:boolean;preview:()=>void;event:EventRecord|null;ready:boolean;workspace:SanctionWorkspace|undefined;
    updateSanction:(value:SanctionWorkspace)=>void;refreshSanction:()=>void;sanctionError:string;selectedDivision?:string;openTeamFormat?:(id:string)=>void;saveScoring?:(id:string,formats:MatchFormats)=>void;scoringBusy?:boolean;onSelectDivision?:(id:string)=>void}) {
  const {t,locale,entry,newName}=useCreatorLocale();
  const [localEditor,setEditing]=useState<string|null>(null);
  const [closedDivision,setClosedDivision]=useState<string>();
  const editing=selectedDivision===undefined?localEditor:selectedDivision!==closedDivision?selectedDivision:null;
  function editDivision(id:string|null){
    if(selectedDivision===undefined){setEditing(id);return;}
    setClosedDivision(id===null?selectedDivision:undefined);
    if(id)onSelectDivision?.(id);
  }
  const [announcement,setAnnouncement]=useState("");
  const atLimit=draft.divisions.length>=MAX_DIVISIONS;
  function add(kind:DivisionKind) {
    if (atLimit) return;
    const initial=newDivision(kind,crypto.randomUUID(),draft.divisions);
    const division={...initial,name:newName(initial,draft.divisions)};
    change("divisions",[...draft.divisions,division]);
    setAnnouncement(division.name+" added. You can preview or edit the division.");
  }
  function update(division:Division,patch:Partial<Division>) {
    change("divisions",draft.divisions.map(d=>d.id===division.id?{...d,...patch}:d));
  }
  function duplicate(division:Division) {
    if (atLimit) return;
    const name=nextDivisionName(division.name,draft.divisions);
    const clone={...division,id:crypto.randomUUID(),name};
    const index=draft.divisions.findIndex(d=>d.id===division.id);
    change("divisions",[...draft.divisions.slice(0,index+1),clone,...draft.divisions.slice(index+1)]);
    editDivision(clone.id);
    setAnnouncement(name+" added.");
  }
  return <div className="es-comp">
    <header className="es-comp-header">
      <div><p className="es-kicker">{t("Event Studio")}</p><h1>{t("Divisions")}</h1><p>{t("Set up the divisions players can enter. Add schedule highlights in Programme when you’re ready.")}</p></div>
      <CompetitionStatus isPublic={isPublic} liveCount={Object.keys(workspace?.live??{}).length} hasLocal={draft.divisions.some(d=>d.entry.mode==="open"&&canSanctionDivision(d))}/>
    </header>
    {selectedDivision===undefined&&<EventDetails draft={draft} change={change} organisation={organisation} compact/>}
    {!!draft.divisions.length && <section className="es-comp-section es-comp-list" aria-labelledby="es-divisions">
      <div className="es-comp-section-head"><h2 id="es-divisions">{t("Your divisions")} <span>{draft.divisions.length}</span></h2></div>
      {draft.divisions.map(d=>{
        const meta=divisionKinds[d.kind], isEditing=editing===d.id, title=d.name.trim() || t(meta.label);
        const requests=workspace?.requests.filter(r=>r.divisionId===d.id)??[];
        const latest=ready?requests.find(r=>r.matchesDraft):undefined, liveTier=workspace?.live[d.id];
        const plannedTier=ready?workspace?.preview[d.id]:undefined, participation=!canSanctionDivision(d);
        return <article className="es-comp-division" key={d.id}>
          <div className="es-comp-division-head">
            <div><p className="es-kicker">{t(meta.label)}</p><h3>{title}</h3>
              <p>{t(drawFormats[d.format])}{d.capacity===null?"":" · "+d.capacity+" "+t(meta.units)}</p>
              <p>{entry(d)}</p>
              <p className="es-division-sanction">
                {liveTier ? (locale==="zh-Hans"?"正式 · WPU 已认证 ":"Live · WPU-sanctioned ")+t(tierLabel(liveTier)) : plannedTier && plannedTier!=="T5" ?
                  (locale==="zh-Hans"?"已批准 · "+t(tierLabel(plannedTier))+" 发布后生效":"Approved · "+tierLabel(plannedTier)+" on publish") : d.entry.mode==="open"&&!participation?t("T5 Local on publish"):t("Not sanctioned")}
              </p>
              {participation && <p>{d.kind==="rotational-doubles"?t("Private preparation · No official ranking points"):t("Starting-score handicap · Participation only")}</p>}
              {latest?.status==="pending" && <p>{t(tierLabel(latest.tier))} · {locale==="zh-Hans"?"审核中":"Under review"}</p>}
              {latest?.status==="changes_requested" && <p><strong>{t(tierLabel(latest.tier))} · {locale==="zh-Hans"?"需修改。":"Changes requested."}</strong> {latest.note}</p>}
              {!latest && ready && requests.length>0 && !requests.some(r=>r.matchesDraft) &&
                <p>{t("Previous tier reviews were for different division details.")}</p>}
            </div>
            <button className="es-secondary" aria-expanded={isEditing} aria-label={t(isEditing?"Close":"Edit")+" "+title} onClick={()=>editDivision(isEditing?null:d.id)}>{isEditing?t("Done"):t("Edit")}</button>
          </div>
          {isEditing && <div className="es-fields es-comp-division-edit">
            {isSinglesKind(d.kind) && <label>{t("Singles category")}<select value={d.kind} onChange={e=>{
              if (isSinglesKind(e.target.value)) update(d,changeSinglesCategory(d,e.target.value,draft.divisions));
            }}>{singlesKinds.map(kind=><option key={kind} value={kind}>{t(singlesCategoryLabel(kind))}</option>)}</select></label>}
            {isDoublesKind(d.kind) && <label>{t("Doubles category")}<select value={d.kind} onChange={e=>{
              if (isDoublesKind(e.target.value)) update(d,changeDoublesCategory(d,e.target.value,draft.divisions));
            }}>
              {doublesKinds.map(kind=><option key={kind} value={kind}>{t(doublesCategoryLabel(kind))}</option>)}
            </select></label>}
            <label>{t("Division name")}<input maxLength={MAX_DIVISION_NAME} value={d.name} onChange={e=>update(d,{name:e.target.value})}/></label>
            <div className="es-comp-edit-row">
              {d.kind==="team"&&openTeamFormat?<div><p>{t("Team competition format is managed in the team desk.")}</p><button type="button" className="es-secondary" onClick={()=>openTeamFormat(d.id)}>{t("Manage team format")}</button></div>:<DivisionDrawFormat division={d} standalone={!!event&&isManagedPilotEvent(event.id)} onChange={format=>update(d,divisionFormatPatch(d,format))}/>}
              <label>{locale==="zh-Hans"?"容量（"+t(meta.units)+"）":"Capacity ("+meta.units+")"}<input type="number" inputMode="numeric" min={d.kind==="rotational-doubles"?4:2} max={d.kind==="rotational-doubles"?48:MAX_DIVISION_CAPACITY} step={1} value={d.capacity??""} onChange={e=>{const n=e.target.valueAsNumber;update(d,{capacity:Number.isSafeInteger(n)&&n>=0?n:null});}}/></label>
            </div>
            {d.kind!=="team"&&<DivisionRules division={d} scoringBusy={scoringBusy} saveScoring={saveScoring?formats=>saveScoring(d.id,formats):undefined} change={patch=>update(d,patch)}/>}
            {d.kind!=="team"&&<label>{t("Minimum age")} <small>{t("Optional · measured on the event date")}</small>
              <input type="number" inputMode="numeric" min={1} max={120} step={1} value={d.minimumAge??""} onChange={e=>{
                const n=e.target.valueAsNumber;if(e.target.value===""||validMinimumAge(n))update(d,{minimumAge:e.target.value===""?undefined:n});
              }}/></label>}
            <DivisionEntryRules division={d} date={draft.date} change={patch=>update(d,patch)}/>
            {d.kind==="doubles" && <StartingScoreSettings plan={d.startingScore} change={startingScore=>update(d,{startingScore,...(startingScore&&d.matchFormats?{matchFormats:{...d.matchFormats,rules:undefined}}:{})})}/>}
            <div className="es-comp-edit-actions">
              <button className="es-secondary" disabled={atLimit} onClick={()=>duplicate(d)}>{t("Duplicate division")}</button>
              <button className="es-back" onClick={()=>{change("divisions",draft.divisions.filter(other=>other.id!==d.id));editDivision(null);setAnnouncement(title+" removed.");}}>{t("Remove division")}</button>
            </div>
          </div>}
        </article>;
      })}
    </section>}
    {!!draft.divisions.length && <Sanctions key={event?.id??"new"} draft={draft} event={event} ready={ready} workspace={workspace} update={updateSanction}
      refresh={refreshSanction} loadError={sanctionError}/>}
    {selectedDivision!==undefined&&<EventDetails draft={draft} change={change} organisation={organisation} compact/>}
    <section className="es-comp-section" aria-labelledby="es-add-division">
      <div className="es-comp-section-head"><div><h2 id="es-add-division">{t("Add divisions")}</h2><p>{t("Pick one preset or build several from categories and age brackets.")}</p></div></div>
      {!atLimit&&<BulkDivisions existing={draft.divisions} onAdd={divisions=>{
        change("divisions",[...draft.divisions,...divisions]);setAnnouncement(divisions.length+" divisions added to the draft.");
      }}/>}
      <div className="es-comp-presets">
        {kinds.map(kind=><button key={kind} className="es-comp-preset" disabled={atLimit} onClick={()=>add(kind)}>
          <span className="es-comp-mark" aria-hidden="true">{isDoublesKind(kind)?"2":isSinglesKind(kind)?"1":"+"}</span><span><strong>{t(label(kind))}</strong>
          <small>{kind==="doubles"||kind==="singles"?t("No gender category"):t(divisionKinds[kind].description)}</small></span>
        </button>)}
      </div>
      {atLimit && <p>{locale==="zh-Hans"?"已达到 "+MAX_DIVISIONS+" 个组别上限。":"This event has reached the limit of "+MAX_DIVISIONS+" divisions."}</p>}
      <p role="status" className="es-sr-only">{announcement}</p>
    </section>
    <section className="es-comp-next">
      <div><h2>{t("See it as a player")}</h2><p>{t("Check the event details and entry rules. A preview doesn’t publish the page or open registration.")}</p></div>
      <button className="es-primary" onClick={preview}>{t("Preview as a player")}</button>
    </section>
  </div>;
}


