import { knockoutMatches,liveKnockoutQualifiers } from "./live-pools.ts";
import { qualifierKey } from "../rehearsal/pool-draw.ts";
import { outcomeWinner,type Outcome,type RunState } from "./round-robin.ts";

export type CorrectionImpact={ok:boolean;message:string;affected:string[];changesDraw:boolean;affectedLabels?:string[]};
const blocked=(message:string,affected:string[]=[]):CorrectionImpact=>({ok:false,message,affected,changesDraw:affected.length>0});
const allowed=(message:string,affected:string[]=[]):CorrectionImpact=>({ok:true,message,affected,changesDraw:affected.length>0});

// Review only a candidate in memory. The server repeats this against the
// revision-protected state immediately before committing; never infer access.
export function reviewScoreCorrection(state:RunState,matchId:string,outcome:Outcome):CorrectionImpact{
  const match=state.matches.find(m=>m.id===matchId);
  if(!match?.outcome)return blocked("This match has no recorded result to correct.");
  if(match.officialReport)return blocked("Review the current official report first.");
  const next:RunState={...state,matches:state.matches.map(m=>m.id===matchId?{...m,outcome}:m)};
  if(state.pools?.knockout&&match.stage!=="knockout"){
    const locked=state.pools.knockout.entries;
    const before=liveKnockoutQualifiers(state),after=liveKnockoutQualifiers(next);
    const matchesLocked=(rows:typeof before)=>rows.length>0&&rows.length===Object.keys(locked).length&&rows.every(q=>locked[qualifierKey(q)]===q.pair);
    if(!matchesLocked(before)||!matchesLocked(after))return blocked("This changes the official knockout qualification or its ordering. Do not change the score here; take the original scorecard and proposed correction to the tournament's official review.");
    return allowed("Pool standings will update. The locked qualifiers, knockout draw and all knockout matches remain unchanged.");
  }
  if(match.stage==="knockout"){
    const projected=knockoutMatches(next);
    if(!projected.some(m=>m.id===matchId))return blocked("The official knockout draw cannot be verified. Contact the tournament desk.");
    const old=new Map(state.matches.filter(m=>m.stage==="knockout"&&m.id!==matchId).map(m=>[m.id,m]));
    const projectedOther=new Map(projected.filter(m=>m.id!==matchId).map(m=>[m.id,m]));
    const ids=[...new Set([...old.keys(),...projectedOther.keys()])];
    const affected=ids.filter(id=>{
      const before=old.get(id),after=projectedOther.get(id);
      return !before||!after||before.a!==after.a||before.b!==after.b;
    });
    const pairName=(index:number)=>state.pairs[index]?.label??"Qualifier pending";
    const matchup=(m:typeof match|undefined)=>m?pairName(m.a)+" vs "+pairName(m.b):"Not in draw";
    const affectedLabels=affected.map(id=>{
      const before=old.get(id),after=projectedOther.get(id);
      const slot=before?.court&&before.time?" · "+before.court+" · "+before.time:"";
      return matchup(before)+" → "+matchup(after)+slot;
    });
    if(affected.some(id=>{
      const m=old.get(id);
      return !!(m?.startedAt||m?.finishedAt||m?.outcome||m?.officialReport||m?.acceptedOfficialReceipt||m?.rally||m?.official);
    }))return {...blocked("This would change an already played, started or official-assigned match. It requires official review; no result or draw will be changed.",affected),affectedLabels};
    if(affected.length)return {...allowed("The winner changes future unplayed matchups. Review the affected draw and court bookings before confirming.",affected),affectedLabels};
    return allowed(outcomeWinner(match.outcome)===outcomeWinner(outcome)?
      "The knockout participants and winner stay the same. Only the recorded score changes.":
      "The winner and final placings will update. No other knockout matchup changes.");
  }
  return allowed("Standings and countback will update using the corrected result.");
}
