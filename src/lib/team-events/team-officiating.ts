import {teamLineGameRules} from "./fixture.ts";
import { changeRallyLog, rallyRequestId } from "../tournaments/rally-command.ts";
import { readRallyEvent, type RallyLog } from "../tournaments/rally-score.ts";
import { officialFlags, parseOutcome, type OfficialAssignment, type OfficialFlag, type OfficialReport } from "../tournaments/round-robin.ts";
import { seats, type FixtureState, type MatchSlot } from "./fixture.ts";

export type TeamLineOfficiating={
  assigned?:OfficialAssignment; rally?:RallyLog; report?:OfficialReport; accepted?:string; returned?:string;
  note?:string; flag?:OfficialFlag;
};
export const teamRallyConfig=(slot:MatchSlot)=>({doubles:seats(slot)===2,bestOf:slot.bestOf,rules:teamLineGameRules(slot)});
const fail=(status:number,error:string)=>({ok:false as const,status,error});
const success=(line:TeamLineOfficiating,finished=false,changed=true)=>({ok:true as const,line,finished,changed});

export function changeTeamLine(state:FixtureState,slot:MatchSlot,command:Record<string,unknown>,at:string,assigned?:OfficialAssignment){
  const line={...state.officiating?.[slot.id]};
  const {action,receipt}=command;
  if(action==="team-official-assign"){
    if(line.report||state.scores[slot.id])return fail(409,"Review the reported score before changing the referee.");
    if(line.rally?.device&&line.assigned?.account!==assigned?.account){
      line.rally={...line.rally,device:undefined,revision:line.rally.revision+1};
    }
    line.assigned=assigned;
    return success(line);
  }
  if(action==="team-official-clear-flag"){
    if(state.scores[slot.id]||!line.flag)return fail(409,"There is no pending court update.");
    delete line.flag;
    return success(line);
  }
  if(action==="team-official-return"){
    if(!line.report||line.report.id!==command.officialReceipt)return fail(409,"The referee’s report changed.");
    const note=typeof command.note==="string"?command.note.trim():"";
    if(!note||note.length>240)return fail(422,"Enter a return note of up to 240 characters.");
    line.returned=line.report.id;
    line.note=note;
    delete line.report;
    return success(line);
  }
  if(!line.assigned)return fail(404,"This match is not assigned.");
  if(action==="rally-edit"&&typeof receipt==="string"){
    const prior=line.rally?.events.find(event=>event.id===receipt);
    if(prior)return line.rally?.device===command.device&&JSON.stringify(prior.value)===JSON.stringify(readRallyEvent(command.rally))?
      success(line,false,false):fail(409,"That rally was already recorded. Refresh the scoreboard.");
  }
  if((action==="rally-submit"||action==="official-report")&&rallyRequestId(receipt)){
    if(line.accepted===receipt)return success(line,false,false);
    if(line.report?.id===receipt){
      if(action==="official-report"&&JSON.stringify(parseOutcome(command.outcome,slot.bestOf,teamLineGameRules(slot)))!==JSON.stringify(line.report.outcome))
        return fail(409,"This submission was already used for a different score.");
      return success(line,false,false);
    }
    if(line.returned===receipt)return fail(409,"The desk returned this report. Discard the saved copy and check the note.");
  }
  if(state.scores[slot.id])return fail(409,"This match has been verified.");
  if(action==="official-flag"){
    if(!officialFlags.includes(command.flag as OfficialFlag))return fail(422,"Choose a court update.");
    line.flag=command.flag as OfficialFlag;
    return success(line);
  }
  if(!state.started.includes(slot.id)||line.report)return fail(409,"Start the match or wait for the desk to verify its report.");
  const finished=!!state.finishedAt?.[slot.id];
  if(typeof action==="string"&&action.startsWith("rally-")){
    if(finished)return fail(409,"The court has been released. Report the completed game scores.");
    const result=changeRallyLog(line.rally,teamRallyConfig(slot),command,action==="rally-release");
    if(!result.ok)return result;
    line.rally=result.log;
    if(result.outcome)line.report={id:result.receipt,outcome:result.outcome,at,name:line.assigned.name};
    return success(line,!!result.outcome,result.changed);
  }
  if(line.rally?.device)return fail(409,"Point scoring is active. Submit the score or ask the desk to release this device.");
  if(action==="official-finish")return success(line,true,!finished);
  if(action==="official-report"){
    const outcome=parseOutcome(command.outcome,slot.bestOf,teamLineGameRules(slot));
    if(!rallyRequestId(receipt)||!outcome||outcome.kind==="walkover")return fail(422,"Enter the completed game scores.");
    line.report={id:receipt,outcome,at,name:line.assigned.name};
    return success(line,true);
  }
  return fail(400,"Choose an official action for this team match.");
}
