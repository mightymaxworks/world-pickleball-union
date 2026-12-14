import {isEventId} from "./model.ts";

/** The live acceptance event is opted in by its immutable ID. A global pilot flag
 * never grants team publication or exempts an event from official records. */
export function tournamentTestEventId(){
  const context=(globalThis as unknown as Record<symbol,{env?:Record<string,string>}|undefined>)[Symbol.for("__cloudflare-context__")];
  const id=context?.env?.WPU_TOURNAMENT_TEST_EVENT_ID??process.env.WPU_TOURNAMENT_TEST_EVENT_ID;
  return isEventId(id)?id:undefined;
}
export const isTournamentTestEvent=(event?:string)=>!!event&&event===tournamentTestEventId();

// A separate first-host rehearsal can use a published share link without
// inheriting Harbour's team tools, seeding privileges or fixture identity.
export function hostAcceptanceEventId(){
  const context=(globalThis as unknown as Record<symbol,{env?:Record<string,string>}|undefined>)[Symbol.for("__cloudflare-context__")];
  const id=context?.env?.WPU_HOST_ACCEPTANCE_EVENT_ID??process.env.WPU_HOST_ACCEPTANCE_EVENT_ID;
  return isEventId(id)?id:undefined;
}
export function acceptanceEventIds(){
  return [tournamentTestEventId(),hostAcceptanceEventId()].filter((id):id is string=>!!id);
}
export const isAcceptanceEvent=(event:string)=>acceptanceEventIds().includes(event);
