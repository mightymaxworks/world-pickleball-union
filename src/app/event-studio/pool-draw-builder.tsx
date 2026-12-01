"use client";

import { allowDrag, readDrag, startDrag } from "@/lib/scheduling/move-input";
import { useState, type FormEvent, type ReactNode } from "react";
import { bracketSize, drawModes, earliestPoolRematch, firstOpponents, opponentOptions, qualifierKey, seededRanks, slotLabel, swapBracket, validateBracket, type DrawMode, type PoolMethod, type Seat } from "@/lib/rehearsal/pool-draw";
import { poolReceipt, pointsOf, previewQualifiers, type PoolSettings } from "@/lib/rehearsal/pool-plan";
import { type Division, type Group, type Result } from "@/lib/rehearsal/draw";
import { divisionHasStarted, poolQualifiers, type Rehearsal } from "@/lib/rehearsal/session";

type Props={startOnKnockout?:boolean;lockAboveBracket?:boolean;lab:Rehearsal;division:Division;played:Map<string,Result>;groups:Group[];
  poolTable:ReactNode;stageView?:BuilderView;onStageView?:(view:BuilderView)=>void;poolActions?:ReactNode;knockoutContent?:ReactNode;onStart:()=>void;onUpdate:(settings:PoolSettings,count:number,seats?:Seat[],reseed?:boolean)=>void;
  onLock:()=>void;onWithdraw:(entry:string)=>void};
export type BuilderView="pools"|"draw"|"options";
const fmt=(n:number)=>n.toLocaleString("en-GB");

