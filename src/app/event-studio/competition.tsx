import {defaultRotationConfig,type RotationConfig} from "@/lib/events/rotation-config";
import {gameRuleLabel} from "@/lib/events/starting-score";
import {seriesLabel,type MatchFormats} from "@/lib/tournaments/round-robin";
import { isManagedPilotEvent } from "@/lib/events/tournament-test-event";
import { useState } from "react";
import {
  changeDoublesCategory, changeSinglesCategory, describeEntry, divisionKinds, doublesCategoryLabel, doublesKinds, drawFormats, isDoublesKind, isSinglesKind, isStandaloneFormat,
  MAX_DIVISION_CAPACITY, MAX_DIVISION_NAME, MAX_DIVISIONS,
  newDivision, nextDivisionName, planDivisions, rankingTracks, singlesCategoryLabel, singlesKinds, tracksFor, validMinimumAge,
  type Division, type DivisionKind, type DrawFormat, type RankingTrack,
} from "@/lib/events/competition";
import { displayDate, type EventDraft, type EventRecord } from "@/lib/events/model";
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
  const [categories,setCategories]=useState<DivisionKind[]>([]);
  const [ages,setAges]=useState<(number|null)[]>([null]);
  const [skipped,setSkipped]=useState<string[]>([]);
  const rows=planDivisions(categories,ages,existing), selected=rows.filter(d=>!skipped.includes(d.id));
  const available=MAX_DIVISIONS-existing.length;
  const categoriesAvailable=oneTeam&&existing.some(d=>d.kind==="team")?kinds.filter(kind=>kind!=="team"):kinds;
  const content=<div className="es-bulk-content">
      <fieldset className="es-choice-set"><legend>Categories</legend><div className="es-choice-grid">
        {categoriesAvailable.map(kind=><label key={kind}><input type="checkbox" checked={categories.includes(kind)} onChange={e=>{
          setCategories(e.target.checked?[...categories,kind]:categories.filter(k=>k!==kind));
          setSkipped(keys=>keys.filter(key=>!key.startsWith(kind+":")));
        }}/>{label(kind)}</label>)}
      </div></fieldset>
      <fieldset className="es-choice-set"><legend>Age brackets</legend><div className="es-choice-grid">
        {agePresets.map(age=><label key={age??"all"}><input type="checkbox" checked={ages.includes(age)} onChange={e=>{
          setAges(e.target.checked?[...ages,age]:ages.filter(a=>a!==age));
          setSkipped(keys=>keys.filter(key=>!key.endsWith(":"+(age??"all"))));
        }}/>{age===null?"All ages":age+"+"}</label>)}
      </div><p>Minimum age is measured on the event date. Team presets use All ages.</p></fieldset>
      {rows.length>0?<fieldset className="es-choice-set"><legend>Preview · {selected.length} selected</legend><div className="es-choice-grid">
        {rows.map(d=><label key={d.id}><input type="checkbox" checked={!skipped.includes(d.id)} onChange={e=>setSkipped(e.target.checked?skipped.filter(k=>k!==d.id):[...skipped,d.id])}/>
          <span>{d.name}<small>{d.capacity} {divisionKinds[d.kind].units}</small></span></label>)}
      </div></fieldset>:<p>Select a category and an age bracket to preview divisions.</p>}
      {selected.length>available&&<p role="alert">Choose up to {available} more divisions for this event.</p>}
      <button type="button" className="es-primary" disabled={!selected.length||selected.length>available} onClick={()=>{
        onAdd(selected.map(d=>({...d,id:crypto.randomUUID()})));setCategories([]);setSkipped([]);
      }}>Add {selected.length||""} {selected.length===1?"division":"divisions"} to draft</button>
    </div>;
  return embedded?content:<details className="es-bulk"><summary>Add multiple divisions</summary>{content}</details>;
}

