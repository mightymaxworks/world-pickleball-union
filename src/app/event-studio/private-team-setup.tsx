"use client";
import {useTeamLocale} from "./team-locale";


import MatchFormatSettings from "./match-format-settings";
import {gameRuleLabel} from "@/lib/events/starting-score";
import {seriesLabel} from "@/lib/tournaments/round-robin";
import {useEffect,useState,type ReactNode} from "react";
import WorkspacePanel from "./workspace-panel";
import MatchActions,{QuickMatchActions,type MatchBoardActions} from "./match-actions";
import {categories, clubRules, manshiRules, MAX_TEAM_LINES, MAX_TEAM_PLAYERS, parseTeamRules, rulesIssue, slotName, type MatchSlot, type Rules} from "@/lib/team-events/fixture";
import {defaultTeamFormat,defaultTeamNames,defaultTeamPoolCount,teamFieldLimit,teamFieldIssue,teamFormatDetail,teamFormats,teamThirdPlaceAvailable,type TeamFormat,type TeamPoolCount} from "@/lib/team-events/tournament";
import type {TeamPublicationView} from "@/lib/team-events/publication";
import type {privateView} from "@/lib/team-events/private-run";
import { PassportSearch, type PassportChoice } from "./passport-search";
import PrivateTeamDesk from "./private-team-desk";
import PoolScoringSettings, {CountbackSummary} from "./pool-scoring-settings";
import {DEFAULT_POOL_SCORING,poolPointsRule,type LeagueScoring} from "@/lib/tournaments/league";

type State={revision:number;run:ReturnType<typeof privateView>&{publication?:TeamPublicationView}};
type Preset="manshi"|"club"|"custom";
const endpoint="/api/event-studio/private-team";
const presets={manshi:manshiRules,club:clubRules};
const presetFor=(rules:Rules):Preset=>{
  const value=JSON.stringify(parseTeamRules(rules));
  return (Object.keys(presets) as (keyof typeof presets)[]).find(p=>JSON.stringify(parseTeamRules(presets[p]()))===value)??"custom";
};