export default function PoolDrawBuilder(props:Props){
  const {division,groups,onStart}=props;
  const [localView,setLocalView]=useState<BuilderView>(props.startOnKnockout?"draw":"pools");
  const plan=division.poolPlan;
  if(!groups.length)return null;
  if(!plan)return <section className="rh-panel rh-pool-builder"><h3>Pool-to-knockout builder</h3>
    <p>Try seeded, random and manual draws without changing the tournament.</p>
    <button type="button" className="es-secondary rh-guide-inline" onClick={onStart}>Open pool draw builder</button></section>;
  return <Builder {...props} view={props.stageView??localView} onView={props.onStageView??setLocalView} key={JSON.stringify([plan.settings,plan.manual,plan.certified?.seed,plan.lateWithdrawal])}/>;
}
function Builder({lab,division,played,groups,poolTable,onUpdate,onLock,onWithdraw,view,onView,lockAboveBracket,poolActions,knockoutContent,onStageView}:Props&{view:BuilderView;onView:(view:BuilderView)=>void}){
  const plan=division.poolPlan!, {settings,certified}=plan, locked=!!certified;
  const [method,setMethod]=useState(settings.method);
  const [count,setCount]=useState(groups.length);
  const [advance,setAdvance]=useState(settings.advance);
  const [target,setTarget]=useState("0:1");
  const [check,setCheck]=useState<{options:string[];exact:boolean}>();
  const [checking,setChecking]=useState(false);
  const [pointsError,setPointsError]=useState("");
  const [withdraw,setWithdraw]=useState("");
  const rankings=poolQualifiers(lab,division,played);
  const qualifiers=certified?.qualifiers??rankings?.qualifiers??previewQualifiers(division,settings);
  const available=qualifiers.map(qualifierKey), key=available.includes(target)?target:available[0];
  const missingPoints=rankings?.qualifiers.filter(q=>q.place===1&&q.points===undefined).length??0;
  const size=qualifiers.length>=2?bracketSize(qualifiers.length):0, byes=size?size-qualifiers.length:0;
  const max=Math.max(1,Math.floor(division.entries.length/3));
  const uneven=new Set(groups.map(g=>g.entries.length)).size>1;
  const withdrawable=division.entries.filter(e=>!locked||certified.entries.includes(e.id));
  const receipt=poolReceipt(division);
  const changed=count!==groups.length||advance!==settings.advance||method!==settings.method;
  const manual=settings.mode==="manual";
  const latestSeats=manual?plan.manual:plan.layout?.seats;
  const present=latestSeats?.filter(Boolean).length===available.length&&latestSeats?.length===size;
  const previewQuals=previewQualifiers(division,settings);
  const slotNames=new Map(certified?.qualifiers.map((q,i)=>[qualifierKey(q),lab.draw.entries.get(certified.entries[i])?.name]));
  const shownSeeds=settings.mode==="seeded"?new Map([...seededRanks(certified?.qualifiers??previewQuals,certified?.seed??settings.seed)]
    .filter(([key])=>key.endsWith(":1"))):new Map<string,number>();
  const isForced=!manual&&available.length===4&&groups.length===2&&settings.advance===2;
  function configure(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const reseed=count!==groups.length||method!==settings.method&&method!=="manual";
    onUpdate({...settings,method,advance},count,!reseed&&advance===settings.advance?plan.manual:undefined,reseed);
  }
  function savePoints(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const data=new FormData(e.currentTarget), lines=String(data.get("ranking-points")??"").split(/\r?\n/).filter(x=>x.trim());
    const points:Record<string,number>={};
    for(const row of lines){
      const [entry,value,...more]=row.trim().split(/\s*,\s*|\t+/), item=division.entries[Number(entry)-1];
      if(more.length||!item||!/^\d+$/.test(entry)||!/^\d+$/.test(value??"")||!Number.isSafeInteger(Number(value))||item.id in points){
        setPointsError("Enter one line per entry as number,points. Check entry numbers, whole points and duplicate rows.");return;
      }
      points[item.id]=Number(value);
    }
    setPointsError("");onUpdate({...settings,points,pointsCutoff:String(data.get("points-cutoff")??"")||undefined},groups.length,plan.manual);
  }
  function against(){
    if(!key||!plan.layout)return;
    const drawMode=settings.mode;
    if(drawMode==="manual"){
      const options=firstOpponents(plan.layout.seats,key);
      setCheck({options,exact:true});return;
    }
    const layout=plan.layout;
    setChecking(true);
    window.setTimeout(()=>{
      try{
        // A planned seed order uses the preview inputs. A completed rehearsal
        // uses the actual pool finishing positions and entered ranking points.
        const inputs=certified?.qualifiers??previewQuals;
        setCheck(opponentOptions(inputs,drawMode,certified?.seed??settings.seed,layout,key));
      }finally {setChecking(false);}
    },20);
  }
  return <section className={"rh-panel rh-pool-builder"+(onStageView?" es-rehearsal-stages":"")} aria-label="Pool-to-knockout draw builder">
    {!onStageView&&<div><p className="es-kicker">Private rehearsal · {locked?"Draw locked":"Planning preview"}</p><h3>Pool-to-knockout builder</h3>
      <p>{locked?"Pool standings and knockout slots are locked in this rehearsal. Use Undo to revisit the draw.":"Check your pools first, then set up the knockout."}</p></div>}
    {view==="pools"&&poolActions}
    <nav className="rh-tabs rh-pool-tabs" aria-label="Pool draw builder views">
      {([["pools",onStageView?"Pool stage":"Pool table"],["draw","Knockout"],["options","More options"]] as const).map(([key,label])=><button type="button"
        key={key} className="es-section-tab" aria-pressed={view===key} onClick={()=>onView(key)}>{label}</button>)}
    </nav>
    {view==="pools"&&<>
      {poolTable}
    {!locked&&!divisionHasStarted(lab,division.id)&&<details><summary>Change pool setup</summary><form className="rh-inputs rh-pool-form" onSubmit={configure}>
      <label>Number of pools<input type="number" min={1} max={max} value={count} disabled={method==="manual"} onChange={e=>setCount(e.target.valueAsNumber||0)} required/></label>
      <label>Pool placement<select value={method} onChange={e=>{const next=e.target.value as PoolMethod;setMethod(next);if(next==="manual")setCount(groups.length);}}>
        <option value="snake">Snake seeding</option><option value="pots">Draw within seed pots</option><option value="manual">Place entries manually</option></select></label>
      <label>Advance per pool<select value={advance} onChange={e=>setAdvance(Number(e.target.value) as 1|2)}><option value={2}>Top two</option><option value={1}>Winner only</option></select></label>
      <button type="submit" className="es-primary" disabled={!changed}>Preview changes</button>
      {settings.method!=="manual"&&!settings.withdrew&&<button type="button" className="es-secondary" disabled={changed}
        onClick={()=>onUpdate(settings,groups.length,undefined,true)}>Rebuild pools from points</button>}
    </form></details>}
    <details><summary>Check pool sizes and match counts</summary>
      {uneven&&<p>Pool sizes differ. The number of opponents and the share of each pool advancing may not be the same.</p>}
      <ul>{groups.map(g=><li key={g.id}>{g.name} · {g.entries.length} entries · {g.games.length} matches · {g.qualify} advance
        {g.entries.length%2!==0?" · One entry rests each round":""}{g.ineligible?" · Withdrawal recorded":""}</li>)}</ul>
      {division.matchFormats?<p>Ties use total point difference across all games, then a recorded draw if still tied. A series counts as one match.</p>:<p>Standings use wins, head-to-head for two tied entries, then a mini-table for larger ties. The mini-table uses wins, point difference capped at 10 per match, then a recorded lot.</p>}
    </details>
      {!onStageView&&<button type="button" className="es-primary rh-guide-inline" onClick={()=>onView("draw")}>View knockout</button>}
    </>}
    {view==="draw"&&<>
      {knockoutContent}
      <p className="rh-pool-totals"><strong>{fmt(qualifiers.length)} qualifiers</strong> · {fmt(size)} slots · {fmt(byes)} byes · {fmt(Math.max(0,qualifiers.length-size/2))} opening matches</p>
      {!locked&&<div className="rh-inputs"><label>Knockout mode<select value={settings.mode} onChange={e=>onUpdate({...settings,mode:e.target.value as DrawMode},groups.length)}>
        {Object.entries(drawModes).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
        {settings.mode==="seeded"&&lab.fixture.entryMode==="confirmed"&&<button type="button" className="es-secondary" onClick={()=>onView("options")}>Enter ranking points</button>}
      </div>}
      <p>{settings.mode==="seeded"&&(!locked||plan.layout?.byePolicy==="seeded-priority")?"The highest knockout seeds get the available byes. Pool winners rank ahead of runners-up.":"Pool winners have priority for byes, but a bye is not guaranteed."}</p>
    <div className="rh-pool-lock">
      {!locked?(!lockAboveBracket&&<><h4>Lock rehearsal draw</h4>
        <p>{rankings?"Pool results are complete. Check the standings before locking.": "Use Play next round or Run available matches to finish the pools. The knockout won’t play until you lock its draw."}</p>
        {missingPoints>0&&settings.mode==="seeded"&&<p className="rh-attention">Frozen points are missing for {missingPoints} pool {missingPoints===1?"winner":"winners"}. Enter points or choose Full Random.</p>}
        <button type="button" className="es-primary rh-guide-inline" disabled={!rankings||!plan.layout||settings.mode==="seeded"&&missingPoints>0||changed} onClick={onLock}>Lock this rehearsal draw</button>
      </>):<><p role="status">Draw locked in rehearsal. You can now play the knockout.</p>
        <details><summary>See reproducible draw record</summary><pre>{JSON.stringify(receipt,null,2)}</pre></details></>}
    </div>
    {plan.layout?.byeLot===false&&<p className="rh-attention">No independent bye lottery could be verified within the rehearsal search limit. This preview uses a checked allocation subject to the draw constraints.</p>}
    {plan.layout&&earliestPoolRematch(plan.layout.seats)&&<p className={plan.layout.split?"rh-note":"rh-attention"}>
      Earliest possible same-pool rematch · {earliestPoolRematch(plan.layout.seats)}. The first played match, including after a bye, is checked separately.</p>}
    {plan.issue&&<p className="rh-attention" role="status">{plan.issue}</p>}
    {isForced&&<p className="rh-attention"><strong>Fixed matchups under these rules.</strong> With two pools and top two advancing, the protected cross-pool winner-versus-runner-up draw has one possible opponent per slot. A manual layout can choose a different policy.</p>}
    {present&&latestSeats&&<details open={manual||locked||undefined}><summary>{manual&&!locked?"Place knockout slots":"See knockout slots"}</summary>
      <BracketSeats seats={latestSeats} editable={manual&&!locked} available={available} qualifiers={qualifiers} names={slotNames}
        shownSeeds={shownSeeds}
        onApply={seats=>onUpdate(settings,groups.length,seats)}/>
    </details>}
    {manual&&!locked&&(!present||plan.issue)&&<button type="button" className="es-secondary rh-guide-inline" onClick={()=>{
      if(!size)return;
      onUpdate(settings,groups.length,[...available,...Array<null>(byes).fill(null)]);
    }}>Reset manual slots</button>}
      <button type="button" className="es-secondary rh-guide-inline" onClick={()=>onView("options")}>Check possible opponents</button>
    </>}
    {view==="options"&&<>
    {settings.mode==="seeded"&&!locked&&<details open={lab.fixture.entryMode==="confirmed"||undefined}><summary>Set frozen points for protected seeds</summary>
      <p>{lab.fixture.entryMode==="confirmed"?"This rehearsal does not fetch an official WPU ranking snapshot. Enter frozen discipline points, or 0 for an unranked entry.":"Expected and sample points are fictional. Enter a different points list if you want to test one."} Pool winners earn protected positions. Points order those winners.</p>
      <details><summary>See entry numbers</summary><ol>{division.entries.map(e=><li key={e.id}>{e.name}{pointsOf(e,settings)!==undefined?" · "+pointsOf(e,settings)+" points":""}</li>)}</ol></details>
      <form className="rh-pool-points" onSubmit={savePoints}><label>Ranking snapshot date (optional)<input type="date" name="points-cutoff" defaultValue={settings.pointsCutoff??""}/></label><label>One entry number and points per line<textarea name="ranking-points" rows={5} placeholder={"1,420\n2,275\n3,0"}
        defaultValue={division.entries.flatMap((e,i)=>settings.points?.[e.id]!==undefined?[(i+1)+","+settings.points[e.id]]:[]).join("\n")}/></label>
        {pointsError&&<p className="es-error" role="alert">{pointsError}</p>}
        <button type="submit" className="es-secondary rh-guide-inline">Use these points in rehearsal</button></form>
    </details>}
    {key&&plan.layout&&<details><summary>Check opponent choices</summary>
      <p>{locked?"This check uses the certified seed positions. The published rehearsal layout stays locked.":"This check uses the preview seed positions. Final opponent choices can change with the standings."}</p>
      <div className="rh-actions"><label>Finishing position<select value={key} onChange={e=>{setTarget(e.target.value);setCheck(undefined);}} disabled={checking}>
        {available.map(k=><option key={k} value={k}>{slotLabel(k)}</option>)}</select></label>
        <button className="es-secondary" type="button" disabled={checking} onClick={against}>{checking?"Checking…":"Check possible opponents"}</button></div>
      {check&&<p role="status"><strong>{check.exact?check.options.length:"At least "+check.options.length} possible {check.options.length===1?"opponent":"opponents"} for {slotLabel(key)}</strong>
        {check.options.length?" · "+check.options.map(slotLabel).join(", "):""}. {!check.exact?"Search limit reached. This is not a complete count.":check.options.length===1?"This slot has a fixed opponent under the checked rules.":""}</p>}
    </details>}
    {!settings.withdrew&&!plan.lateWithdrawal&&<details><summary>Test a withdrawal</summary>
      <p>{locked?"A qualifier withdraws before the first knockout match. The bracket stays put and their opponent receives a walkover.":"During pool play their matches are excluded. After the pools finish, the next eligible finisher from the same pool takes the available place."}</p>
      <div className="rh-actions"><label>Entry that withdraws<select value={withdraw} onChange={e=>setWithdraw(e.target.value)}><option value="">Choose an entry</option>
        {withdrawable.map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
        <button type="button" className="es-secondary" disabled={!withdraw} onClick={()=>onWithdraw(withdraw)}>Preview withdrawal</button></div></details>}
    </>}
  </section>;
}
function BracketSeats({seats,editable,available,qualifiers,onApply,names,shownSeeds}:{seats:Seat[];editable:boolean;available:string[];qualifiers:ReturnType<typeof previewQualifiers>;onApply:(value:Seat[])=>void;names:Map<string,string|undefined>;shownSeeds:Map<string,number>}){
  const [draft,setDraft]=useState(seats);
  const [selected,setSelected]=useState(-1);
  const [page,setPage]=useState(0);
  const visible=editable?draft:seats;
  const changed=draft.some((s,i)=>seats[i]!==s);
  const start=page*16, errors=editable?validateBracket(qualifiers,draft):[];
  function move(a:number,b:number){setDraft(current=>swapBracket(current,a,b));setSelected(-1);}
  function click(i:number){if(selected===i){setSelected(-1);return;}if(selected<0)setSelected(i);else move(selected,i);}
  return <div className="rh-pool-seats">
    {editable&&<p>Choose a slot, then choose where it should go. You can also drag it onto a second slot. No draw changes until you apply them.</p>}
    {editable&&selected>=0&&<div className="rh-actions"><label>Swap slot {selected+1} with<select value="" onChange={e=>move(selected,Number(e.target.value))}>
      <option value="" disabled>Choose any slot</option>{visible.map((s,i)=>i!==selected&&<option key={i} value={i}>Slot {i+1} · {s?slotLabel(s):"Bye"}</option>)}</select></label>
      <button type="button" className="es-back" onClick={()=>setSelected(-1)}>Cancel selection</button></div>}
    <ol className="rh-pool-grid" start={start+1}>{visible.slice(start,start+16).map((s,pos)=>{
      const i=start+pos, text=(s&&available.includes(s)?slotLabel(s):s?"No longer qualifies":"Bye")+" · "+(i<visible.length/2?"Top half":"Bottom half");
      const annotation=s?[names.get(s),shownSeeds.has(s)?"Protected seed "+shownSeeds.get(s):undefined].filter(Boolean).join(" · "):"";
      return <li key={i}>{editable?<button type="button" className="es-secondary" aria-pressed={selected===i} aria-label={"Slot "+(i+1)+" "+text} draggable
        onClick={()=>click(i)} onDragStart={e=>startDrag(e,"bracket",i)} onDragOver={e=>{if(allowDrag(e,"bracket"))e.currentTarget.dataset.dropReady="true";}}
        onDragLeave={e=>{delete e.currentTarget.dataset.dropReady;}} onDrop={e=>{delete e.currentTarget.dataset.dropReady;const from=readDrag(e,"bracket");if(from!==undefined&&from!==i&&from<visible.length)move(from,i);}}>
        <span>Slot {i+1} · {text}</span>{annotation&&<small>{annotation}</small>}</button>:<span>{text}{annotation&&<small>{annotation}</small>}</span>}</li>;
    })}</ol>
    {visible.length>16&&<div className="rh-actions"><button type="button" className="es-secondary" disabled={!page} onClick={()=>setPage(p=>p-1)}>Previous slots</button>
      <button type="button" className="es-secondary" disabled={start+16>=visible.length} onClick={()=>setPage(p=>p+1)}>Next slots</button></div>}
    {editable&&<><div aria-live="polite">{!errors.length&&earliestPoolRematch(visible)!=="Final"&&earliestPoolRematch(visible)&&<p className="rh-attention">This layout allows a pool rematch in the {earliestPoolRematch(visible)?.toLowerCase()}.</p>}{errors.map(error=><p key={error} className="es-error">{error}</p>)}</div>
      <div className="rh-actions"><button type="button" className="es-primary rh-guide-inline" disabled={!!errors.length||!changed} onClick={()=>onApply(draft)}>Apply slot changes</button>
        {changed&&<button type="button" className="es-secondary" onClick={()=>{setDraft(seats);setSelected(-1);}}>Reset changes</button>}
        {changed&&<span role="status">Slot changes haven’t been applied yet.</span>}</div></>}
  </div>;
}
