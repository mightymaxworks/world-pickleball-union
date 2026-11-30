export const workspaceModes=[
  {id:"prepare",label:"Prepare"},{id:"rehearse",label:"Rehearse"},{id:"live",label:"Live"},
] as const;
export const workspaceViews=[
  {id:"home",label:"Home"},{id:"entries",label:"Entries"},{id:"groups",label:"Groups"},{id:"courts",label:"Courts"},
  {id:"draw",label:"Draw"},{id:"results",label:"Results"},
] as const;
export type Mode=typeof workspaceModes[number]["id"];
export type View=typeof workspaceViews[number]["id"];
export type LiveView="matches"|"pools"|"courts"|"knockout"|"results";
export type PracticeView="schedule"|"groups"|"draws";
export const liveViews:Record<Exclude<View,"entries">,LiveView>={home:"matches",groups:"pools",courts:"courts",draw:"knockout",results:"results"};
export const practiceView=(view:View):PracticeView=>view==="groups"?"groups":view==="draw"||view==="results"?"draws":"schedule";
export const rehearsalView=(view:PracticeView):View=>view==="groups"?"groups":view==="draws"?"draw":"courts";
export const eventView=(view:LiveView):View=>view==="matches"?"home":view==="pools"?"groups":view==="knockout"?"draw":view;
export type LiveProgress={checked:number;pairs:number;pools:number;scheduled:number;matches:number;scored:number;qualifiers:number;published:boolean;correction:boolean};
export type PracticeProgress={entries:number;groups:number;issues:number;scored:number};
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
export const connectedWorkspaceIsDefault=(value:string|string[]|undefined)=>value!=="classic";
export function readWorkspacePosition(raw:string|null,published:boolean):WorkspacePosition|null {
  if(!raw)return null;
  try{
    const data=JSON.parse(raw);
    if(!data||!workspaceModes.some(m=>m.id===data.mode)||!workspaceViews.some(v=>v.id===data.view)||
      typeof data.division!=="string"||data.division.length>100)return null;
    if(data.mode==="live"&&!published)return {mode:"prepare",view:"home",division:data.division};
    return {mode:data.mode,view:data.view,division:data.division};
  }catch{return null;}
}
export function workspaceDivisionId(divisions:readonly WorkspaceDivision[],preferred:string){
  return divisions.some(d=>d.id===preferred)?preferred:divisions[0]?.id??"";
}
