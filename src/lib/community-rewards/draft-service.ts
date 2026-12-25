import {randomUUID} from "node:crypto";
import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {parseCommunityPolicy,type CommunityPolicy} from "./policy.ts";
import {previewSeasonCalendar,type SeasonSetup} from "./season.ts";

const predicate=organiserPredicate("p.organisation_id");
const id=(value:unknown):value is string=>typeof value==="string"&&/^[a-zA-Z0-9:_-]{1,128}$/.test(value);
const name=(value:unknown):value is string=>typeof value==="string"&&value.trim().length>0&&value.trim().length<=100;
const unavailable={status:"unavailable" as const,reason:"The programme or organiser access is unavailable."};
const conflict={status:"conflict" as const,reason:"The programme changed. Reload before saving."};
const invalid={status:"invalid" as const,reason:"Review the programme, rules and season dates."};
type ProgrammeDraft={id:string;organisation:string;name:string;revision:number;policy:CommunityPolicy};
type SeasonConfig=Omit<SeasonSetup,"programme"|"season"|"organisation"|"policy">;
async function ready(){
 const [r]=await queryD1(`SELECT count(*) AS n FROM sqlite_master WHERE
   (type='table' AND name IN ('wpu_community_reward_programmes','wpu_community_reward_policy_editions','wpu_community_reward_season_drafts')) OR
   (type='trigger' AND name IN ('wpu_reward_programme_created','wpu_reward_programme_guard','wpu_reward_programme_revised','wpu_reward_policy_immutable','wpu_reward_policy_no_delete','wpu_reward_season_no_overlap','wpu_reward_season_immutable'))`);
 return r?.n===10;
}
function decode(row:Record<string,unknown>):ProgrammeDraft|undefined{
 try{
   const policy=parseCommunityPolicy(JSON.parse(String(row.policy_json)));
   if(!policy||policy.version!==row.revision)return;
   return {id:String(row.id),organisation:String(row.organisation_id),name:String(row.name),revision:policy.version,policy};
 }catch{return undefined;}
}
// Internal service only. No route, no activation, no event publication.
export async function loadProgrammeDraft(account:string,programme:string){
 if(!id(account)||!id(programme)||!await ready())return undefined;
 const [row]=await queryD1(`SELECT p.* FROM wpu_community_reward_programmes p WHERE p.id=? AND ${predicate}`,[programme,account]);
 return row?decode(row):undefined;
}
export async function createProgrammeDraft(account:string,organisation:string,label:string,raw:unknown){
 const policy=parseCommunityPolicy(raw);
 if(!policy||policy.version!==1||!name(label)||!id(account)||!id(organisation))return invalid;
 if(!await ready())return unavailable;
 const programme=randomUUID();
 const [row]=await queryD1(`INSERT INTO wpu_community_reward_programmes(id,organisation_id,name,revision,policy_json,actor_account_id)
 SELECT ?,o.id,?,1,?,? FROM wpu_organisations o WHERE o.id=? AND ${organiserPredicate("o.id")} RETURNING *`,
 [programme,label.trim(),JSON.stringify(policy),account,organisation,account]);
 const saved=row&&decode(row);
 return saved?{status:"ready" as const,programme:saved,applyEligible:false as const}:unavailable;
}
export async function reviseProgrammePolicy(account:string,programme:string,revision:number,label:string,raw:unknown){
 const policy=parseCommunityPolicy(raw);
 if(!policy||!Number.isSafeInteger(revision)||revision<1||policy.version!==revision+1||!name(label)||!id(programme)||!id(account))return invalid;
 if(!await ready())return unavailable;
 const [row]=await queryD1(`UPDATE wpu_community_reward_programmes AS p SET revision=?,name=?,policy_json=?,actor_account_id=?
 WHERE p.id=? AND p.revision=? AND ${predicate} RETURNING *`,[policy.version,label.trim(),JSON.stringify(policy),account,programme,revision,account]);
 const saved=row&&decode(row);
 if(saved)return {status:"ready" as const,programme:saved,applyEligible:false as const};
 return await loadProgrammeDraft(account,programme)?conflict:unavailable;
}
export async function createSeasonDraft(account:string,programme:string,revision:number,setup:SeasonConfig){
 if(!id(account)||!id(programme)||!Number.isSafeInteger(revision)||revision<1||!setup)return invalid;
 const current=await loadProgrammeDraft(account,programme);
 if(!current)return unavailable;
 if(current.revision!==revision)return conflict;
 const season=randomUUID();
 // Copy only explicit season fields. Never persist a client policy or scope.
 const config={timezone:setup.timezone,start:setup.start,end:setup.end,weeklyDay:setup.weeklyDay,monthlyDay:setup.monthlyDay,championshipDate:setup.championshipDate};
 const preview=previewSeasonCalendar({...config,programme,season,organisation:current.organisation,policy:current.policy});
 if(preview.status!=="ready")return {status:"invalid" as const,reason:preview.reason};
 // Revalidate scope, latest revision and matching immutable policy edition
 // inside the write. The DB trigger also serialises overlapping season requests.
 try{
   const [row]=await queryD1(`INSERT INTO wpu_community_reward_season_drafts(id,programme_id,policy_version,starts_on,ends_on,setup_json,actor_account_id)
     SELECT ?,p.id,p.revision,?,?,?,? FROM wpu_community_reward_programmes p
     JOIN wpu_community_reward_policy_editions v ON v.programme_id=p.id AND v.version=p.revision
     WHERE p.id=? AND p.revision=? AND ${predicate} RETURNING id`,
   [season,config.start,config.end,JSON.stringify(config),account,programme,revision,account]);
   return row?{status:"ready" as const,season,preview,applyEligible:false as const}:conflict;
 }catch(error){
   if(error instanceof Error&&error.message.includes("overlapping season"))return {status:"invalid" as const,reason:"A season already overlaps these dates."};
   throw error;
 }
}
export async function loadSeasonDraft(account:string,season:string){
 if(!id(account)||!id(season)||!await ready())return undefined;
 const [r]=await queryD1(`SELECT s.*,p.organisation_id,v.policy_json FROM wpu_community_reward_season_drafts s
 JOIN wpu_community_reward_programmes p ON p.id=s.programme_id
 JOIN wpu_community_reward_policy_editions v ON v.programme_id=s.programme_id AND v.version=s.policy_version
 WHERE s.id=? AND ${predicate}`,[season,account]);
 if(!r)return;
 try{
   const policy=parseCommunityPolicy(JSON.parse(String(r.policy_json)));
   if(!policy||policy.version!==r.policy_version)return;
   const config=JSON.parse(String(r.setup_json)) as SeasonConfig;
   const preview=previewSeasonCalendar({...config,programme:String(r.programme_id),season,organisation:String(r.organisation_id),policy});
   return preview.status==="ready"?{season,preview,applyEligible:false as const}:undefined;
 }catch{return undefined;}
}
