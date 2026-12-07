import { createHash, randomBytes } from "node:crypto";
import { isCalendarDate } from "../events/competition.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { queryD1 } from "../supporters-db.ts";
import { createPrivateRun, privateView, RunError, runCommand, type Actor, type Command, type PrivateRun } from "./private-run.ts";

export function privateTeamPilotEnabled(){
  const context=(globalThis as unknown as Record<symbol,{env?:{WPU_PRIVATE_TEAM_PILOT_ENABLED?:string}}|undefined>)[Symbol.for("__cloudflare-context__")];
  return (context?.env?.WPU_PRIVATE_TEAM_PILOT_ENABLED??process.env.WPU_PRIVATE_TEAM_PILOT_ENABLED)==="true";
}
const verifiedAccount=`a.status='active' AND EXISTS(
  SELECT 1 FROM wpu_auth_emails h WHERE h.account_id=a.id AND h.verified_at IS NOT NULL)`;
const digest=(code:string)=>createHash("sha256").update(code).digest("hex");
type Context={actor:Actor;eventDate?:string;published:boolean;revision:number;state?:PrivateRun};
async function load(account:string,event:string):Promise<Context>{
  const [r]=await queryD1(`SELECT s.revision,s.state_json,e.published_revision,json_extract(e.draft_json,'$.date') AS event_date,
    p.id,p.display_name,p.birth_date,p.gender,q.person_id AS passport,(${organiserPredicate("e.organisation_id")}) AS organiser
    FROM wpu_studio_events e JOIN wpu_accounts a ON a.id=? AND ${verifiedAccount}
    JOIN wpu_persons p ON p.id=a.person_id LEFT JOIN wpu_player_profiles q ON q.person_id=p.id
    LEFT JOIN wpu_private_team_editions s ON s.event_id=e.id AND s.revision=(
      SELECT MAX(previous.revision) FROM wpu_private_team_editions previous WHERE previous.event_id=e.id)
    WHERE e.id=?`,[account,account,event]);
  if(!r)throw new RunError(404,"Private tournament not found.");
  const actor:Actor={person:String(r.id),organiser:r.organiser===1};
  if(r.passport&&typeof r.birth_date==="string"&&isCalendarDate(r.birth_date)&&(r.gender==="male"||r.gender==="female")){
    actor.passport={name:String(r.display_name),birthDate:r.birth_date,gender:r.gender==="male"?"men":"women"};
  }
  return {actor,eventDate:typeof r.event_date==="string"&&isCalendarDate(r.event_date)?r.event_date:undefined,published:r.published_revision!==null,
    revision:Number(r.revision??0),state:r.state_json?JSON.parse(String(r.state_json)) as PrivateRun:undefined};
}
export async function readPrivateTeamRun(account:string,event:string) {
  const ctx=await load(account,event);
  if(!ctx.state)throw new RunError(404,"Private tournament not found.");
  return {revision:ctx.revision,run:privateView(ctx.state,ctx.actor)};
}
export async function changePrivateTeamRun(account:string,event:string,cmd:Command){
  const ctx=await load(account,event);
  const action=cmd.action;
  if(typeof action!=="string")throw new RunError(400,"Choose a tournament command.");
  if(action!=="create"&&!ctx.state)throw new RunError(404,"Private tournament not found.");
  if(action!=="create"&&action!=="join"&&ctx.state)privateView(ctx.state,ctx.actor);
  if(action!=="create"&&action!=="join"&&action!=="submit-lineup"&&!ctx.actor.organiser)
    throw new RunError(403,"Only the event organiser can do that.");
  if(action!=="join"&&cmd.revision!==ctx.revision)throw new RunError(409,"This tournament has changed. Reload before applying the command.");
  let next:PrivateRun, invite:string|undefined;
  if(action==="create"){
    if(!ctx.actor.organiser)throw new RunError(404,"Private tournament not found.");
    if(ctx.state||ctx.published||!ctx.eventDate)throw new RunError(409,"Choose an unpublished draft with an event date and no private run.");
    next=createPrivateRun(ctx.eventDate);
  }else{
    let secret:string|undefined;
    if(action==="invite"){invite=randomBytes(24).toString("hex");secret=digest(invite);}
    if(action==="join"){
      if(typeof cmd.invite!=="string"||!(/^[0-9a-f]{48}$/).test(cmd.invite))throw new RunError(404,"Team invitation not found.");
      secret=digest(cmd.invite);
    }
    next=runCommand(ctx.state!,ctx.actor,cmd,secret);
  }
  const organiserOnly=action!=="join"&&action!=="submit-lineup";
  const written=await queryD1(`INSERT INTO wpu_private_team_editions(event_id,revision,actor_account_id,action,state_json)
    SELECT e.id,?,a.id,?,? FROM wpu_studio_events e JOIN wpu_accounts a ON a.id=? AND ${verifiedAccount}
    WHERE e.id=? AND (?=0 OR ${organiserPredicate("e.organisation_id")})
      AND (?<>'create' OR e.published_revision IS NULL)
      AND COALESCE((SELECT MAX(revision) FROM wpu_private_team_editions WHERE event_id=e.id),0)=?
    ON CONFLICT(event_id,revision) DO NOTHING RETURNING revision`,[
    ctx.revision+1,action,JSON.stringify(next),account,event,Number(organiserOnly),account,action,ctx.revision,
  ]);
  if(!written.length)throw new RunError(409,"This tournament or your access changed. Reload before continuing.");
  return {revision:ctx.revision+1,run:privateView(next,ctx.actor),...(invite?{invite}:{})};
}
