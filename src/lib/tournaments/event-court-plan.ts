import { isCalendarDate } from "../events/competition.ts";
import { timeMinutes } from "../scheduling/planner.ts";
import { MAX_COURT_BATCH } from "./court-board.ts";

export type EventCourtMove={id:string;courtId:string;date:string;time:string};
export type EventCourtLocation={date:string;court:string;time:string};
export type EventCourtChange={id:string;division:string;divisionName:string;title:string;minutes:number;before?:EventCourtLocation;after:EventCourtLocation};
export type EventCourtReview={receipt:string;changes:EventCourtChange[]};

export function readEventCourtMoves(input:unknown):EventCourtMove[]|null{
  if(!Array.isArray(input)||!input.length||input.length>MAX_COURT_BATCH)return null;
  const moves:EventCourtMove[]=[];
  for(const raw of input){
    if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
    const {id,courtId,date,time}=raw as Record<string,unknown>;
    if(typeof id!=="string"||!/^[\w-]{1,48}:[\w-]{1,80}$/.test(id)||
      typeof courtId!=="string"||!/^[\w-]{1,48}$/.test(courtId)||
      typeof date!=="string"||!isCalendarDate(date)||typeof time!=="string"||!Number.isFinite(timeMinutes(time)))return null;
    moves.push({id,courtId,date,time});
  }
  return new Set(moves.map(m=>m.id)).size===moves.length?moves.sort((a,b)=>a.id.localeCompare(b.id)):null;
}
