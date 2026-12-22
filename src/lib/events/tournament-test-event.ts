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
// A previously created private acceptance draft is explicitly opted in by its
// immutable UUID. This is a permanent exclusion from real sporting records, not
// an organiser-wide permission or a runtime flag which could later be removed.
// Keep it after the pilot ends so historical test results never become official.
export const finalAcceptanceDraftId="598b1767-c47b-4f64-bf28-c340c46f6bf8";
// The previous acceptance event is historical. This new fictional fixture is
// separately reserved by immutable ID for the first multi-division end-to-end test.
export const firstEndToEndAcceptanceId="01bcbd5b-bc29-4c27-8bb0-eff4d304a7c5";
export const isFirstEndToEndAcceptanceEvent=(event?:string)=>event===firstEndToEndAcceptanceId;
export const isManagedPilotEvent=(event:string)=>isEventId(event)&&
  (event.startsWith(pilotEventPrefix)||event===finalAcceptanceDraftId||isFirstEndToEndAcceptanceEvent(event));
// Match the exact same set in every SQL consumer. Parentheses matter for NOT
// filters in the public calendar and Passport record queries.
export const pilotEventSQL=(field:string)=>`(${field} LIKE '${pilotEventPrefix}%' OR ${field}='${finalAcceptanceDraftId}' OR ${field}='${firstEndToEndAcceptanceId}')`;
export const isAcceptanceEvent=(event:string)=>isManagedPilotEvent(event)||acceptanceEventIds().includes(event);

// Team operations are separate from Harbour's fixture seeding and test-role controls.
export const isTeamAcceptanceEvent=(event?:string)=>!!event&&(isManagedPilotEvent(event)||isTournamentTestEvent(event));

