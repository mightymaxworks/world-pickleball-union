import { parseOutcome, type Outcome } from "./round-robin.ts";
import { hasRecordedRallyPoint, readRallyEvent, replayRallies, type RallyConfig, type RallyLog } from "./rally-score.ts";

export const rallyRequestId=(value:unknown):value is string=>typeof value==="string"&&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const fail=(status:number,error:string)=>({ok:false as const,status,error});

type RallyChange=ReturnType<typeof fail>|{ok:true;changed:boolean;log:RallyLog;outcome?:never;receipt?:never}|
  {ok:true;changed:true;log:RallyLog;outcome:Exclude<Outcome,{kind:"walkover"}>;receipt:string};
export function changeRallyLog(previous:RallyLog|undefined,config:RallyConfig,command:Record<string,unknown>,release:boolean):RallyChange{
  const log:RallyLog={...previous,revision:previous?.revision??0,events:previous?.events??[]};
  const {action,device,receipt,boardRevision}=command;
  if(release){
    if(!log.device)return fail(409,"No scorer device is holding this match.");
    delete log.device;
  }else{
    if(!rallyRequestId(device))return fail(422,"Open point scoring on the official’s device.");
    if(action==="rally-claim"){
      if(log.device===device)return {ok:true as const,changed:false,log};
      if(log.device)return fail(409,"Another device is scoring. Ask the tournament desk to release it.");
      log.device=device;
    }else{
      if(log.device!==device)return fail(409,"This device doesn’t hold the score. Ask the desk to review the handover.");
      if(!rallyRequestId(receipt)||boardRevision!==log.revision)return fail(409,"The score changed. Refresh and review before retrying.");
      if(action==="rally-edit"){
        const value=readRallyEvent(command.rally);
        if(!value||log.events.length>=(config.rules?.mode==="rally"?1200:600)||log.events.some(x=>x.id===receipt))return fail(422,"This rally could not be recorded.");
        const events=[...log.events,{id:receipt,value}];
        if(!replayRallies(config,events.map(x=>x.value)))return fail(422,"Check the game state before recording this rally.");
        log.pointRecorded=hasRecordedRallyPoint(config,previous)||value.type==="rally"&&
          (config.rules?.mode==="rally"||replayRallies(config,log.events.map(x=>x.value))?.server?.side===value.winner);
        log.events=events;
      }else if(action==="rally-submit"){
        const board=replayRallies(config,log.events.map(x=>x.value));
        if(!board?.complete)return fail(422,"Finish the match before sending it for verification.");
        const outcome=parseOutcome(config.bestOf===1?{kind:"score",a:board.games[0][0],b:board.games[0][1]}:{kind:"series",games:board.games},config.bestOf,config.rules);
        if(!outcome||outcome.kind==="walkover")return fail(422,"The confirmed games don’t produce a valid final score.");
        delete log.device;
        log.revision++;
        return {ok:true as const,changed:true,log,outcome,receipt};
      }else return fail(400,"Choose a point-scoring action.");
    }
  }
  log.revision++;
  return {ok:true as const,changed:true,log};
}