export default function PrivateTeamSetup({event,divisionName,initialMatch,published,allowPublishedSetup=false,managedTest=false,ready,onRehearse,onPlayers,onDraw,view,onSetup,onChanged,onConfigured,onCourtClose,boardActions}:{
  event:string;divisionName:string;initialMatch?:{fixture:string;line:string};published:boolean;allowPublishedSetup?:boolean;managedTest?:boolean;ready:boolean;onRehearse:(rules:Rules,format:TeamFormat,teamNames:string[],poolCount:TeamPoolCount,scoring?:LeagueScoring,thirdPlace?:boolean)=>void;onPlayers:()=>void;onDraw:()=>void;view:"overview"|"players"|"draw"|"results"|"rehearse"|"liveOverview";onSetup?:()=>void;onChanged?:()=>void;onConfigured?:(format:TeamFormat,teamCount:number)=>void;onCourtClose?:()=>void;boardActions?:MatchBoardActions;
}){
  const {t:tr,locale,game:localGame,message:localMessage}=useTeamLocale();
  const [state,setState]=useState<State|null>();
  const [rules,setRules]=useState(()=>managedTest?clubRules():manshiRules());
  const [teamNames,setTeamNames]=useState<string[]>(()=>managedTest?["Team A","Team B","Team C","Team D"]:[...defaultTeamNames]);
  const [format,setFormat]=useState<TeamFormat>(defaultTeamFormat);
  const [poolCount,setPoolCount]=useState<TeamPoolCount>(2);
  const [scoring,setScoring]=useState<LeagueScoring>();
  const [thirdPlace,setThirdPlace]=useState(false);
  const [inviteLink,setInviteLink]=useState("");
  const [preset,setPreset]=useState<Preset>(managedTest?"club":"manshi");
  const [editing,setEditing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event}),{cache:"no-store",signal:controller.signal}).then(async r=>{
      if(controller.signal.aborted)return;
      if(r.status===404){setState(null);return;}
      const result=await r.json();
      if(!r.ok)throw Error(result.error||"Couldn’t load team setup.");
      if(!controller.signal.aborted){setState(result);setRules(result.run.rules);setFormat(result.run.format);setScoring(result.run.scoring);setThirdPlace(result.run.thirdPlace===true);setPoolCount(result.run.poolCount??defaultTeamPoolCount(result.run.format));setTeamNames(result.run.teams.map((team:State["run"]["teams"][number])=>team.name));setPreset(presetFor(result.run.rules));}
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message||"Couldn’t load team setup.");});
    return ()=>controller.abort();
  },[event,reload]);
  const locked=!!state&&state.run.phase!=="registration";
  const fieldIssue=teamFieldIssue(teamNames,format);
  const issue=editing?fieldIssue??(format==="pools-knockout"&&teamNames.length>16&&poolCount!==4?"Choose four pools for 17 to 32 teams.":format!=="single-elimination"&&teamNames.length<poolCount*2?"Add at least "+poolCount*2+" teams for the chosen pool count.":rulesIssue(rules)):undefined;
  const supportsThirdPlace=teamThirdPlaceAvailable(format,teamNames.length);
  const playThirdPlace=supportsThirdPlace&&thirdPlace;
  const setup={rules,format,teamNames,thirdPlace:playThirdPlace,...(format!=="single-elimination"?{poolCount,...(scoring?{poolScoring:scoring}:{})}:{})};
  const minimumTeams=format==="pools-knockout"?4:2;
  const changeSeed=(index:number,direction:-1|1)=>setTeamNames(previous=>{
    const names=[...previous], next=index+direction;
    if(next>=0&&next<names.length)[names[index],names[next]]=[names[next],names[index]];
    return names;
  });
  const toggle=(next:Preset)=>{
    setPreset(next);
    if(next!=="custom")setRules(presets[next]());
  };
  const changeLine=(index:number,values:Partial<MatchSlot>)=>{
    setPreset("custom");setRules(r=>({...r,slots:r.slots.map((s,i)=>i===index?{...s,...values}:s)}));
  };
  function updateRules(values:Partial<Rules>){
    setPreset("custom");setRules(r=>({...r,...values}));
  }
  async function send(action:string,body:Record<string,unknown>,success?:string,onSaved?:()=>void|Promise<void>){
    if(busy)return false;
    setBusy(true);setError("");setMessage("");
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,revision:state?.revision??0,action,...body})});
      const result=await r.json();
      if(!r.ok){setError(result.error||"Couldn’t save the team setup.");return false;}
      setState(result);setRules(result.run.rules);setFormat(result.run.format);setScoring(result.run.scoring);setThirdPlace(result.run.thirdPlace===true);setPoolCount(result.run.poolCount??defaultTeamPoolCount(result.run.format));setTeamNames(result.run.teams.map((team:State["run"]["teams"][number])=>team.name));setPreset(presetFor(result.run.rules));
      if(result.invite){
        const url=new URL("/event-studio/team",window.location.origin);
        url.searchParams.set("event",event);
        url.hash=new URLSearchParams({team:String(body.team),invite:result.invite}).toString();
        setInviteLink(url.href);
      }
      onChanged?.();
      setMessage(result.invite?"Invite link ready. Share it with "+String(body.team)+" players.":success??"Saved.");
      if(action==="create"||action==="configure"){setEditing(false);onConfigured?.(result.run.format,result.run.teams.length);}
      await onSaved?.();
      return true;
    }catch{setError("Couldn’t confirm the change. Reload team setup before trying again.");return false;}
    finally{setBusy(false);}
  }
  const activeTie=state?.run.fixtures?.find(f=>f.id===initialMatch?.fixture);
  const activeBoardActions=boardActions&&initialMatch&&activeTie?.started.includes(initialMatch.line)?{...boardActions,delay:undefined,move:undefined}:boardActions;
  const panel=(content:ReactNode)=>onCourtClose?<WorkspacePanel title={tr("Team match")} busy={busy} onClose={onCourtClose}>{boardActions?.previousScore&&<p className="es-message" role="status">{tr("Score saved ·")} {boardActions.previousScore}</p>}{content}{activeBoardActions&&state&&<><QuickMatchActions board={activeBoardActions} busy={busy} close={onCourtClose}/><MatchActions code={activeBoardActions.matchCode} board={activeBoardActions} busy={busy} close={onCourtClose}/></>}</WorkspacePanel>:content;
  if(state===undefined&&!error)return panel(<p role="status">{onCourtClose?tr("Loading team match…"):tr("Loading team setup…")}</p>);
  const checked=state?.run.teams.filter(t=>t.checkedIn).length??0;
  return panel(<section className="es-connected-surface es-fields" aria-labelledby="team-pilot-title">
    {onCourtClose?<h2 id="team-pilot-title">{divisionName}</h2>:<div><h2 id="team-pilot-title">{view==="overview"?tr("Team event setup"):view==="draw"?tr("Team draw"):view==="results"?tr("Team results"):view==="rehearse"?tr("Team rehearsal"):view==="liveOverview"?tr("Team overview"):tr("Teams and check-in")}</h2>
      <p>{state?.run.teams.length??teamNames.length} {tr("teams ·")} {state?.run.publication?.revision?tr("Verified results published"):tr("Results not published")}</p></div>}
    {error&&<p role="alert" className="es-error">{localMessage(error)} <button type="button" className="es-back" onClick={()=>{setError("");setReload(x=>x+1);}}>{tr("Reload setup")}</button></p>}
    {message&&<p role="status" className="es-message">{localMessage(message)}</p>}
    {view==="players"&&inviteLink&&<div className="es-fields">
      <label>{tr("Team invite link")}<input readOnly value={inviteLink} onFocus={e=>e.target.select()}/></label>
      <button type="button" className="es-secondary" onClick={()=>void navigator.clipboard.writeText(inviteLink).then(()=>setMessage("Team invite link copied."),()=>setMessage("Select and copy the link above."))}>{tr("Copy invite link")}</button>
      <p>{tr("Creating another link for the same team replaces its previous link.")}</p>
    </div>}
    {onCourtClose&&!locked?<p role="status">{tr("This tie is no longer available. Close the panel to see the current court board.")}</p>:view==="liveOverview"&&!locked?<>
      <p>{!state?tr("Save the team format and roster first."):localMessage(checked+" of "+state.run.teams.length+" teams checked in.")}</p>
      <button type="button" className="es-primary" onClick={!state?onSetup:onPlayers}>
        {!state?tr("Open team setup"):tr("Open team check-in")}</button>
    </>:view==="rehearse"?<>
      <p>{tr("Practise the team competition with sample scores. This won’t change saved matches or public results.")}</p>
      <button type="button" className="es-primary" onClick={()=>onRehearse(rules,format,teamNames,poolCount,scoring,playThirdPlace)}>{tr("Start team rehearsal")}</button>
    </>:view==="draw"||view==="results"||view==="liveOverview"?locked&&state?<PrivateTeamDesk key={initialMatch?.fixture+":"+initialMatch?.line} initialMatch={initialMatch} event={event} divisionName={divisionName} revision={state.revision} run={state.run} busy={busy} send={send}
      nextScore={onCourtClose?boardActions?.nextScore:undefined} resultsOnly={view==="results"} overview={view==="liveOverview"} focusedMatch={onCourtClose?initialMatch?.line:undefined} onDraw={onDraw}/>:<>
      <p>{state?tr("Check in all teams and lock the draw to see the ties here."):tr("Save a private team setup first.")}</p>
      {state?<button className="es-primary" type="button" onClick={onPlayers}>{tr("Open Teams and check-in")}</button>:
        onSetup&&<button className="es-primary" type="button" onClick={onSetup}>{tr("Open team setup")}</button>}
    </>:view==="players"?state?<>
      {locked?<><p>{tr("Team draw locked ·")} {checked} {tr("teams checked in.")}</p>
        <button type="button" className="es-primary" onClick={onDraw}>{tr("Open team draw")}</button>
        <ul className="es-team-list">{state.run.teams.map(t=><li key={t.name}><h3>{t.name}</h3><small>{tr("Seed")} {t.seed}</small><p>{t.registered} {tr("players · Captain")} {t.members?.find(p=>p.captain)?.name}</p></li>)}</ul>
      </>:<>
      <p>{localMessage(checked+" of "+state.run.teams.length+" teams checked in. Choose a captain and check in each team before locking the draw.")}</p>
      <ul className="es-team-list">{state.run.teams.map(t=><li key={t.name}>
        <h3>{t.name}</h3><small>{tr("Seed")} {t.seed}</small><p>{t.registered} {tr("players ·")} {t.checkedIn?tr("Checked in"):tr("Not checked in")}</p>
        {!locked&&<div className="es-reg-actions">
          <button className="es-secondary" type="button" disabled={busy} onClick={()=>void send("invite",{team:t.name})} aria-label={tr("Create invite link for")+" "+t.name}>{tr("Create invite link")}</button>
          {!!t.members?.some(m=>!m.manual)&&<label>{tr("Captain")}<select aria-label={t.name+" "+tr("captain")} value={t.members.find(m=>m.captain)?.id??""} disabled={busy}
            onChange={e=>void send("captain",{team:t.name,player:Number(e.target.value)},"Captain saved for "+t.name+".")}>
            <option value="" disabled>{tr("Choose captain")}</option>{t.members.filter(m=>!m.manual).map(m=><option value={m.id} key={m.id}>{m.name}</option>)}
          </select></label>}
          <button className="es-secondary" type="button" disabled={busy||t.checkedIn||!t.members?.some(m=>m.captain)} onClick={()=>void send("check-in",{team:t.name},t.name+" checked in.")} aria-label={tr("Check in")+" "+t.name}>{tr("Check in")}</button>
        </div>}
        <TeamRoster event={event} team={t} busy={busy} send={send}/>
      </li>)}</ul>
      {!locked&&checked===state.run.teams.length&&<>
        <p>{tr("Generating the draw finalises check-in. Groups stay editable until the first score is saved.")}</p>
        <button className="es-primary" type="button" disabled={busy} onClick={()=>void send("lock-registration",{},"Team draw generated.").then(ok=>{if(ok){setInviteLink("");onDraw();}})}>{tr("Generate team draw")}</button>
      </>}
      </>}
    </>:<><p>{tr("Save a team setup in Overview first.")}</p>{onSetup&&<button className="es-primary" type="button" onClick={onSetup}>{tr("Open team setup")}</button>}</>:<>
      {!editing&&<>
        <p><strong>{tr(teamFormats[format])}</strong> · {localMessage(teamFormatDetail(format,teamNames.length,poolCount))}</p>
        {format!=="round-robin"&&supportsThirdPlace&&<p>{tr("Third-place playoff:")} <strong>{playThirdPlace?tr("Included"):tr("Not included")}</strong>.</p>}
        {format!=="single-elimination"&&<p>{localMessage(poolPointsRule(scoring??DEFAULT_POOL_SCORING))}.</p>}
        {scoring?.countback&&<CountbackSummary scoring={scoring} team/>}
        <p>{rules.slots.length} {tr("match lines per team tie.")} {rules.minRoster}–{rules.maxRoster} {tr("players per team.")} {locked?tr("The team draw is locked."):state?tr("Your rules are saved privately."):managedTest?tr("Start with the club preset or choose your own match lines."):tr("Start with the Manshi five-line preset, or choose another format.")}</p>
        <ol>{rules.slots.map(line=><li key={line.id}>{localMessage(slotName(line))}</li>)}</ol>
        {!state&&published&&!allowPublishedSetup&&<p>{tr("Use an unpublished test event to save a private team run. You can still rehearse these rules here.")}</p>}
        <div className="es-reg-actions">
          {!locked&&(!published||allowPublishedSetup)&&!state&&<button className="es-primary" type="button" disabled={!ready||busy||state===undefined} onClick={()=>void send("create",setup,"Private team setup saved.")}>{tr("Save private team setup")}</button>}
          {state&&<button className="es-primary" type="button" onClick={onPlayers}>{tr("Open Teams and check-in")}</button>}
          {!locked&&(!published||allowPublishedSetup||state)&&<button className="es-secondary" type="button" disabled={busy||state===undefined} onClick={()=>{setEditing(true);setError("");}}>{tr("Change team rules")}</button>}
          <button className="es-secondary" type="button" onClick={()=>onRehearse(rules,format,teamNames,poolCount,scoring,playThirdPlace)}>{tr("Rehearse these rules")}</button>
        </div>
      </>}
      {editing&&<fieldset className="es-fields" disabled={busy}>
        <legend>{tr("Team rules")}</legend>
        <label>{tr("Competition format")}<select value={format} onChange={e=>{const next=e.target.value as TeamFormat;setFormat(next);setPoolCount(defaultTeamPoolCount(next,teamNames.length));}}>
          {Object.entries(teamFormats).map(([id,label])=><option value={id} key={id}>{tr(label)}</option>)}
        </select></label>
        {format!=="single-elimination"&&<label>{tr("Number of pools")}<select value={poolCount} onChange={e=>setPoolCount(e.target.value==="4"?4:e.target.value==="2"?2:1)}>
          {format==="round-robin"&&<option value={1}>1</option>}
          <option value={2} disabled={teamNames.length<4||teamNames.length>16}>2{teamNames.length<4?tr(" (at least 4 teams)"):""}</option><option value={4} disabled={teamNames.length<8}>4{teamNames.length<8?tr(" (at least 8 teams)"):""}</option>
        </select></label>}
        {format==="pools-knockout"&&teamNames.length>16&&<p>{tr("17–32 teams use four pools of up to eight teams.")}</p>}
        <p>{localMessage(teamFormatDetail(format,teamNames.length,poolCount))}</p>
        {format!=="round-robin"&&<fieldset className="es-fields"><legend>{tr("Placement matches")}</legend>
          <label className="es-launch-confirm"><input type="checkbox" checked={playThirdPlace} disabled={!supportsThirdPlace} onChange={e=>setThirdPlace(e.target.checked)}/>{tr("Play a third-place playoff")}</label>
          <p>{supportsThirdPlace?(locale==="zh-Hans"?`两支半决赛落败队伍争夺季军，增加一场团体对阵（${rules.slots.length} 场单项比赛）。`:"The two losing semifinalists play for bronze. Adds one team tie ("+rules.slots.length+" match lines)."):tr("At least four teams are required for a third-place playoff.")}</p>
        </fieldset>}
        <details>
          <summary>{tr("Teams and seed order ·")} {teamNames.length} {tr("teams")}</summary>
          <p>{tr("Seed 1 is strongest. Use Move up or Move down to change priority. Names with registered players stay fixed.")}</p>
          <ol className="es-team-list">{teamNames.map((name,index)=>{
            const registered=!!state?.run.teams.find(row=>row.name===name)?.registered;
            return <li key={index}>
              <label>{tr("Seed")} {index+1}<input value={name} maxLength={32} readOnly={registered} onChange={e=>{
                const value=e.target.value;
                setTeamNames(previous=>previous.map((team,i)=>i===index?value:team));
              }}/></label>
              <div className="es-reg-actions">
                <button className="es-secondary" type="button" disabled={index===0} aria-label={localMessage("Move seed "+(index+1)+" up")} onClick={()=>changeSeed(index,-1)}>{tr("Move up")}</button>
                <button className="es-secondary" type="button" disabled={index===teamNames.length-1} aria-label={localMessage("Move seed "+(index+1)+" down")} onClick={()=>changeSeed(index,1)}>{tr("Move down")}</button>
                {!registered&&teamNames.length>minimumTeams&&<button className="es-back" type="button" aria-label={tr("Remove seed")+" "+(index+1)} onClick={()=>setTeamNames(previous=>previous.filter((_,i)=>i!==index))}>{tr("Remove")}</button>}
              </div>
            </li>;
          })}</ol>
          {teamNames.length<teamFieldLimit(format)&&<button className="es-secondary" type="button" onClick={()=>{if(format==="pools-knockout"&&teamNames.length===16)setPoolCount(4);setTeamNames(previous=>{
            let n=previous.length+1;while(previous.includes("Team "+n))n++;
            return [...previous,"Team "+n];
          });}}>{tr("Add team")}</button>}
          {fieldIssue&&<p role="status">{localMessage(fieldIssue)}</p>}
        </details>
        <label>{tr("Match lineup preset")}<select value={preset} onChange={e=>toggle(e.target.value as Preset)}>
          <option value="manshi">{tr("Manshi · five lines")}</option><option value="club">{tr("Club · singles and doubles")}</option><option value="custom">{tr("Custom rules")}</option>
        </select></label>
        <details open={preset==="custom"?true:undefined}><summary>{tr("Customise match lines and limits")}</summary>
          <div className="es-fields">
            <div className="es-comp-edit-row">
              {([["minRoster","Minimum roster",1,MAX_TEAM_PLAYERS],["maxRoster","Maximum roster",1,MAX_TEAM_PLAYERS],["maxAppearances","Matches per player (0 = no limit)",0,30],["rest","Rest minutes between matches",0,60],["courtCount","Number of courts",1,12]] as const).map(([key,label,min,max])=>
                <label key={key}>{tr(label)}<input type="number" min={min} max={max} value={rules[key]} onChange={e=>updateRules({[key]:Number(e.target.value)})}/></label>)}
            </div>
            {rules.slots.map((line,index)=><fieldset className="es-fields" key={index}>
              <legend>{tr("Line")} {index+1}</legend><div className="es-comp-edit-row">
                <label>{tr("Match type")}<select value={line.category} onChange={e=>changeLine(index,{category:e.target.value as MatchSlot["category"]})}>
                  {Object.entries(categories).map(([id,name])=><option value={id} key={id}>{tr(name)}</option>)}</select></label>
                <label>{tr("Minimum age (0 = all ages)")}<input type="number" min={0} max={99} value={line.minAge} onChange={e=>changeLine(index,{minAge:Number(e.target.value)})}/></label>

              </div>
              <details className="es-group-editor-section"><summary>{tr(seriesLabel(line.bestOf))} · {localGame(line.scoring)}</summary>
                <MatchFormatSettings current={{pool:line.bestOf,knockout:1,rules:line.scoring?{pool:line.scoring}:undefined}}
                  stages={["pool"]} label={tr("Set scoring for this line")} onSave={format=>changeLine(index,{bestOf:format.pool,scoring:format.rules?.pool})}/>
              </details>
              {rules.slots.length>3&&<button className="es-back" type="button" onClick={()=>updateRules({slots:rules.slots.filter((_,i)=>i!==index)})}>{tr("Remove line")} {index+1}</button>}
            </fieldset>)}
            {rules.slots.length<MAX_TEAM_LINES&&<button className="es-secondary" type="button" onClick={()=>updateRules({slots:[...rules.slots,{...rules.slots.at(-1)!,id:"new"+rules.slots.length}]})}>{tr("Add match line")}</button>}
          </div>
        </details>
        {format!=="single-elimination"&&<PoolScoringSettings scoring={scoring??DEFAULT_POOL_SCORING} onChange={setScoring} team
          legacyRule={tr("Match-line wins minus losses, then point difference across the match lines, then seed order.")}/>}
        {issue&&<p role="status">{localMessage(issue)}</p>}
        {!!checked&&<p>{tr("Saving different rules will send checked-in teams back for a quick recheck.")}</p>}
        <div className="es-reg-actions">
          <button className="es-secondary" type="button" onClick={()=>{const current=state?.run.rules??manshiRules();setRules(current);setScoring(state?.run.scoring);setThirdPlace(state?.run.thirdPlace===true);setFormat(state?.run.format??defaultTeamFormat);setPoolCount(state?.run.poolCount??defaultTeamPoolCount(state?.run.format??defaultTeamFormat));setTeamNames(state?.run.teams.map(team=>team.name)??[...defaultTeamNames]);setPreset(presetFor(current));setEditing(false);}}>{tr("Cancel")}</button>
          <button className="es-primary" type="button" disabled={!ready||!!issue} onClick={()=>void send(state?"configure":"create",setup,"Private team rules saved.")}>{tr("Save private team rules")}</button>
        </div>
      </fieldset>}
    </>}
  </section>);
}

