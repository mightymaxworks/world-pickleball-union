import type {WaypointLocale} from "../waypoint/locale.ts";
import {type CallRow} from "./court-calls.ts";
type Ai={run:(model:string,input:Record<string,unknown>,options?:{gateway:{id:string}})=>Promise<unknown>};
type Rate={limit:(opts:{key:string})=>Promise<{success:boolean}>};
type VoiceBindings={WPU_REHEARSAL_AI?:Ai;WPU_REHEARSAL_RATE?:Rate};
export function voiceBindings(){return (globalThis as unknown as Record<symbol,{env?:VoiceBindings}|undefined>)[Symbol.for("__cloudflare-context__")]?.env;}
export const voiceModel=(locale:WaypointLocale)=>locale==="en"?"@cf/deepgram/aura-2-en":null;
export function voiceInput(locale:WaypointLocale,row:CallRow){
  // The two fixed demo references are pronounced naturally, while the visual
  // board retains the exact published demo code.
  if(row.code!=="DEMO-02"&&row.code!=="DEMO-03")throw Error("Not a pilot code");
  const match=row.code==="DEMO-02"?2:3,court=row.court==="Court 1"?1:2;
  if(locale!=="en")throw Error("Natural Mandarin provider unavailable");
  const digits=["zero","one","two","three"];
  const text=`Attention, please. This is a rehearsal announcement. Players for match Demo zero ${digits[match]}, please report to court ${digits[court]}. Thank you.`;
  return {text,speaker:"luna",encoding:"mp3"};
}
// Never resolve external audio URLs or render arbitrary text. Bound data sizes
// and verify an MP3 frame or ID3 header before replying to the authenticated terminal.
const maxBytes=1_800_000;
function mp3(bytes:Uint8Array){return bytes.length>=128&&bytes.length<=maxBytes&&(bytes[0]===0x49&&bytes[1]===0x44&&bytes[2]===0x33||bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0);}
export async function validatedMp3Bytes(result:unknown):Promise<Uint8Array|null>{
  if(result instanceof Response)result=result.body;
  if(result instanceof ReadableStream){
    const reader=result.getReader(),parts:Uint8Array[]=[];let total=0;
    try{
      while(true){const read=await reader.read();if(read.done)break;
        if(!(read.value instanceof Uint8Array)||total+read.value.length>maxBytes){await reader.cancel();return null;}
        parts.push(read.value);total+=read.value.length;
      }
      const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}return mp3(bytes)?bytes:null;
    }finally{reader.releaseLock();}
  }
  if(result instanceof ArrayBuffer){const bytes=new Uint8Array(result);return mp3(bytes)?bytes:null;}
  if(result instanceof Uint8Array)return mp3(result)?result:null;
  const audio=typeof result==="object"&&result!==null&&"audio" in result?result.audio:undefined;
  if(typeof audio!=="string"||audio.length>Math.ceil(maxBytes*4/3)+4||!/^[A-Za-z0-9+/]+={0,2}$/.test(audio))return null;
  try{const bytes=Uint8Array.from(atob(audio),c=>c.charCodeAt(0));return mp3(bytes)?bytes:null;}catch{return null;}
}
export async function naturalPilotVoice(account:string,row:CallRow,locale:WaypointLocale){
  const model=voiceModel(locale);
  if(!model)return null;
  const env=voiceBindings();
  if(!env?.WPU_REHEARSAL_AI||!env.WPU_REHEARSAL_RATE)return null;
  if(!(await env.WPU_REHEARSAL_RATE.limit({key:"pa-pilot:"+account})).success)return null;
  const raw=await env.WPU_REHEARSAL_AI.run(model,voiceInput(locale,row));
  return validatedMp3Bytes(raw);
}
