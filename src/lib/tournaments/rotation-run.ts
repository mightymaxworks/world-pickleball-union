import {generateRotationalDoubles,rotationScheduleIssue,type RotationInput,type RotationRound,type RotationMatch} from "./rotational-doubles.ts";
import {calculateRotationStandings,defaultRotationTieBreaks,type RotationTieBreak,type RotationScore} from "./rotation-standings.ts";
import {parseGameSettings} from "../events/starting-score.ts";
import {parseOutcome,type ScoreFormat,type GameScore} from "./round-robin.ts";

export type RotationFixture=RotationMatch&{id:string;status:"planned"|"started"|"complete";games?:GameScore[]};
export type RotationRunRound=Omit<RotationRound,"matches">&{matches:RotationFixture[]};
export type RotationRun={version:1;revision:number;players:string[];courts:number;rounds:RotationRunRound[];scoring:ScoreFormat;tieBreaks:RotationTieBreak[]};
export type RotationCommand=
 |{action:"start";fixture:string}
 |{action:"score";fixture:string;outcome:unknown}
 |{action:"correct";fixture:string;outcome:unknown;reason:string}
 |{action:"replace-round";round:number;matches:RotationMatch[];resting:string[]};
export type RotationAudit={action:RotationCommand["action"]|"create";fixture?:string;round?:number;previous?:GameScore[];games?:GameScore[];reason?:string;previousRound?:RotationRunRound;nextRound?:RotationRunRound};
export type RotationRunResult={status:"ready";run:RotationRun;audit:RotationAudit}|{status:"invalid"|"conflict"|"infeasible"|"search-exhausted";reason:string};
const reject=(reason:string,status:"invalid"|"conflict"="invalid"):RotationRunResult=>({status,reason});
function scoringFormat(input:ScoreFormat):ScoreFormat|undefined{
  if(!input||![1,3,5].includes(input.bestOf))return;
  const settings=parseGameSettings(input.settings);
  return settings?{bestOf:input.bestOf,settings}:undefined;
}
function gamesFromOutcome(value:unknown,format:ScoreFormat):GameScore[]|undefined{
  const result=parseOutcome(value,format.bestOf,{...format.settings,start:[0,0]});
  if(result?.kind==="score")return [[result.a,result.b]];
  if(result?.kind==="series")return result.games;
  // Walkovers/withdrawals require a separately approved rotation policy.
  return undefined;
}
function validStoredGame(games:GameScore[],scoring:ScoreFormat){
  if(!Array.isArray(games)||!games.length||games.some(g=>!Array.isArray(g)||g.length!==2))return false;
  return Boolean(gamesFromOutcome(scoring.bestOf===1&&games.length===1?{kind:"score",a:games[0][0],b:games[0][1]}:{kind:"series",games},scoring));
}
export function rotationRunStandings(run:RotationRun){
  const scores:RotationScore[]=run.rounds.flatMap(r=>r.matches.flatMap(m=>m.status==="complete"&&m.games?
    [{round:r.number,sideA:m.sideA,sideB:m.sideB,games:m.games}]:[]));
  return calculateRotationStandings(run.players,run.courts,run.rounds,scores,run.tieBreaks);
}
/** Checks the entire private run, not just the changed match. Immutable slot IDs
 * are derived once from round and slot, never from a court or player name. */