type TeamRow=State["run"]["teams"][number];
function TeamRoster({event,team,busy,send}:{event:string;team:TeamRow;busy:boolean;send:(action:string,body:Record<string,unknown>,success?:string)=>Promise<boolean>}){
  const {t:tr,locale,game:localGame,message:localMessage}=useTeamLocale();
  const [mode,setMode]=useState<"wpu"|"manual">("wpu");
  const [selected,select]=useState<PassportChoice>();
  const [remove,confirmRemove]=useState<number>();
  const [open,setOpen]=useState(false);
  return <div className="es-fields">
    {!!team.members?.length&&<details>
      <summary>{tr("Manage roster ·")} {team.members.filter(p=>p.reserve).length} {tr("reserves")}</summary>
      <ul className="es-team-list">{team.members.map(player=><li key={player.id}>
        <p>{player.name} · {player.reserve?tr("Reserve"):tr("Starter")}{player.manual?" "+tr("· Manual entry"):""}{player.captain?" "+tr("· Captain"):""}</p>
        <div className="es-reg-actions">
          <button type="button" className="es-secondary" aria-label={tr(player.reserve?"Make starter":"Mark reserve")+": "+player.name} disabled={busy}
            onClick={()=>void send("set-reserve",{team:team.name,player:player.id,reserve:!player.reserve},player.name+(player.reserve?" is a starter.":" is a reserve."))}>
            {player.reserve?tr("Make starter"):tr("Mark reserve")}
          </button>
          {remove===player.id?<><button type="button" className="es-secondary" disabled={busy}
            onClick={()=>void send("remove-roster-player",{team:team.name,player:player.id},"Player removed.").then(ok=>{if(ok)confirmRemove(undefined);})}>{tr("Confirm remove")} {player.name}</button>
            <button type="button" className="es-back" onClick={()=>confirmRemove(undefined)}>{tr("Cancel")}</button></>:
            <button type="button" className="es-back" onClick={()=>confirmRemove(player.id)} aria-label={tr("Remove")+" "+player.name}>{tr("Remove")}</button>}
        </div>
      </li>)}</ul>
    </details>}
    <button type="button" className="es-primary" disabled={busy} onClick={()=>{setOpen(!open);select(undefined);}} aria-expanded={open}>{open?tr("Close player picker"):tr("Add player")}</button>
    {open&&<div className="es-fields">
      <div className="es-reg-actions">{mode==="wpu"?
        <button type="button" className="es-back" onClick={()=>{setMode("manual");select(undefined);}}>{tr("Enter manually instead")}</button>:
        <button type="button" className="es-back" onClick={()=>setMode("wpu")}>{tr("Find a WPU player instead")}</button>}</div>
      {mode==="wpu"?selected?<div className="es-fields"><p>{selected.name}</p>
        <div className="es-reg-actions"><button type="button" className="es-primary" disabled={busy}
          onClick={()=>void send("add-roster-player",{team:team.name,passportCode:selected.code},selected.name+" added.").then(ok=>{if(ok)select(undefined);})}>{tr("Add to")} {team.name}</button>
          <button type="button" className="es-back" onClick={()=>select(undefined)}>{tr("Choose someone else")}</button></div>
      </div>:<PassportSearch event={event} onPick={select}/>:<form className="es-fields" onSubmit={e=>{
        e.preventDefault();const form=e.currentTarget,player=Object.fromEntries(new FormData(form));
        void send("add-roster-player",{team:team.name,player},"Player added.").then(ok=>{if(ok)form.reset();});
      }}>
        <p>{tr("Use manual entry for someone without a WPU Passport. They can play but cannot sign in as captain.")}</p>
        <label>{tr("First name")}<input name="firstName" required maxLength={50}/></label>
        <label>{tr("Last name")}<input name="lastName" required maxLength={50}/></label>
        <label>{tr("Date of birth")}<input type="date" name="birthDate" required/></label>
        <label>{tr("Gender")}<select name="gender" defaultValue="" required><option value="">{tr("Choose gender")}</option><option value="male">{tr("Men")}</option><option value="female">{tr("Women")}</option></select></label>
        <button type="submit" className="es-primary" disabled={busy}>{tr("Add to")} {team.name}</button>
      </form>}
    </div>}
  </div>;
}