export function CompetitionStatus({isPublic,liveCount=0,hasLocal=false}:{isPublic:boolean;liveCount?:number;hasLocal?:boolean}) {
  return <dl className="es-comp-status" aria-label="Competition status">
    <div><dt>Event page</dt><dd>{isPublic?"Public":"Private draft"}</dd></div>
    <div><dt>WPU sanction</dt><dd>{liveCount ? liveCount+" sanctioned" : hasLocal ? "T5 on publish" : "Not sanctioned"}</dd></div>
  </dl>;
}

export function EventDetails({draft,change,organisation,compact=false}:{draft:EventDraft;change:Update;organisation:string;compact?:boolean}) {
  const extra=<>
    <label>Time zone<input list="es-timezones" maxLength={100} value={draft.timezone} onChange={e=>change("timezone",e.target.value)}/></label>
    <datalist id="es-timezones">{["UTC",...Intl.supportedValuesOf("timeZone")].map(z=><option key={z} value={z}/>)}</datalist>
    {draft.divisions.some(d=>d.kind==="team")&&<div className="es-fields">
      <label className="es-run-toggle"><input type="checkbox" checked={draft.showPublicTeamNames===true}
        onChange={e=>change("showPublicTeamNames",e.target.checked)}/>Show team names on the public court board</label>
      <p>Changing this takes effect when you publish. Player names and lineups are never added to the public board.</p>
    </div>}
    <label><span className="es-field-caption">Public introduction <small>Optional</small></span><textarea rows={3} maxLength={700} value={draft.description} onChange={e=>change("description",e.target.value)}/></label>
  </>;
  const basics=<>
    <label>Event name<input placeholder="Rally Day" maxLength={100} value={draft.title} onChange={e=>change("title",e.target.value)}/></label>
    <label>Date<input type="date" value={draft.date} onChange={e=>change("date",e.target.value)}/></label>
    <VenuePicker draft={draft} change={change} organisation={organisation}/>
  </>;
  return compact
    ? <section className="es-fields es-comp-basics" aria-labelledby="es-tournament-details">
        <h2 id="es-tournament-details">Tournament details</h2>
        <div className="es-comp-field-row">{basics}</div>
        <details className="es-comp-more"><summary>More event details</summary><div className="es-fields">{extra}</div></details>
      </section>
    : <aside className="es-fields es-details"><h2>Event details</h2>{basics}{extra}</aside>;
}

export function divisionFormatPatch(division:Division,format:DrawFormat):Partial<Division> {
  if(division.kind==="rotational-doubles"||format==="rotational-doubles")return {};
  return {format,poolAdvance:format==="pools"?division.poolAdvance:undefined,knockoutSeeding:format==="pools"?division.knockoutSeeding:undefined,leagueScoring:format==="pools"||format==="round-robin"?division.leagueScoring:undefined};
}

export function DivisionDrawFormat({division,onChange,standalone=false}:{division:Division;standalone?:boolean;onChange:(format:DrawFormat)=>void}) {
  if(division.kind==="rotational-doubles")return <p><strong>Rotational doubles</strong> · Individual standings, different partners every round.</p>;
  return <label>Format<select aria-label="Format" value={division.format} onChange={e=>onChange(e.target.value as DrawFormat)}>
    {Object.entries(drawFormats).filter(([value])=>value!=="rotational-doubles").map(([value,name])=><option key={value} value={value}>{name}{division.kind==="team"||isStandaloneFormat(value)&&!standalone?" — rehearsal only":""}</option>)}
  </select></label>;
}

