export const workspaceModes=[
  {id:"prepare",label:"Prepare"},{id:"rehearse",label:"Rehearse"},{id:"live",label:"Live"},
] as const;
export const workspaceViews=[
  {id:"home",label:"Home"},{id:"entries",label:"Entries"},{id:"groups",label:"Groups"},{id:"courts",label:"Courts"},
  {id:"draw",label:"Draw"},{id:"results",label:"Results"},
] as const;
export type Mode=typeof workspaceModes[number]["id"];
export type View=typeof workspaceViews[number]["id"];
export type LiveView="players"|"matches"|"pools"|"courts"|"knockout"|"results";
export type PracticeView="players"|"schedule"|"groups"|"draws"|"play"|"results";
export const liveViews:Record<Exclude<View,"entries">,LiveView>={home:"matches",groups:"pools",courts:"courts",draw:"knockout",results:"results"};
export const practiceView=(view:View):PracticeView=>view==="entries"?"players":view==="groups"?"groups":view==="results"?"results":view==="draw"?"draws":view==="home"?"play":"schedule";
export const rehearsalView=(view:PracticeView):View=>view==="players"?"entries":view==="groups"?"groups":view==="results"?"results":view==="draws"?"draw":view==="play"?"home":"courts";
export const eventView=(view:LiveView):View=>view==="players"?"entries":view==="matches"?"home":view==="pools"||view==="knockout"?"draw":view;
export const workspaceNavigation=[
  {view:"home",label:"Overview"},{view:"entries",label:"Players"},{view:"draw",label:"Draw"},{view:"courts",label:"Courts"},{view:"results",label:"Results"},
] as const;
export const displayedWorkspaceView=(view:View):View=>view==="groups"?"draw":view;
export type LiveProgress={checked:number;pairs:number;pools:number;scheduled:number;matches:number;unscheduled?:number;scored:number;qualifiers:number;published:boolean;correction:boolean;awaitingKnockout?:boolean};
export type PracticeProgress={entries:number;groups:number;issues:number;blockers?:number;scored:number;manual?:number;sampleScore?:string};
export type EntryProgress={confirmed:number;capacity:number;open:boolean};
export function liveProgressLabel(p:LiveProgress) {
  const items=[p.checked+" pairs checked in"];
  if(p.pools)items.push(p.pools+" pools locked");
  if(p.matches){
    items.push(p.scheduled+" of "+p.matches+" matches scheduled");
    items.push(p.scored+" of "+p.matches+" scores recorded");
  }
  if(p.qualifiers)items.push(p.qualifiers+" pairs qualified");
  if(p.published)items.push(p.correction?"Correction not yet public":"Results public");
  return items.join(" · ");
}

