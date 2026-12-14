export function rallyPilotEnabled(event:string){
  const context=(globalThis as unknown as Record<symbol,{env?:Record<string,string>}|undefined>)[Symbol.for("__cloudflare-context__")];
  return !!event&&event===(context?.env?.WPU_REFEREE_RALLY_EVENT_ID??process.env.WPU_REFEREE_RALLY_EVENT_ID);
}