export function DivisionRuleSummary({division}:{division:Division}){
  if(division.kind==="rotational-doubles"&&division.rotation){
    const {rounds,courts,scoring,standings}=division.rotation;
    return <dl className="es-rule-summary"><div><dt>Rounds</dt><dd>{rounds}</dd></div><div><dt>Courts</dt><dd>{courts}</dd></div>
      <div><dt>Scoring</dt><dd>{seriesLabel(scoring.bestOf)} · {gameRuleLabel(scoring.settings)}</dd></div>
      <div><dt>Individual standings</dt><dd>{standings==="win-rate"?"Win rate, then point difference per match":"Most wins, then total point difference"}</dd></div></dl>;
  }
  const stages=division.format==="pools"?["pool","knockout"] as const:division.format==="round-robin"?["pool"] as const:["knockout"] as const;
  const scoring=division.leagueScoring;
  return <dl className="es-rule-summary">
    {division.format==="pools"&&<>
      <div><dt>Who advances</dt><dd>{division.poolAdvance===1?"Pool winners":"Top two from each pool"}</dd></div>
      <div><dt>Knockout draw</dt><dd>{division.knockoutSeeding==="seeded"?"Seeded + random":division.knockoutSeeding==="crossover"?"Fixed A–D / B–C crossover":"Full random"}</dd></div>
    </>}
    {(division.format==="pools"||division.format==="single-elimination")&&division.kind!=="team"&&<div><dt>Third-place match</dt><dd>{division.matchFormats?.thirdPlace?"Enabled · 3rd and 4th":"Not enabled"}</dd></div>}
    {stages.map(stage=><div key={stage}><dt>{stage==="pool"?"Pool matches":"Knockout matches"}</dt><dd>{seriesLabel(division.matchFormats?.[stage]??1)} · {gameRuleLabel(division.matchFormats?.rules?.[stage]??{target:division.startingScore?.gameTo??11})}</dd></div>)}
    {(division.format==="pools"||division.format==="round-robin")&&<div><dt>Standings</dt>
      <dd>{scoring?.mode==="league"?`Win ${scoring.win} · loss ${scoring.loss}`:division.format==="pools"?"Pool points":"Match wins"}
        {scoring?.countback?" · "+countbackNames[scoring.countback]:""}</dd></div>}
  </dl>;
}

