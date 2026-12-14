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
// A server-reserved UUID v8 prefix marks events created in approved pilot workspaces.
export const pilotOrganiserPrefix="organiser-pilot:";
const pilotEventPrefix="a2d2e9d7-7a58-8";
export const pilotEventId=(uuid:string)=>pilotEventPrefix+uuid.slice(pilotEventPrefix.length);
export const isManagedPilotEvent=(event:string)=>isEventId(event)&&event.startsWith(pilotEventPrefix);
export const pilotEventSQL=(field:string)=>`${field} LIKE '${pilotEventPrefix}%'`;
export const isAcceptanceEvent=(event:string)=>isManagedPilotEvent(event)||acceptanceEventIds().includes(event);

// Team operations are separate from Harbour's fixture seeding and test-role controls.
export const isTeamAcceptanceEvent=(event?:string)=>!!event&&(isManagedPilotEvent(event)||isTournamentTestEvent(event));
