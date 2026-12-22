// Pure, disposable rehearsal only. No database, API, actual-time start or ranking functions.
import {changeRotationRun,createRotationRun,type RotationRun,type RotationRunResult} from "./rotation-run.ts";
import type {RotationTieBreak} from "./rotation-standings.ts";
import type {GameScore,Outcome,ScoreFormat} from "./round-robin.ts";

export type RotationPracticeConfig={playerCount:number;courts:number;rounds:number;scoring:ScoreFormat;tieBreaks:RotationTieBreak[]};
export function createRotationPractice(config:RotationPracticeConfig):RotationRunResult{
 const n=config.playerCount;
 if(!Number.isSafeInteger(n)||n<4||n>48)return {status:"invalid",reason:"Choose 4–48 unique players, 1–12 courts and 1–64 rounds."};
 return createRotationRun({players:Array.from({length:n},(_,i)=>String(i+1).padStart(2,"0")),courts:config.courts,rounds:config.rounds,seed:1},config.scoring,config.tieBreaks);
}

export function practiceOutcome(run:RotationRun,fixture:string):Outcome|undefined{
 const matches=run.rounds.flatMap(r=>r.matches),index=matches.findIndex(m=>m.id===fixture);
 if(index<0)return;
 const {target,margin,cap}=run.scoring.settings;
 const winner=Math.min(cap??99,Math.max(target,margin));
 const loser=Math.max(0,winner-margin-index%4);
 const aWins=(index+Math.floor(index/3))%2===0;
 const game:GameScore=aWins?[winner,loser]:[loser,winner];
 return run.scoring.bestOf===1?{kind:"score",a:game[0],b:game[1]}:{kind:"series",games:Array.from({length:Math.ceil(run.scoring.bestOf/2)},()=>[...game] as GameScore)};
}

export function simulateRotationPractice(initial:RotationRun,round?:number):{status:"ready";run:RotationRun}|{status:"invalid";reason:string}{
 let run=initial;
 for(const fixture of initial.rounds.filter(r=>round===undefined||r.number===round).flatMap(r=>r.matches).filter(m=>m.status!=="complete")){
  const result=changeRotationRun(run,run.revision,{action:"score",fixture:fixture.id,outcome:practiceOutcome(run,fixture.id)});
  if(result.status!=="ready")return {status:"invalid",reason:result.reason};
  run=result.run;
 }
 return {status:"ready",run};
}
