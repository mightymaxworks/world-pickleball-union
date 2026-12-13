import {isEventId} from "./model.ts";

/** The live acceptance event is opted in by its immutable ID. A global pilot flag
 * never grants team publication or exempts an event from official records. */
export function tournamentTestEventId(){
  const context=(globalThis as unknown as Record<symbol,{env?:Record<string,string>}|undefined>)[Symbol.for("__cloudflare-context__")];
  const id=context?.env?.WPU_TOURNAMENT_TEST_EVENT_ID??process.env.WPU_TOURNAMENT_TEST_EVENT_ID;
  return isEventId(id)?id:undefined;
}
export const isTournamentTestEvent=(event?:string)=>!!event&&event===tournamentTestEventId();