export function rotationRunIssue(run:RotationRun):string|null{
  if(!run||!Array.isArray(run.players)||!Array.isArray(run.tieBreaks)||run.version!==1||!Number.isSafeInteger(run.revision)||run.revision<1||
    !scoringFormat(run.scoring)||!Array.isArray(run.rounds)||run.rounds.length<1||run.rounds.length>64||
    run.players.length<4||run.players.length>48||run.players.some(x=>typeof x!=="string"||!x.trim()||x.length>100)||
    !Number.isInteger(run.courts)||run.courts<1||run.courts>12)return "Invalid rotation configuration.";
  const count=Math.min(run.courts,Math.floor(run.players.length/4));
  for(const [i,r] of run.rounds.entries()){
    if(!r||!Array.isArray(r.matches)||!Array.isArray(r.resting)||r.number!==i+1||r.matches.length!==count)return "Round or fixture count changed.";
    for(const [j,m] of r.matches.entries()){
      if(!m||!Array.isArray(m.sideA)||!Array.isArray(m.sideB)||m.id!=="R"+r.number+"-M"+(j+1)||!["planned","started","complete"].includes(m.status)||
        (m.status==="complete"?!m.games||!validStoredGame(m.games,run.scoring):m.games!==undefined))return "Invalid fixture state.";
    }
  }
  const scheduleIssue=rotationScheduleIssue(run.players,run.courts,run.rounds);
  if(scheduleIssue)return scheduleIssue;
  const standings=rotationRunStandings(run);
  return standings.status==="invalid"?standings.reason:null;
}
export function createRotationRun(input:RotationInput,scoring:ScoreFormat,tieBreaks:readonly RotationTieBreak[]=defaultRotationTieBreaks):RotationRunResult{
  const format=scoringFormat(scoring);
  if(!format||input.players.some(x=>typeof x!=="string"||x.length>100))return reject("Choose valid match scoring and player identities.");
  const schedule=generateRotationalDoubles(input);
  if(schedule.status!=="ready")return schedule;
  const run:RotationRun={version:1,revision:1,players:[...input.players],courts:input.courts,scoring:format,tieBreaks:[...tieBreaks],
    rounds:schedule.rounds.map(r=>({...r,matches:r.matches.map((m,i)=>({...m,id:"R"+r.number+"-M"+(i+1),status:"planned"}))}))};
  const issue=rotationRunIssue(run);
  return issue?reject(issue):{status:"ready",run,audit:{action:"create"}};
}
export function changeRotationRun(current:RotationRun,expectedRevision:number,command:RotationCommand):RotationRunResult{
  if(!command||!["start","score","correct","replace-round"].includes(command.action))return reject("Unknown rotation action.");
  if(expectedRevision!==current.revision)return reject("The rotation changed. Reload the latest round before saving.","conflict");
  if(rotationRunIssue(current))return reject("The saved rotation is invalid. Review the run before making changes.");
  const run=structuredClone(current);
  let audit:RotationAudit;
  if(command.action==="replace-round"){
    const round=run.rounds.find(r=>r.number===command.round);
    if(!round||round.matches.some(m=>m.status!=="planned"))return reject("A started or completed round cannot be changed.");
    if(!Array.isArray(command.matches)||!Array.isArray(command.resting)||command.matches.some(m=>!m||!Array.isArray(m.sideA)||!Array.isArray(m.sideB))||command.matches.length!==round.matches.length)return reject("Keep the same number of matches in the round.");
    const previousRound=structuredClone(round);
    round.matches=command.matches.map((m,i)=>({id:round.matches[i].id,court:m.court,sideA:[...m.sideA],sideB:[...m.sideB],status:"planned"}));
    round.resting=[...command.resting];audit={action:"replace-round",round:round.number,previousRound,nextRound:structuredClone(round)};
  }else{
    const fixture=run.rounds.flatMap(r=>r.matches).find(m=>m.id===command.fixture);
    if(!fixture)return reject("Match not found.");
    if(command.action==="start"){
      if(fixture.status!=="planned")return reject("Only a planned match can start.");
      fixture.status="started";audit={action:"start",fixture:fixture.id};
    }else{
      if(command.action==="score"&&fixture.status==="complete")return reject("Use score correction for a completed match.");
      if(command.action==="correct"&&(fixture.status!=="complete"||typeof command.reason!=="string"||!command.reason.trim()||command.reason.trim().length>200))return reject("A completed match and a correction reason are required.");
      const games=gamesFromOutcome(command.outcome,run.scoring);
      if(!games)return reject("Enter a completed match using the configured scoring rules.");
      audit=command.action==="correct"?{action:"correct",fixture:fixture.id,previous:fixture.games,games,reason:command.reason.trim()}:{action:"score",fixture:fixture.id,games};
      fixture.status="complete";fixture.games=games;
    }
  }
  run.revision++;
  const issue=rotationRunIssue(run);
  return issue?reject(issue):{status:"ready",run,audit};
}
