import { resolveCourt } from "./court-board.ts";
import type { Plan } from "../scheduling/planner.ts";
import { poolName } from "./live-pools.ts";
import type { RunState } from "./round-robin.ts";

export type PlayerMatch={
  status:"scheduled"|"in-play";court:string;time:string;day?:string;detail:string;matchCode?:string;
}|{status:"awaiting-court";detail:string}|{status:"awaiting-match"};

export function nextPlayerMatch(state:RunState,entryId:string,context?:{eventDay:string;today:string;plan?:Plan;reference?:(fixtureId:string)=>string}):PlayerMatch|undefined {
  const position=state.pairs.findIndex(pair=>pair.id===entryId);
  if(position<0)return;
  const open=state.matches.filter(m=>!m.outcome&&!m.finishedAt&&(m.a===position||m.b===position)&&
    (!context||!!m.startedAt||(m.date??context.eventDay)>=context.today));
  const known=open.filter(m=>m.a>=0&&m.b>=0&&state.pairs[m.a]&&state.pairs[m.b]);
  const scheduled=known.flatMap(m=>m.court&&m.time?[{...m,court:m.court,time:m.time}]:[])
    .sort((a,b)=>Number(!!b.startedAt)-Number(!!a.startedAt)||(a.date??context?.eventDay??"").localeCompare(b.date??context?.eventDay??"")||a.time.localeCompare(b.time));
  const detail=(m:typeof open[number])=>(m.stage==="knockout"?"Knockout":m.pool===undefined?"Round robin":poolName(m.pool))+" · Round "+m.round;
  const match=scheduled[0];
  if(match)return {status:match.startedAt?"in-play":"scheduled",court:resolveCourt(context?.plan,match)?.name??match.court,time:match.time,...(match.date?{day:match.date}:{}),detail:detail(match),...(context?.reference?{matchCode:context.reference(match.id)}:{})};
  if(known[0])return {status:"awaiting-court",detail:detail(known[0])};
  if(open.length||state.pools&&!state.pools.knockout&&(!context||context.eventDay>=context.today))return {status:"awaiting-match"};
}
