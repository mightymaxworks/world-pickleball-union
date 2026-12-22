"use client";
import {useLiveLocale} from "./live-locale";


import {useEffect,useRef,useState,type ReactNode} from "react";
import {balancedGroups,groupPairKey,groupPairs,readGroupEdit,sameGroups} from "@/lib/tournaments/group-edits";
import {poolLabel} from "@/lib/rehearsal/pool-draw";
import {countbackNames,DEFAULT_POOL_SCORING,poolPointsRule,type LeagueScoring} from "@/lib/tournaments/league";
import PoolScoringSettings from "./pool-scoring-settings";
import PoolCardHeading from "./pool-card-heading";
import PlayerLabel from "./player-label";

type Entry={id:string;name:string;code?:string};
type Fixture={a:string;b:string;active:boolean;courts:number;hasSetup?:boolean};

export default function EditGroups({entries,groups,counts,revision,locked,busy,maxSize,fixtures,scoring,team=false,rankByWins=false,legacyRule,planning=false,heading="All pools",prefix="Pool",cards=[],poolIdPrefix,onViewPool,standing,next,onApply}:{
  entries:Entry[];groups:string[][];counts:readonly number[];revision:number;locked:boolean;busy:boolean;maxSize:number;fixtures:Fixture[];
  scoring?:LeagueScoring;team?:boolean;rankByWins?:boolean;legacyRule?:string;planning?:boolean;
  heading?:string;prefix?:string;poolIdPrefix?:string;cards?:{advances:number;played:number;total:number}[];
  onViewPool?:(index:number)=>void;standing?:(id:string,index:number)=>ReactNode;next?:ReactNode;
  onApply:(groups:string[][],basis:number,scoring?:LeagueScoring)=>Promise<string|undefined>;
}){
  const {t:tr,locale}=useLiveLocale();
  const [pending,setPending]=useState<{groups:string[][];revision:number;scoring?:LeagueScoring}>();
  const draft=!locked&&pending?pending.groups:groups;
  const rules=!locked&&pending?pending.scoring:scoring;
  function update(groups:string[][],scoring?:LeagueScoring){
    setPending({groups,scoring,revision:pending?.revision??revision});
  }
  const [error,setError]=useState("");
  const [placement,setPlacement]=useState<{id:string;from:number;to:number;swap:string}>();
  const [placementMessage,setPlacementMessage]=useState("");
  const controls=useRef(new Map<string,HTMLButtonElement>());
  const destination=useRef<HTMLSelectElement>(null);
  const selectedEntry=placement?.id;
  useEffect(()=>{
    if(selectedEntry)destination.current?.focus();
  },[selectedEntry]);
  const moved=useRef<string>(undefined);
  useEffect(()=>{
    if(moved.current)controls.current.get(moved.current)?.focus();
    moved.current=undefined;
  },[draft]);
  const original=groupPairs(groups),proposed=groupPairs(draft);
  const affected=fixtures.filter(f=>!proposed.has(groupPairKey(f.a,f.b)));
  const added=[...proposed].filter(key=>!original.has(key)).length;
  const activeIssue=affected.some(f=>f.active);
  const courts=affected.reduce((n,f)=>n+f.courts,0);
  const setup=affected.some(f=>f.hasSetup);
  const stale=!locked&&!!pending&&pending.revision!==revision;
  const changed=!sameGroups(groups,draft);
  const changedRules=JSON.stringify(scoring)!==JSON.stringify(rules);
  const shownRules=rules??(rankByWins?{mode:"league" as const,win:1,loss:0}:DEFAULT_POOL_SCORING);
  const standardRule=legacyRule??"Match-line difference, then point difference, then seed order.";
  const valid=readGroupEdit(draft,entries.map(e=>e.id),counts,maxSize);
  const groupName=(index:number)=>prefix+" "+poolLabel(index);
  const byId=new Map(entries.map(entry=>[entry.id,entry]));
  const nameOf=(id:string)=>byId.get(id)?.name??id;
  const disabled=busy||locked||stale;
  const canPlace=placement&&draft[placement.from]?.includes(placement.id)&&!!draft[placement.to];
  const moveNeedsSwap=canPlace&&(draft[placement.from].length<=2||draft[placement.to].length>=maxSize);
  function balance(count:number){
    setPlacement(undefined);
    setPlacementMessage("");
    update(balancedGroups(entries.map(entry=>entry.id),count),rules);
    setError("");
  }
  function place(){
    if(!placement||!canPlace||disabled||moveNeedsSwap&&!placement.swap)return;
    const {id,from,to,swap}=placement;
    const next=draft.map((group,index)=>{
      if(index===from)return swap?group.map(entry=>entry===id?swap:entry):group.filter(entry=>entry!==id);
      if(index===to)return swap?group.map(entry=>entry===swap?id:entry):[...group,id];
      return group;
    });
    setPlacementMessage(swap?`${nameOf(id)} and ${nameOf(swap)} swapped pools.`:`${nameOf(id)} moved to ${groupName(to)}.`);
    moved.current=id;
    update(next,rules);
    setPlacement(undefined);
    setError("");
  }
  function discard(){
    setPending(undefined);
    setPlacement(undefined);
    setPlacementMessage("");
    setError("");
  }
  const dirty=changed||changedRules||stale;
  return <section className="es-pool-board es-inline-pools" aria-label={tr("Pool assignments")}>
    <div className="es-pool-board-top"><h2>{heading}</h2><p>{entries.length} {entries.length===1?tr("entry"):tr("entries")} · {draft.length} {draft.length===1?tr("pool"):tr("pools")}</p></div>
    {draft.length>1&&!locked&&<p className="es-pool-slot-note">{tr("Pool slots identify entries for fixtures. Finishing ranks are decided by scores.")}</p>}
    {planning&&<p>{tr("Private draw preview. Save competition changes in Live.")}</p>}
    {locked?<p role="status">{planning?tr("Groups locked in this rehearsal."):tr("Groups locked · scores have been saved.")}</p>:<>
    <div className="es-comp-edit-row">
      <label>{tr("Number of pools")}<select value={draft.length} disabled={busy||locked||stale} onChange={e=>balance(Number(e.target.value))}>
        {counts.map(count=><option key={count} value={count}>{count}</option>)}
      </select></label>
      <button type="button" className="es-secondary" disabled={busy||locked||stale} onClick={()=>balance(draft.length)}>{tr("Auto-balance")}</button>
    </div>
    <details className="es-group-editor-section">
      <summary>{tr("Points and countback")} <small>{!rules&&rankByWins?tr("Most match wins"):poolPointsRule(shownRules)} · {rules?.countback?countbackNames[rules.countback]:tr("Standard countback")}</small></summary>
      <fieldset className="es-group-editor-rules" disabled={busy||locked||stale}>
        <PoolScoringSettings scoring={shownRules} onChange={next=>update(draft,next)} team={team} legacyRule={standardRule}/>
      </fieldset>
    </details>
    </>}
    {changed&&<p role="status">{tr("Preview ·")} {draft.map(group=>group.length).join(" · ")}</p>}
    {!locked&&placementMessage&&<p role="status">{placementMessage}</p>}
    <div className="es-connected-pools es-group-members">
      {draft.map((group,i)=><section className="es-connected-pool es-pool-card" key={i} aria-label={groupName(i)}
        id={poolIdPrefix?poolIdPrefix+i:undefined} tabIndex={poolIdPrefix?-1:undefined}>
        <PoolCardHeading name={groupName(i)} entries={group.length} advances={Math.min(group.length,cards[i]?.advances??cards[0]?.advances??0)}
          played={cards[i]?.played??0} total={cards[i]?.total??0} simplified/>
        <ul>
        {group.map((id,slot)=><li key={id}>
          <div className="es-group-member"><div className="es-pool-identity">
            {(byId.get(id)?.code||!locked&&draft.length>1)&&<span className="es-pool-assignment-code" aria-label={tr("Pool entry code")+" "+(byId.get(id)?.code??poolLabel(i)+(slot+1))}>{byId.get(id)?.code??poolLabel(i)+(slot+1)}</span>}
            {team?nameOf(id):<PlayerLabel name={nameOf(id)}/>}
            {locked&&standing?.(id,i)}
          </div>
            {!locked&&draft.length>1&&<button type="button" className="es-secondary" aria-label={tr("Move")+" "+nameOf(id)}
              aria-expanded={placement?.id===id} disabled={disabled}
              ref={node=>{if(node)controls.current.set(id,node);else controls.current.delete(id);}}
              onClick={()=>setPlacement(placement?.id===id?undefined:{id,from:i,to:i===0?1:0,swap:""})}>{tr("Move")}</button>}
          </div>
          {!locked&&canPlace&&placement.id===id&&<div className="es-group-placement" aria-label={tr("Move")+" "+nameOf(id)}>
            <label>{tr("Destination pool")}<select ref={destination} value={placement.to} disabled={disabled} onChange={e=>setPlacement({...placement,to:Number(e.target.value),swap:""})}>
              {draft.map((_,j)=>i!==j&&<option value={j} key={j}>{groupName(j)}</option>)}
            </select></label>
            <label>{tr("Swap with")}<select value={placement.swap} disabled={disabled} onChange={e=>setPlacement({...placement,swap:e.target.value})}>
              <option value="">{moveNeedsSwap?tr("Choose a name"):tr("No swap — just move")}</option>
              {draft[placement.to].map(other=><option value={other} key={other}>{nameOf(other)}</option>)}
            </select></label>
            {moveNeedsSwap&&<p>{tr("Swap to keep both pools within their size limits.")}</p>}
            <button type="button" className="es-secondary" onClick={place} disabled={disabled||!!moveNeedsSwap&&!placement.swap}>
              {placement.swap?tr("Swap places"):"Move to "+groupName(placement.to)}
            </button>
          </div>}
        </li>)}
        </ul>
        {!dirty&&onViewPool&&<button type="button" className="es-secondary es-pool-open"
          onClick={()=>onViewPool(i)}>{tr("View")} {groupName(i)}</button>}
      </section>)}
    </div>
    {changed&&<p role="status">{added} {tr("new matchups ·")} {affected.length} {tr("matchups replaced.")}{courts>0?" "+courts+" court bookings will need new assignments.":""}{setup?" Replaced matches will need new lineup or referee assignments.":""}</p>}
    {(dirty&&(stale||activeIssue||!valid)||error)&&<p role="alert" className="es-error">
      {stale?tr("The saved draw changed. Discard your draft to see the latest version."):activeIssue?tr("Keep the entries in each match already in play together."):!valid?tr("Each pool needs at least two entries and must stay within its size limit."):error}
    </p>}
    {dirty?<div className="es-group-save">
      <button type="button" className="es-primary" disabled={!valid||activeIssue||disabled} onClick={async()=>{
        const error=await onApply(draft,pending?.revision??revision,changedRules?rules:undefined);
        if(error)setError(error);
        else discard();
      }}>{busy?"Saving…":tr("Save draw changes")}</button>
      <button type="button" className="es-secondary" disabled={busy} onClick={discard}>{tr("Discard changes")}</button>
    </div>:next}
  </section>;
}

