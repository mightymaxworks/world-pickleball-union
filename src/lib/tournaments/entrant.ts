import type { PairKind } from "../events/starting-score.ts";
import {isFirstEndToEndAcceptanceEvent,isTournamentTestEvent} from "../events/tournament-test-event.ts";
// Draws address entrants by their locked roster position. An entrant's ID is
// the verified event entry, not an account ID or a display name.
export type EntrantKind="singles"|"doubles";
export type Entrant={id:string;label:string;externalPlayers?:string[];pairKind?:PairKind};
export function registeredEntrant(kind:EntrantKind,row:{id?:unknown;lead?:unknown;partner?:unknown}):Entrant|undefined{
  if(typeof row.id!=="string"||typeof row.lead!=="string"||!row.lead)return;
  if(kind==="singles")return row.partner==null?{id:row.id,label:row.lead}:undefined;
  return typeof row.partner==="string"&&row.partner?{id:row.id,label:row.lead+" / "+row.partner}:undefined;
}
export function entryParticipantIds(lead:unknown,partner:unknown):string[]{
  return [lead,partner].filter((id):id is string=>typeof id==="string"&&id.length>0);
}
export function externalRosterEventId(){
  const context=(globalThis as unknown as Record<symbol,{env?:{WPU_EXTERNAL_ROSTER_EVENT_ID?:string}}|undefined>)[Symbol.for("__cloudflare-context__")];
  return context?.env?.WPU_EXTERNAL_ROSTER_EVENT_ID??process.env.WPU_EXTERNAL_ROSTER_EVENT_ID;
}
export const externalRosterEnabled=(event:string)=>event===externalRosterEventId();
// Synthetic roster permission is independent of the historical-event clock
// exemptions attached to externalRosterEnabled. Never use this in scheduling.
export const acceptanceRosterEnabled=(event:string)=>isFirstEndToEndAcceptanceEvent(event);
export function singlesRunEnabled(event?:string){
  if(isTournamentTestEvent(event)||isFirstEndToEndAcceptanceEvent(event))return true;
  const context=(globalThis as unknown as Record<symbol,{env?:{WPU_SINGLES_RUN_ENABLED?:string;WPU_LIVE_SINGLES_EVENT_ID?:string}}|undefined>)[Symbol.for("__cloudflare-context__")];
  const pilot=context?.env?.WPU_LIVE_SINGLES_EVENT_ID??process.env.WPU_LIVE_SINGLES_EVENT_ID;
  return (context?.env?.WPU_SINGLES_RUN_ENABLED??process.env.WPU_SINGLES_RUN_ENABLED)==="true"||!!event&&(event===pilot||externalRosterEnabled(event));
}

export function standaloneKnockoutEnabled(){
  const context=(globalThis as unknown as Record<symbol,{env?:{WPU_STANDALONE_KNOCKOUT_ENABLED?:string}}|undefined>)[Symbol.for("__cloudflare-context__")];
  return (context?.env?.WPU_STANDALONE_KNOCKOUT_ENABLED??process.env.WPU_STANDALONE_KNOCKOUT_ENABLED)==="true";
}