function RotationRules({division,change,busy}:{division:Division;change:(patch:Partial<Division>)=>void;busy:boolean}){
  const config=division.rotation??defaultRotationConfig();
  const update=(patch:Partial<RotationConfig>)=>change({rotation:{...config,...patch}});
  const settings=config.scoring.settings;
  const changeSettings=(patch:Partial<typeof settings>)=>update({scoring:{...config.scoring,settings:{...settings,...patch}}});
  return <fieldset className="es-fields es-division-rules" disabled={busy}>
    <legend>Rotation rules</legend>
    <p>Players enter individually. Every round gives them a different partner; opponents vary as much as possible.</p>
    <div className="es-comp-edit-row">
      <label>Number of rounds<input type="number" min={1} max={64} value={config.rounds}
        onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=1&&n<=64)update({rounds:n});}}/></label>
      <label>Courts to use<select value={config.courts} onChange={e=>update({courts:Number(e.target.value)})}>
        {Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
    </div>
    <div className="es-comp-edit-row">
      <label>Games per match<select value={config.scoring.bestOf} onChange={e=>update({scoring:{...config.scoring,bestOf:Number(e.target.value) as 1|3|5}})}>
        <option value={1}>One game</option><option value={3}>Best of 3</option><option value={5}>Best of 5</option></select></label>
      <label>Scoring<select value={settings.mode} onChange={e=>changeSettings({mode:e.target.value==="rally"?"rally":"side-out"})}>
        <option value="rally">Rally scoring</option><option value="side-out">Side-out scoring</option></select></label>
      <label>Play to<input type="number" min={2} max={97} value={settings.target}
        onChange={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=2&&n<=97)changeSettings({target:n,...(settings.cap!==undefined&&settings.cap<n?{cap:undefined}:{})});}}/></label>
      <label>Win by<select value={settings.margin} onChange={e=>changeSettings({margin:Number(e.target.value)})}>
        {[1,2,3].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
    </div>
    <label>Rank players by<select value={config.standings} onChange={e=>update({standings:e.target.value==="wins"?"wins":"win-rate"})}>
      <option value="win-rate">Win rate (recommended when players rest)</option><option value="wins">Most wins</option></select></label>
    <p>Individual standings are not official WPU ranking points. Save privately; publication stays unavailable until the rotation desk is ready.</p>
  </fieldset>;
}
export function DivisionRules({division:d,change,saveScoring,scoringBusy=false}:{division:Division;change:(patch:Partial<Division>)=>void;saveScoring?:(formats:MatchFormats)=>void;scoringBusy?:boolean}){
  if(d.kind==="rotational-doubles")return <RotationRules division={d} change={change} busy={scoringBusy}/>;
  const stages=d.format==="pools"?["pool","knockout"] as const:d.format==="round-robin"?["pool"] as const:["knockout"] as const;
  return <section className="es-fields es-division-rules" aria-label="Division rules">
    <h3>Division rules</h3>
    {d.format==="pools"&&<div className="es-comp-edit-row">
      <label>Who advances?<select value={d.poolAdvance??2} onChange={e=>change(e.target.value==="1"?{poolAdvance:1,...(d.knockoutSeeding==="crossover"?{knockoutSeeding:"random"}:{})}:{poolAdvance:2})}>
        <option value={2}>Top two from each pool</option><option value={1}>Pool winners only</option>
      </select></label>
      <label>Knockout draw<select value={d.knockoutSeeding??"random"} onChange={e=>change({knockoutSeeding:e.target.value==="seeded"?"seeded":e.target.value==="crossover"?"crossover":"random"})}>
        <option value="random">Full random</option><option value="seeded">Seeded + random</option>
        {(d.poolAdvance??2)===2&&<option value="crossover">Fixed A–D / B–C crossover</option>}
      </select></label>
      {d.knockoutSeeding==="crossover"&&<p>Use four pools. A first plays D second, B first plays C second, C first plays B second, and D first plays A second.</p>}
    </div>}
    {(d.format==="pools"||d.format==="single-elimination")&&d.kind!=="team"&&<fieldset className="es-fields es-rules-stage" disabled={scoringBusy}>
      <legend>Medal and placement matches</legend>
      <label className="es-run-toggle"><input type="checkbox" checked={!!d.matchFormats?.thirdPlace} onChange={e=>{
        const matchFormats:MatchFormats={pool:1,knockout:1,...d.matchFormats,thirdPlace:e.target.checked?true:undefined};
        if(saveScoring)saveScoring(matchFormats);else change({matchFormats});
      }}/> Play for third place</label>
      <div className="es-connected-columns">
        <div className="es-connected-surface"><strong>Final</strong><p>Semifinal winners → 1st and 2nd</p></div>
        {d.matchFormats?.thirdPlace&&<div className="es-connected-surface"><strong>Bronze playoff</strong><p>Semifinal losers → 3rd and 4th</p></div>}
      </div>
      <p>{d.matchFormats?.thirdPlace?"Plan one additional match if both semifinals are played. Change its scoring in Match scoring below.":"Enable a bronze playoff to determine third and fourth place when both semifinals have a match."}</p>
    </fieldset>}
    <details className="es-group-editor-section"><summary>Match scoring <small>{stages.map(stage=>
      (stage==="pool"?"Pools":"Knockout")+" · "+seriesLabel(d.matchFormats?.[stage]??1)+" · "+gameRuleLabel(d.matchFormats?.rules?.[stage]??{target:d.startingScore?.gameTo??11})
    ).join(" / ")}</small></summary>
      <MatchFormatSettings key={d.id+":"+d.format+":"+JSON.stringify(d.matchFormats)} current={d.matchFormats}
        handicapTarget={d.startingScore?.gameTo} allowKnockoutRounds={d.format==="pools"||d.format==="single-elimination"} showPlacementOption={false} stages={stages} busy={scoringBusy} onSave={saveScoring??(matchFormats=>change({matchFormats}))}/>
    </details>
    {(d.format==="round-robin"||d.format==="pools")&&<details className="es-group-editor-section"><summary>Pool standings and ties</summary>
      {d.format==="round-robin"&&<label>Rank by<select value={d.leagueScoring?"league":"wins"}
        onChange={e=>change({leagueScoring:e.target.value==="league"?{...DEFAULT_POOL_SCORING}:undefined})}>
        <option value="wins">Most match wins</option><option value="league">Pool points</option>
      </select></label>}
      {d.format==="round-robin"&&!d.leagueScoring&&<p>Tied match wins are ordered by point difference.</p>}
      {(d.format==="pools"||d.leagueScoring)&&<PoolScoringSettings scoring={d.leagueScoring??DEFAULT_POOL_SCORING}
        onChange={leagueScoring=>change({leagueScoring})} legacyRule="Point difference, then the recorded draw for a pool tie."/>}
    </details>}
    <p>{saveScoring?"Saving match rules applies them to upcoming matches when this division has a scoring desk. Started and scored matches keep their rules.":"The event draft holds these scoring rules."}</p>
  </section>;
}

