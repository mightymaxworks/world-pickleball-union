import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {runMandarinProbe,type MandarinProbeResult} from "./pa-mandarin.ts";
import {voiceBindings} from "./pa-voice.ts";

type Config={account:string;gateway:string;expires:number;origin?:string};
type Settings={WPU_PA_PROBE_ACCOUNT?:unknown;WPU_PA_PROBE_GATEWAY?:unknown;WPU_PA_PROBE_EXPIRES?:unknown;WPU_PA_PROBE_AUDIO_ORIGIN?:unknown};
export function probeConfig(settings:Settings|undefined,now=Date.now()):Config|null{
  const account=settings?.WPU_PA_PROBE_ACCOUNT,gateway=settings?.WPU_PA_PROBE_GATEWAY,expiry=settings?.WPU_PA_PROBE_EXPIRES,origin=settings?.WPU_PA_PROBE_AUDIO_ORIGIN;
  if(typeof account!=="string"||! /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(account)||
    typeof gateway!=="string"||! /^[a-zA-Z0-9_-]{1,64}$/.test(gateway)||typeof expiry!=="string"||
    ! /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(expiry))return null;
  const expires=Date.parse(expiry);
  if(!Number.isFinite(expires)||expires<=now||expires-now>30*60*1000)return null;
  if(origin!==undefined&&typeof origin!=="string")return null;
  return {account,gateway,expires,origin};
}
function configured(){
  const context=(globalThis as unknown as Record<symbol,{env?:Settings}|undefined>)[Symbol.for("__cloudflare-context__")];
  return probeConfig(context?.env);
}
const authorisedSQL=organiserPredicate("o.id");
export async function probeAllowed(account:string|null,config=configured()){
  if(!account||!config||account!==config.account||!voiceBindings()?.WPU_REHEARSAL_AI)return false;
  const [row]=await queryD1(`SELECT 1 AS ok FROM wpu_organisations o WHERE ${authorisedSQL} LIMIT 1`,[account]);
  return row?.ok===1;
}
export async function probeState(account:string|null){
  if(!await probeAllowed(account))return null;
  const [table]=await queryD1("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='wpu_pa_voice_probe'");
  if(!table?.ok)return null;
  const [row]=await queryD1("SELECT status FROM wpu_pa_voice_probe WHERE probe_key='mandarin-v1'");
  return row?String(row.status):"ready";
}
export function validProbeBody(body:Record<string,unknown>|null){
  return !!body&&Object.keys(body).length===1&&body.sample==="fixed-fictional";
}
export async function executeVoiceProbe(account:string|null):Promise<MandarinProbeResult|null>{
  const config=configured(),ai=voiceBindings()?.WPU_REHEARSAL_AI;
  if(!config||!ai||!account||account!==config.account)return null;
  // Reserve before spending, and recheck current authority in the same SQL
  // statement. A crash must leave the reservation consumed, not replayable.
  const [claim]=await queryD1(`INSERT INTO wpu_pa_voice_probe(probe_key,status)
      SELECT 'mandarin-v1','reserved' WHERE unixepoch() < ?
      AND EXISTS(SELECT 1 FROM wpu_organisations o WHERE ${authorisedSQL})
      ON CONFLICT(probe_key) DO NOTHING RETURNING probe_key`,
      [Math.floor(config.expires/1000),account]);
  if(!claim)return null;
  const result=await runMandarinProbe(ai,config.gateway,config.origin);
  // Never store the audio, response URL or account. No automatic retries.
  await queryD1("UPDATE wpu_pa_voice_probe SET status=?,completed_at=unixepoch() WHERE probe_key='mandarin-v1' AND status='reserved' RETURNING probe_key",[result.status]);
  return result;
}
