// Public, read-only display contract v1. No account, auth, or sporting write authority.
const text=(v,max=240)=>typeof v==="string"&&v.length<=max?v:undefined;
const pair=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=99)?[...v]:undefined;
const code=v=>typeof v==="string"&&/^[A-Za-z0-9._:-]{1,160}$/.test(v)?v:undefined;
const lang=v=>v==="en"||v==="zh-Hans"?v:undefined;
export class WaypointPublicError extends Error{
 constructor(kind){super("Waypoint public display: "+kind);this.name="WaypointPublicError";this.kind=kind;}
}
export function projectDisplayV1(value,{slug,locale}){
 if(!value||value.version!==1||value.slug!==slug||value.locale!==locale||
 !Array.isArray(value.matches)||value.matches.length>10000||
 !text(value.title,1000)||!text(value.date,10)||!text(value.timezone,100)||!text(value.generatedAt,40))
  throw new WaypointPublicError("contract");
 const codes=new Set(),matches=[];
 for(const m of value.matches){
  if(!m||!code(m.code)||codes.has(m.code.toLowerCase())||!["scheduled","playing","complete"].includes(m.status)||
    !text(m.date,10)||!text(m.time,20)||!text(m.court,200)||!text(m.courtLabel,200)||!text(m.division,250))throw new WaypointPublicError("contract");
  codes.add(m.code.toLowerCase());
  const row={code:m.code,date:m.date,time:m.time,court:m.court,courtLabel:m.courtLabel,division:m.division,status:m.status};
  if(text(m.detail,250))row.detail=m.detail;
  if(m.status==="playing"){
   if(pair(m.score))row.score=pair(m.score);
   if(Array.isArray(m.games)&&m.games.length<=5&&m.games.every(pair))row.games=m.games.map(pair);
   if(m.serve==="a"||m.serve==="b")row.serve=m.serve;
  }
  if(Array.isArray(m.teams)&&m.teams.length===2&&m.teams.every(n=>text(n,250)))row.teams=[...m.teams];
  matches.push(row);
 }
 // Calls are a distinct temporary notification projection; do not copy arbitrary
 // keys, and do not infer call recipients or scoring rights.
 const calls=Array.isArray(value.calls)?value.calls.filter(c=>c&&text(c.id,160)&&code(c.code)&&text(c.date,10)&&text(c.court,200)&&text(c.time,20)&&c.slug===slug&&codes.has(c.code.toLowerCase())).map(c=>({id:c.id,code:c.code,date:c.date,court:c.court,time:c.time,slug:c.slug})):[];
 return {version:1,slug,locale,title:value.title,date:value.date,timezone:value.timezone,generatedAt:value.generatedAt,matches,calls};
}
export function displayUrl(origin,slug,locale="en"){
 let u;try{u=new URL(origin);}catch{throw new WaypointPublicError("configuration");}
 // Only a configured HTTPS origin. Never pass end-user input as origin.
 if(u.protocol!=="https:"||u.username||u.password||u.pathname!=="/"||u.search||u.hash||u.port||
 typeof slug!=="string"||!/^[a-z0-9][a-z0-9-]{0,159}$/.test(slug)||!lang(locale))throw new WaypointPublicError("configuration");
 return new URL("/events/"+encodeURIComponent(slug)+"/display/feed?lang="+locale,u);
}
async function boundedJSON(response){
 const limit=2*1024*1024;
 if(Number(response.headers.get("content-length"))>limit||!response.body)throw new WaypointPublicError("contract");
 const reader=response.body.getReader(),decoder=new TextDecoder(),chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new WaypointPublicError("contract");}chunks.push(decoder.decode(value,{stream:true}));}chunks.push(decoder.decode());return JSON.parse(chunks.join(""));}
 catch(e){if(e instanceof WaypointPublicError)throw e;throw new WaypointPublicError("contract");}
 finally{reader.releaseLock();}
}
export function createPublicClient({origin,fetchImpl=globalThis.fetch,timeoutMs=8000}){
 if(typeof fetchImpl!=="function"||!Number.isSafeInteger(timeoutMs)||timeoutMs<100||timeoutMs>30000)throw new WaypointPublicError("configuration");
 return Object.freeze({
 async display(slug,locale="en"){
  const url=displayUrl(origin,slug,locale);
  let response;
  try{response=await fetchImpl(url,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(timeoutMs)});}
  catch{throw new WaypointPublicError("unavailable");}
  if(response.status===404)throw new WaypointPublicError("missing");
  if(!response.ok||!/^application\/json(?:;|$)/i.test(response.headers.get("content-type")??""))throw new WaypointPublicError("unavailable");
  return projectDisplayV1(await boundedJSON(response),{slug,locale});
 }
 });
}