export function DivisionEntryRules({division:d,date,change}:{division:Division;date:string;change:(patch:Partial<Division>)=>void}){
  const {entry}=d,tracks=tracksFor[d.kind];
  if(d.kind==="rotational-doubles")return <p>Open individual entry. Official WPU ranking eligibility is not used for this format.</p>;
  return <>
    <label>How do players qualify?<select value={entry.mode} onChange={e=>change({entry:e.target.value==="ranking"?{mode:"ranking",track:tracks.length===1?tracks[0]:null,minimum:null,cutoffDate:""}:{mode:"open"}})}>
      <option value="open">Open entry</option><option value="ranking">WPU ranking points</option>
    </select></label>
    {entry.mode==="ranking" && <>
      <div className="es-comp-edit-row es-comp-ranking-row">
        <label>WPU leaderboard<select value={entry.track??""} onChange={e=>change({entry:{...entry,track:(e.target.value||null) as RankingTrack|null}})}>
          <option value="">Choose a leaderboard</option>{tracks.map(track=><option key={track} value={track}>{rankingTracks[track]}</option>)}
        </select></label>
        <label>Minimum WPU points<input type="number" inputMode="numeric" min={1} step={1} value={entry.minimum??""} onChange={e=>{const n=e.target.valueAsNumber;change({entry:{...entry,minimum:Number.isSafeInteger(n)&&n>=0?n:null}});}}/></label>
        <label>Ranking cutoff date<input type="date" max={date||undefined} value={entry.cutoffDate} onChange={e=>change({entry:{...entry,cutoffDate:e.target.value}})}/></label>
      </div>
      <p className="es-comp-help">{isDoublesKind(d.kind)?"Both partners must meet the minimum on their own. ":""}This shows the entry rule only. Eligibility checks begin with registration.</p>
    </>}
  </>;
}

