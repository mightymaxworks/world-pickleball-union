// Candidate provider adapter. This module is deliberately not connected to the
// dispatch route or capability flag until a real provider and speaker test passes.
import {validatedMp3Bytes} from "./pa-voice.ts";
export const mandarinProviderModel="minimax/speech-2.8-turbo";
export const mandarinProviderVoice="Chinese (Mandarin)_Male_Announcer";
export type MandarinProbeResult =
  | {status:"audio";bytes:Uint8Array}
  | {status:"origin-unapproved";origin:string}
  | {status:"invalid-response"|"unavailable"};
type Ai={run:(model:string,input:Record<string,unknown>,options:{gateway:{id:string}})=>Promise<unknown>};
type Fetch=(url:string,init:RequestInit)=>Promise<Response>;

// No names, event IDs, operator-supplied strings or real competition data.
export function mandarinProbeInput(){
  return {format:"mp3",pitch:0,speed:1,volume:1,voice_id:mandarinProviderVoice,
    text:"各位请注意，这是演练通知。请二号模拟比赛的参赛球员前往二号球场。谢谢。"};
}

function providerAudio(raw:unknown):unknown{
  if(typeof raw!=="object"||raw===null||!("state" in raw)||raw.state!=="Completed"||!("result" in raw))return null;
  const result=raw.result;
  return typeof result==="object"&&result!==null&&"audio" in result?result.audio:null;
}

/** An origin is set by the installation operator only after independently
 * verifying the provider's real delivery origin. Never infer trust from a
 * model-returned URL; an unapproved origin is only reported, not fetched. */
function approvedOrigin(value:string|undefined){
  if(!value)return null;
  try{
    const url=new URL(value);
    return url.protocol==="https:"&&url.origin===value&&!url.username&&!url.password?url.origin:null;
  }catch{return null;}
}

export async function decodeMandarinProbe(raw:unknown,origin?:string,fetchAudio:Fetch=fetch):Promise<MandarinProbeResult>{
  const audio=providerAudio(raw);
  if(typeof audio!=="string"||audio.length>2_400_004)return {status:"invalid-response"};
  if(!audio.startsWith("https://")){
    const bytes=await validatedMp3Bytes({audio});
    return bytes?{status:"audio",bytes}:{status:"invalid-response"};
  }
  if(audio.length>4096)return {status:"invalid-response"};
  let url:URL;
  try{url=new URL(audio);}catch{return {status:"invalid-response"};}
  if(url.protocol!=="https:"||url.username||url.password||url.hash||url.port)return {status:"invalid-response"};
  if(approvedOrigin(origin)!==url.origin)return {status:"origin-unapproved",origin:url.origin};
  try{
    const response=await fetchAudio(url.href,{redirect:"error",credentials:"omit",signal:AbortSignal.timeout(10_000),headers:{Accept:"audio/mpeg"}});
    const type=response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const length=response.headers.get("content-length");
    if(!response.ok||response.redirected||type!=="audio/mpeg"&&type!=="audio/mp3"||
      length!==null&&(!/^\d+$/.test(length)||Number(length)>1_800_000)){
      await response.body?.cancel();return {status:"invalid-response"};
    }
    const bytes=await validatedMp3Bytes(response);
    return bytes?{status:"audio",bytes}:{status:"invalid-response"};
  }catch{return {status:"unavailable"};}
}

/** Caller must reserve a persistent one-use diagnostic allowance before invoking
 * this function. Do not invoke from normal playback; do not retry automatically. */
export async function runMandarinProbe(ai:Ai,gateway:string,origin?:string,fetchAudio:Fetch=fetch):Promise<MandarinProbeResult>{
  if(!/^[a-zA-Z0-9_-]{1,64}$/.test(gateway))return {status:"unavailable"};
  try{
    const result=await ai.run(mandarinProviderModel,mandarinProbeInput(),{gateway:{id:gateway}});
    return await decodeMandarinProbe(result,origin,fetchAudio);
  }catch{return {status:"unavailable"};}
}
