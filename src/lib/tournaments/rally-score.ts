import { gameWon, type GameRules } from "../events/starting-score.ts";
// Initial official pilot uses traditional side-out scoring to 11, win by two.
// Replay is pure. The server owns the confirmed log and looks up the result.
export type Side="a"|"b";
export type RallyConfig={doubles:boolean;bestOf:1|3|5;rules?:GameRules};
export type GameSetup={type:"game";serve:Side;a:0|1;b:0|1};
export type RallyEvent=GameSetup|{type:"rally";winner:Side}|{type:"undo"};
type Point=[number,number];
export type RallyBoard={games:Point[];score:Point;current:boolean;complete:boolean;canUndo:boolean;server?:{side:Side;player:0|1;number:1|2;position:"left"|"right"}};
const other=(s:Side):Side=>s==="a"?"b":"a";
const index=(s:Side)=>s==="a"?0:1;
const setup=(raw:Record<string,unknown>):raw is GameSetup=>raw.type==="game"&&(raw.serve==="a"||raw.serve==="b")&&
  (raw.a===0||raw.a===1)&&(raw.b===0||raw.b===1);
export function readRallyEvent(raw:unknown):RallyEvent|null{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const r=raw as Record<string,unknown>;
  if(setup(r))return {type:"game",serve:r.serve,a:r.a,b:r.b};
  if(r.type==="rally"&&(r.winner==="a"||r.winner==="b"))return {type:"rally",winner:r.winner};
  if(r.type==="undo")return {type:"undo"};
  return null;
}
export function replayRallies(config:RallyConfig,events:readonly RallyEvent[]):RallyBoard|null{
  const effective:Exclude<RallyEvent,{type:"undo"}>[]=[];
  for(const e of events){
    if(e.type==="undo"){if(effective.at(-1)?.type!=="rally")return null;effective.pop();}
    else effective.push(e);
  }
  let game:GameSetup|undefined,serve:Side="a",server:0|1=0,number:1|2=1,score:Point=[0,0],complete=false;
  const games:Point[]=[], wins:Point=[0,0], ready=Math.ceil(config.bestOf/2);
  const right=(side:Side)=>{
    const i=index(side),earned=score[i]-(config.rules?.start[i]??0);
    return (game![side]^(earned%2)) as 0|1;
  };
  for(const e of effective){
    if(e.type==="game"){
      if(complete||game)return null;
      game=e;score=config.rules?[...config.rules.start]:[0,0];serve=e.serve;server=config.doubles?right(serve):0;number=config.doubles?2:1;
    }else{
      if(!game||complete)return null;
      if(config.rules?.mode==="rally"){
        serve=e.winner;number=1;
        score[index(serve)]++;
        if(score[index(serve)]>99)return null;
        server=config.doubles?right(serve):0;
        if(gameWon(score[index(serve)],score[index(other(serve))],config.rules)){
          games.push(score);wins[index(serve)]++;game=undefined;complete=wins[index(serve)]>=ready;
        }
      }else if(e.winner===serve){
        score[index(serve)]++;
        if(score[index(serve)]>99)return null;
        if(gameWon(score[index(serve)],score[index(other(serve))],config.rules)){
          games.push(score);wins[index(serve)]++;game=undefined;complete=wins[index(serve)]>=ready;
        }
      }else if(config.doubles&&number===1){
        number=2;server=(1-server) as 0|1;
      }else{
        serve=other(serve);number=1;server=config.doubles?right(serve):0;
      }
    }
  }
  return {games,score,current:!!game,complete,canUndo:effective.at(-1)?.type==="rally",...(game?{server:{side:serve,player:server,number,position:(config.doubles?server===right(serve):score[index(serve)]%2===0)?"right":"left"}}:{})};
}
export type RallyLog={device?:string; revision:number; pointRecorded?:boolean; events:{id:string;value:RallyEvent}[]};

export function hasRecordedRallyPoint(config:RallyConfig,log?:RallyLog){
  if(!log)return false;
  if(log.pointRecorded!==undefined)return log.pointRecorded;
  const events=log.events.map(e=>e.value);
  return events.some((event,i)=>event.type==="rally"&&(config.rules?.mode==="rally"||replayRallies(config,events.slice(0,i))?.server?.side===event.winner));
}
