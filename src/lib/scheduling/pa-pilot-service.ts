import {randomUUID} from "node:crypto";
import {queryD1} from "../supporters-db.ts";
import {initialPaState,normalizePaState,paSnapshot,transitionPa,type PaAction,type PaState} from "./pa-pilot.ts";

export async function paPilotAvailable(){
  const [row]=await queryD1("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='wpu_court_pa_pilot'");
  return !!row?.ok;
}
async function read(account:string){
  const [row]=await queryD1("SELECT revision,state_json FROM wpu_court_pa_pilot WHERE owner_account_id=?",[account]);
  return row?{revision:Number(row.revision),state:JSON.parse(String(row.state_json)) as PaState}:null;
}
async function write(account:string,revision:number,state:PaState){
  const [row]=await queryD1("UPDATE wpu_court_pa_pilot SET revision=revision+1,state_json=?,updated_at=unixepoch() WHERE owner_account_id=? AND revision=? RETURNING revision",[JSON.stringify(state),account,revision]);
  return row?Number(row.revision):undefined;
}
export async function readPaPilot(account:string){
  const existing=await read(account);
  const now=Date.now();
  return existing?paSnapshot(existing.state,existing.revision,now):paSnapshot(initialPaState(),0,now);
}
export async function actOnPaPilot(account:string,revision:number,action:PaAction){
  // No user-provided event ID, fixture state, arbitrary speech text or SQL.
  if(revision===0){
    if(action.action!=="arm")return {error:"blocked" as const};
    await queryD1("INSERT INTO wpu_court_pa_pilot(owner_account_id,revision,state_json) VALUES(?,1,?) ON CONFLICT(owner_account_id) DO NOTHING RETURNING revision",[account,JSON.stringify(initialPaState())]);
  }
  const existing=await read(account);
  if(!existing||existing.revision!==(revision===0?1:revision))return {error:"stale" as const};
  const now=Date.now(),state=normalizePaState(existing.state,now);
  const result=transitionPa(state,action,now,randomUUID());
  if(result.error){
    // Persist lease expiry even when the requested operation was denied.
    if(state!==existing.state)await write(account,existing.revision,state);
    return {error:result.error};
  }
  if(result.state===existing.state)return {snapshot:paSnapshot(existing.state,existing.revision,now)};
  const next=await write(account,existing.revision,result.state);
  if(!next)return {error:"stale" as const};
  return {snapshot:paSnapshot(result.state,next,now),claim:result.claim,audio:result.audio};
}
