import { drawModes, allSplit, buildBracket, openingByes, qualification, qualifierKey, seededRanks, seedPools, validateBracket, type DrawMode, type PoolMethod, type Qualifier, type Seat, type Layout } from "./pool-draw.ts";
import type { Division, Entry } from "./draw.ts";

export type PoolSettings={
  mode:DrawMode;
  advance:1|2;
  method:PoolMethod;
  seed:string;
  /** Rehearsal-only points for this division's entries. */
  points?:Readonly<Record<string,number>>;
  pointsCutoff?:string;
  withdrew?:{id:string;duringPools:boolean};
};
export type PoolPlan={
  settings:PoolSettings;
  layout?:Layout;
  issue?:string;
  /** Explicitly set only after all eligible pool matches have been played. */
  certified?:{seed:string;qualifiers:Qualifier[];entries:string[]};
  manual?:Seat[];
  lateWithdrawal?:string;
};
export const poolDefaults=(id:string):PoolSettings=>({mode:"seeded",advance:2,method:"snake",seed:"preview:"+id});
export const eligibleGroups=(d:Division,settings:PoolSettings)=>d.groups.map(g=>g.filter(e=>e.id!==settings.withdrew?.id));
export const pointsOf=(entry:Entry,settings:PoolSettings)=>settings.points?.[entry.id]??entry.points;

export function previewQualifiers(d:Division,settings:PoolSettings):Qualifier[]{
  const groups=eligibleGroups(d,settings);
  return qualification(groups.map(g=>g.length),settings.advance).map(q=>({...q,
    points:q.place===1?Math.max(0,...groups[q.pool].map(e=>pointsOf(e,settings)??0)):undefined}));
}
export function previewPlan(d:Division,settings:PoolSettings,manual?:Seat[]):PoolPlan {
  const qualifiers=previewQualifiers(d,settings);
  if(settings.mode==="manual"&&manual){
    const issue=validateBracket(qualifiers,manual)[0];
    return {...(issue?{}:{layout:{seats:manual,split:allSplit(qualifiers,manual),mixed:0}}),settings,manual,issue};
  }
  const result=buildBracket(qualifiers,settings.mode==="manual"?"random":settings.mode,settings.seed);
  return {settings,layout:result.layout,issue:result.reason,...(settings.mode==="manual"&&result.layout?{manual:result.layout.seats}:{})};
}
export function seedDivision(d:Division,count:number,settings:PoolSettings){
  if(settings.method==="manual")return d;
  const ordered=[...d.entries].sort((a,b)=>(pointsOf(b,settings)??0)-(pointsOf(a,settings)??0)||a.seed-b.seed);
  const groups=seedPools(ordered,count,settings.method,settings.seed);
  return {...d,groups};
}
export function poolReceipt(d:Division){
  if(!d.poolPlan?.certified)return null;
  const {settings,layout,certified,lateWithdrawal}=d.poolPlan;
  const ranks=layout?.byePolicy==="seeded-priority"?seededRanks(certified.qualifiers,certified.seed):undefined;
  return {version:ranks?2:1,division:d.id,mode:drawModes[settings.mode],poolMethod:settings.method,advancePerPool:settings.advance,
    drawSeed:certified.seed,tiebreakSeed:settings.seed,pointsCutoff:settings.pointsCutoff??null,withdrawalBeforeDraw:settings.withdrew??null,byes:ranks?"Highest knockout seeds first":"Pool winners first",matchupRule:"First played match cannot be against the same pool.",
    qualifiers:certified.qualifiers.map((q,i)=>({slot:qualifierKey(q),entry:certified.entries[i],points:q.points??null})),
    slots:layout?.seats,...(ranks&&layout?{seededByeRecipients:openingByes(layout.seats).map(({qualifier:slot})=>({
      slot,seed:ranks.get(slot),entry:certified.entries[certified.qualifiers.findIndex(q=>qualifierKey(q)===slot)]
    }))}:{}),neutralByeLot:layout?.byeLot??null,lateWithdrawal:lateWithdrawal??null};
}