export type WorkspaceDivision={id:string;name:string};
export type WorkspacePosition={mode:Mode;view:View;division:string};
export function readWorkspacePosition(raw:string|null,published:boolean):WorkspacePosition|null {
  if(!raw)return null;
  try{
    const data=JSON.parse(raw);
    if(!data||!workspaceModes.some(m=>m.id===data.mode)||!workspaceViews.some(v=>v.id===data.view)||
      typeof data.division!=="string"||data.division.length>100)return null;
    if(data.mode==="live"&&!published)return {mode:"prepare",view:"home",division:data.division};
    return {mode:data.mode,view:displayedWorkspaceView(data.view),division:data.division};
  }catch{return null;}
}
// Direct workspace links are navigation only, never a permission to publish or score.
export function workspaceLinkPosition(query:{step?:unknown;view?:unknown;division?:unknown},published:boolean,divisions:readonly WorkspaceDivision[]):WorkspacePosition {
  const requested=workspaceModes.find(m=>m.id===query.step)?.id??"prepare";
  const mode=requested==="live"&&!published?"prepare":requested;
  const selected=workspaceViews.find(v=>v.id===query.view)?.id??"home";
  const view=mode==="prepare"&&selected==="results"?"home":displayedWorkspaceView(selected);
  return {mode,view,division:workspaceDivisionId(divisions,typeof query.division==="string"?query.division:"")};
}
export function workspaceLinkSearch(search:string,event:string|null,position?:WorkspacePosition):string {
  const params=new URLSearchParams(search);
  if(!event||!position){
    for(const key of ["event","step","view","division"])params.delete(key);
  }else{
    params.set("event",event);params.set("step",position.mode);params.set("view",position.view);
    if(position.division)params.set("division",position.division);else params.delete("division");
  }
  const value=params.toString();
  return value?"?"+value:"";
}
// The auth round-trip carries only known internal workspace keys. It never
// accepts a raw redirect URL, and authorisation is still checked on return.
export function workspaceAuthPaths(query:{event?:unknown;step?:unknown;view?:unknown;division?:unknown},isEventId:(value:unknown)=>value is string){
  const target=new URLSearchParams();
  if(isEventId(query.event)){
    target.set("event",query.event);
    const mode=workspaceModes.find(item=>item.id===query.step)?.id;
    const view=workspaceViews.find(item=>item.id===query.view)?.id;
    if(mode)target.set("step",mode);
    if(view)target.set("view",view);
    if(isEventId(query.division))target.set("division",query.division);
  }
  const login=new URLSearchParams({mode:"login",from:"event-studio"});
  target.forEach((value,key)=>login.set(key,value));
  const suffix=target.toString();
  return {signIn:"/join?"+login.toString(),returnTo:"/event-studio"+(suffix?"?"+suffix:"")};
}
export function workspaceDivisionId(divisions:readonly WorkspaceDivision[],preferred:string){
  return divisions.some(d=>d.id===preferred)?preferred:divisions[0]?.id??"";
}

export type CourtImpact={summary:string;changes:string[];total:number};
export type WorkspaceMilestone={view:View;label:string;detail?:string};
export function workspaceMilestones(mode:Mode,entries?:EntryProgress,practice?:PracticeProgress,live?:LiveProgress,impact?:CourtImpact):WorkspaceMilestone[]{
  const simulated=mode!=="live"?practice:undefined;
  const actual=mode==="live"?live:undefined;
  return [
    {view:"entries",label:"Entries",detail:mode==="rehearse"?(simulated?simulated.entries+" practice":undefined):entries?entries.confirmed+" confirmed":undefined},
    {view:"groups",label:"Pools",detail:actual?.pools?actual.pools+" locked":simulated?.groups?simulated.groups+" practice":undefined},
    {view:"courts",label:"Courts",detail:impact?(actual?impact.total?impact.total+" to assign":"No times cleared":impact.total?impact.total+" changes":"No slot changes"):
      actual?.matches?actual.scheduled+" of "+actual.matches+" assigned":simulated?simulated.issues?simulated.issues+" practice issues":"Practice checked":undefined},
    {view:"home",label:"Play",detail:actual?.matches?actual.scored+" of "+actual.matches+" scored":simulated?simulated.scored+" practice scores":undefined},
    {view:"results",label:"Results",detail:actual?.published?actual.correction?"Update pending":"Published":mode==="rehearse"?"Practice only":undefined},
  ];
}

export type CourtSlotChange={key:string;label:string;location:string;assignment:string};
export function compareCourtSlots(before:readonly CourtSlotChange[],after:readonly CourtSlotChange[]):CourtImpact {
  const next=new Map(after.map(s=>[s.key,s]));
  const previous=new Map(before.map(s=>[s.key,s]));
  const changes:string[]=[];
  for(const slot of before){
    const updated=next.get(slot.key);
    if(!updated){changes.push(slot.label+" · "+slot.location+" → Not assigned");continue;}
    if(slot.location!==updated.location)changes.push(updated.label+" · "+slot.location+" → "+updated.location);
    else if(slot.assignment!==updated.assignment)changes.push(updated.label+" · Same court time, different pairing · "+updated.location);
  }
  for(const slot of after)if(!previous.has(slot.key))changes.push(slot.label+" · Newly assigned · "+slot.location);
  return {summary:changes.length?"The private court plan was recalculated. Nothing in the real event changed.":"No court assignments changed in this practice run.",changes:changes.slice(0,12),total:changes.length};
}