export default function Competition({
  draft, change, organisation, isPublic, preview, event, ready, workspace, updateSanction, refreshSanction, sanctionError, selectedDivision, onSelectDivision, openTeamFormat, saveScoring, scoringBusy,
}: {draft:EventDraft;change:Update;organisation:string;isPublic:boolean;preview:()=>void;event:EventRecord|null;ready:boolean;workspace:SanctionWorkspace|undefined;
    updateSanction:(value:SanctionWorkspace)=>void;refreshSanction:()=>void;sanctionError:string;selectedDivision?:string;openTeamFormat?:(id:string)=>void;saveScoring?:(id:string,formats:MatchFormats)=>void;scoringBusy?:boolean;onSelectDivision?:(id:string)=>void}) {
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
    const division=newDivision(kind,crypto.randomUUID(),draft.divisions);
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
      <div><p className="es-kicker">Event Studio</p><h1>Divisions</h1><p>Set up the divisions players can enter. Add schedule highlights in Programme when you’re ready.</p></div>
      <CompetitionStatus isPublic={isPublic} liveCount={Object.keys(workspace?.live??{}).length} hasLocal={draft.divisions.some(d=>d.entry.mode==="open"&&canSanctionDivision(d))}/>
    </header>
    {selectedDivision===undefined&&<EventDetails draft={draft} change={change} organisation={organisation} compact/>}
    {!!draft.divisions.length && <section className="es-comp-section es-comp-list" aria-labelledby="es-divisions">
      <div className="es-comp-section-head"><h2 id="es-divisions">Your divisions <span>{draft.divisions.length}</span></h2></div>
      {draft.divisions.map(d=>{
        const meta=divisionKinds[d.kind], isEditing=editing===d.id, title=d.name.trim() || meta.label;
        const requests=workspace?.requests.filter(r=>r.divisionId===d.id)??[];
        const latest=ready?requests.find(r=>r.matchesDraft):undefined, liveTier=workspace?.live[d.id];
        const plannedTier=ready?workspace?.preview[d.id]:undefined, participation=!canSanctionDivision(d);
        return <article className="es-comp-division" key={d.id}>
          <div className="es-comp-division-head">
            <div><p className="es-kicker">{meta.label}</p><h3>{title}</h3>
              <p>{drawFormats[d.format]}{d.capacity===null?"":" · "+d.capacity+" "+meta.units}</p>
              <p>{describeEntry(d,displayDate)}</p>
              <p className="es-division-sanction">
                {liveTier ? "Live · WPU-sanctioned "+tierLabel(liveTier) : plannedTier && plannedTier!=="T5" ?
                  "Approved · "+tierLabel(plannedTier)+" on publish" : d.entry.mode==="open"&&!participation?"T5 Local on publish":"Not sanctioned"}
              </p>
              {participation && <p>{d.kind==="rotational-doubles"?"Private preparation · No official ranking points":"Starting-score handicap · Participation only"}</p>}
              {latest?.status==="pending" && <p>{tierLabel(latest.tier)} · Under review</p>}
              {latest?.status==="changes_requested" && <p><strong>{tierLabel(latest.tier)} · Changes requested.</strong> {latest.note}</p>}
              {!latest && ready && requests.length>0 && !requests.some(r=>r.matchesDraft) &&
                <p>Previous tier reviews were for different division details.</p>}
            </div>
            <button className="es-secondary" aria-expanded={isEditing} aria-label={(isEditing?"Close ":"Edit ")+title} onClick={()=>editDivision(isEditing?null:d.id)}>{isEditing?"Done":"Edit"}</button>
          </div>
          {isEditing && <div className="es-fields es-comp-division-edit">
            {isSinglesKind(d.kind) && <label>Singles category<select value={d.kind} onChange={e=>{
              if (isSinglesKind(e.target.value)) update(d,changeSinglesCategory(d,e.target.value,draft.divisions));
            }}>{singlesKinds.map(kind=><option key={kind} value={kind}>{singlesCategoryLabel(kind)}</option>)}</select></label>}
            {isDoublesKind(d.kind) && <label>Doubles category<select value={d.kind} onChange={e=>{
              if (isDoublesKind(e.target.value)) update(d,changeDoublesCategory(d,e.target.value,draft.divisions));
            }}>
              {doublesKinds.map(kind=><option key={kind} value={kind}>{doublesCategoryLabel(kind)}</option>)}
            </select></label>}
            <label>Division name<input maxLength={MAX_DIVISION_NAME} value={d.name} onChange={e=>update(d,{name:e.target.value})}/></label>
            <div className="es-comp-edit-row">
              {d.kind==="team"&&openTeamFormat?<div><p>Team competition format is managed in the team desk.</p><button type="button" className="es-secondary" onClick={()=>openTeamFormat(d.id)}>Manage team format</button></div>:<DivisionDrawFormat division={d} standalone={!!event&&isManagedPilotEvent(event.id)} onChange={format=>update(d,divisionFormatPatch(d,format))}/>}
              <label>Capacity ({meta.units})<input type="number" inputMode="numeric" min={d.kind==="rotational-doubles"?4:2} max={d.kind==="rotational-doubles"?48:MAX_DIVISION_CAPACITY} step={1} value={d.capacity??""} onChange={e=>{const n=e.target.valueAsNumber;update(d,{capacity:Number.isSafeInteger(n)&&n>=0?n:null});}}/></label>
            </div>
            {d.kind!=="team"&&<DivisionRules division={d} scoringBusy={scoringBusy} saveScoring={saveScoring?formats=>saveScoring(d.id,formats):undefined} change={patch=>update(d,patch)}/>}
            {d.kind!=="team"&&<label>Minimum age <small>Optional · measured on the event date</small>
              <input type="number" inputMode="numeric" min={1} max={120} step={1} value={d.minimumAge??""} onChange={e=>{
                const n=e.target.valueAsNumber;if(e.target.value===""||validMinimumAge(n))update(d,{minimumAge:e.target.value===""?undefined:n});
              }}/></label>}
            <DivisionEntryRules division={d} date={draft.date} change={patch=>update(d,patch)}/>
            {d.kind==="doubles" && <StartingScoreSettings plan={d.startingScore} change={startingScore=>update(d,{startingScore,...(startingScore&&d.matchFormats?{matchFormats:{...d.matchFormats,rules:undefined}}:{})})}/>}
            <div className="es-comp-edit-actions">
              <button className="es-secondary" disabled={atLimit} onClick={()=>duplicate(d)}>Duplicate division</button>
              <button className="es-back" onClick={()=>{change("divisions",draft.divisions.filter(other=>other.id!==d.id));editDivision(null);setAnnouncement(title+" removed.");}}>Remove division</button>
            </div>
          </div>}
        </article>;
      })}
    </section>}
    {!!draft.divisions.length && <Sanctions key={event?.id??"new"} draft={draft} event={event} ready={ready} workspace={workspace} update={updateSanction}
      refresh={refreshSanction} loadError={sanctionError}/>}
    {selectedDivision!==undefined&&<EventDetails draft={draft} change={change} organisation={organisation} compact/>}
    <section className="es-comp-section" aria-labelledby="es-add-division">
      <div className="es-comp-section-head"><div><h2 id="es-add-division">Add divisions</h2><p>Pick one preset or build several from categories and age brackets.</p></div></div>
      {!atLimit&&<BulkDivisions existing={draft.divisions} onAdd={divisions=>{
        change("divisions",[...draft.divisions,...divisions]);setAnnouncement(divisions.length+" divisions added to the draft.");
      }}/>}
      <div className="es-comp-presets">
        {kinds.map(kind=><button key={kind} className="es-comp-preset" disabled={atLimit} onClick={()=>add(kind)}>
          <span className="es-comp-mark" aria-hidden="true">{isDoublesKind(kind)?"2":isSinglesKind(kind)?"1":"+"}</span><span><strong>{label(kind)}</strong>
          <small>{kind==="doubles"||kind==="singles"?"No gender category":divisionKinds[kind].description}</small></span>
        </button>)}
      </div>
      {atLimit && <p>This event has reached the limit of {MAX_DIVISIONS} divisions.</p>}
      <p role="status" className="es-sr-only">{announcement}</p>
    </section>
    <section className="es-comp-next">
      <div><h2>See it as a player</h2><p>Check the event details and entry rules. A preview doesn’t publish the page or open registration.</p></div>
      <button className="es-primary" onClick={preview}>Preview as a player</button>
    </section>
  </div>;
}


