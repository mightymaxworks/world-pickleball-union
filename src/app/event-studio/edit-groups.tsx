"use client";

import {useEffect,useRef,useState} from "react";
import {balancedGroups,groupPairKey,groupPairs,readGroupEdit,sameGroups} from "@/lib/tournaments/group-edits";
import {poolLabel} from "@/lib/rehearsal/pool-draw";
import {countbackNames,DEFAULT_POOL_SCORING,poolPointsRule,type LeagueScoring} from "@/lib/tournaments/league";
import PoolScoringSettings from "./pool-scoring-settings";
import WorkspacePanel from "./workspace-panel";

type Entry={id:string;name:string};
type Fixture={a:string;b:string;active:boolean;courts:number;hasSetup?:boolean};

export default function EditGroups({entries,groups,counts,revision,locked,busy,maxSize,fixtures,scoring,team=false,rankByWins=false,legacyRule,planning=false,onApply,onClose}:{
  entries:Entry[];groups:string[][];counts:readonly number[];revision:number;locked:boolean;busy:boolean;maxSize:number;fixtures:Fixture[];
  scoring?:LeagueScoring;team?:boolean;rankByWins?:boolean;legacyRule?:string;planning?:boolean;
  onApply:(groups:string[][],basis:number,scoring?:LeagueScoring)=>Promise<string|undefined>;onClose:()=>void;
}){
  const [snapshot]=useState(()=>({groups,fixtures,revision,scoring}));
  const [draft,setDraft]=useState(groups);
  const [rules,setRules]=useState(scoring);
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
  const original=groupPairs(snapshot.groups),proposed=groupPairs(draft);
  const affected=snapshot.fixtures.filter(f=>!proposed.has(groupPairKey(f.a,f.b)));
  const added=[...proposed].filter(key=>!original.has(key)).length;
  const activeIssue=affected.some(f=>f.active);
  const courts=affected.reduce((n,f)=>n+f.courts,0);
  const setup=affected.some(f=>f.hasSetup);
  const stale=snapshot.revision!==revision;
  const changed=!sameGroups(snapshot.groups,draft);
  const changedRules=JSON.stringify(snapshot.scoring)!==JSON.stringify(rules);
  const shownRules=rules??(rankByWins?{mode:"league" as const,win:1,loss:0}:DEFAULT_POOL_SCORING);
  const standardRule=legacyRule??"Match-line difference, then point difference, then seed order.";
  const valid=readGroupEdit(draft,entries.map(e=>e.id),counts,maxSize);
  const groupName=(index:number)=>"Pool "+poolLabel(index);
  const nameOf=(id:string)=>entries.find(e=>e.id===id)?.name??id;
  const disabled=busy||locked||stale;
  const moveNeedsSwap=placement&&(draft[placement.from].length<=2||draft[placement.to].length>=maxSize);
  function balance(count:number){
    setPlacement(undefined);
    setPlacementMessage("");
    setDraft(balancedGroups(entries.map(entry=>entry.id),count));
    setError("");
  }
  function place(){
    if(!placement||disabled||moveNeedsSwap&&!placement.swap)return;
    const {id,from,to,swap}=placement;
    const next=draft.map((group,index)=>{
      if(index===from)return swap?group.map(entry=>entry===id?swap:entry):group.filter(entry=>entry!==id);
      if(index===to)return swap?group.map(entry=>entry===swap?id:entry):[...group,id];
      return group;
    });
    setPlacementMessage(swap?`${nameOf(id)} and ${nameOf(swap)} swapped pools.`:`${nameOf(id)} moved to ${groupName(to)}.`);
    moved.current=id;
    setDraft(next);
    setPlacement(undefined);
    setError("");
  }
  return <WorkspacePanel title="Edit groups" busy={busy} onClose={onClose} className="es-group-editor">
    <p>{planning?"Try pool changes in this private draw. Apply your competition rules in Live before the first score.":"Set up the pools before the first score is saved."}</p>
    <div className="es-comp-edit-row">
      <label>Number of pools<select value={draft.length} disabled={busy||locked||stale} onChange={e=>balance(Number(e.target.value))}>
        {counts.map(count=><option key={count} value={count}>{count}</option>)}
      </select></label>
      <button type="button" className="es-secondary" disabled={busy||locked||stale} onClick={()=>balance(draft.length)}>Auto-balance</button>
    </div>
    <div className="es-comp-edit-row es-pool-rule-preview" role="status">
      <p><strong>Current groups</strong><br/>{snapshot.groups.map(g=>g.length).join(" · ")}</p>
      <p><strong>Preview</strong><br/>{draft.map(g=>g.length).join(" · ")}</p>
    </div>
    <details className="es-group-editor-section">
      <summary>Points and countback <small>{!rules&&rankByWins?"Most match wins":poolPointsRule(shownRules)} · {rules?.countback?countbackNames[rules.countback]:"Standard countback"}</small></summary>
      <fieldset className="es-group-editor-rules" disabled={busy||locked||stale}>
        <PoolScoringSettings scoring={shownRules} onChange={setRules} team={team} legacyRule={standardRule}/>
      </fieldset>
    </details>
    <section className="es-group-editor-section es-group-members" aria-label="Pool assignments">
      <h3>Pool assignments</h3>
      <p>{draft.length>1?"Choose Move beside a name to move it or swap it with someone in another pool.":"Add another pool to move entries between pools."}</p>
      {placementMessage&&<p role="status">{placementMessage} Select Apply changes to save.</p>}
      <div className="es-team-grid">
      {draft.map((group,i)=><section className="es-connected-surface es-fields" key={i} aria-label={groupName(i)}>
        <h4>{groupName(i)} · {group.length}</h4>
        <ul>
        {group.map(id=><li key={id}>
          <div className="es-group-member"><span>{nameOf(id)}</span>
            {draft.length>1&&<button type="button" className="es-secondary" aria-label={"Move "+nameOf(id)}
              aria-expanded={placement?.id===id} disabled={disabled}
              ref={node=>{if(node)controls.current.set(id,node);else controls.current.delete(id);}}
              onClick={()=>setPlacement(placement?.id===id?undefined:{id,from:i,to:i===0?1:0,swap:""})}>Move</button>}
          </div>
          {placement?.id===id&&<div className="es-group-placement" aria-label={"Move "+nameOf(id)}>
            <label>Destination pool<select ref={destination} value={placement.to} disabled={disabled} onChange={e=>setPlacement({...placement,to:Number(e.target.value),swap:""})}>
              {draft.map((_,j)=>i!==j&&<option value={j} key={j}>{groupName(j)}</option>)}
            </select></label>
            <label>Swap with<select value={placement.swap} disabled={disabled} onChange={e=>setPlacement({...placement,swap:e.target.value})}>
              <option value="">{moveNeedsSwap?"Choose a name":"No swap — just move"}</option>
              {draft[placement.to].map(other=><option value={other} key={other}>{nameOf(other)}</option>)}
            </select></label>
            {moveNeedsSwap&&<p>Swap to keep both pools within their size limits.</p>}
            <button type="button" className="es-secondary" onClick={place} disabled={disabled||!!moveNeedsSwap&&!placement.swap}>
              {placement.swap?"Swap places":"Move to "+groupName(placement.to)}
            </button>
          </div>}
        </li>)}
        </ul>
      </section>)}
      </div>
    </section>
    {changed&&<p role="status">{added} new matchups · {affected.length} matchups replaced.{courts>0?" "+courts+" court bookings will need new assignments.":""}{setup?" Replaced matches will need new lineup or referee assignments.":""}</p>}
    {(locked||stale||activeIssue||!valid||error)&&<p role="alert" className="es-error">
      {locked?"Groups locked when the first score was saved.":stale?"The draw changed. Close this panel and reopen Edit groups.":activeIssue?"Keep the entries in each match already in play together.":!valid?"Each pool needs at least two entries and must stay within its size limit.":error}
    </p>}
    <div className="es-group-save">
      <button type="button" className="es-primary" disabled={(!changed&&!changedRules)||!valid||activeIssue||disabled} onClick={async()=>{
        setError(await onApply(draft,snapshot.revision,changedRules?rules:undefined)??"");
      }}>{busy?"Applying…":"Apply changes"}</button>
    </div>
  </WorkspacePanel>;
}
