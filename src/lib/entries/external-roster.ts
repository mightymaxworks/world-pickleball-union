import { isManagedPilotEvent } from "../events/tournament-test-event.ts";
import { usesStartingScoreRules } from "../events/starting-score.ts";
import { completePassport, searchRosterPassports, verifiedRosterPassport } from "./roster-passports.ts";
import { createHash,randomUUID } from "node:crypto";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { isIndividualEntryKind,type Division } from "../events/competition.ts";
import { type EventRecord } from "../events/model.ts";
import { queryD1 } from "../supporters-db.ts";
import { acceptanceRosterEnabled, externalRosterEnabled, type Entrant } from "../tournaments/entrant.ts";
import { MIN_PAIRS, MAX_PAIRS } from "../tournaments/round-robin.ts";
import { MIN_POOL_PAIRS, MAX_POOL_PAIRS } from "../tournaments/live-pools.ts";
import { canRegisterDivision,meetsMinimumAge } from "./model.ts";
import { rosterPlayerName } from "./chinese-name.ts";
import { isChineseName, parseExternalCsv,playerDetails,playerReference,type PlayerDetails } from "./external-csv.ts";

type PrivatePlayer={key:string;name:string;details?:PlayerDetails;pinyinOverride?:string;passport?:{person:string;code:string};fromPassport?:true};
export type ExternalEntrant=Entrant&{players:PrivatePlayer[];batch?:string};
type StoredRoster={divisionId:string;receipt:string;entries:ExternalEntrant[]};
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const bad=(status:number,error:string)=>({ok:false as const,status,error});
export async function externalRosterReady(event:string,rotationPrivate=false) {
  if(!externalRosterEnabled(event)&&!acceptanceRosterEnabled(event)&&!rotationPrivate)return false;
  const [schema]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE name IN ('wpu_event_external_rosters','wpu_external_roster_attach','wpu_external_roster_no_mixed_registration','wpu_external_roster_keep_published')");
  return schema?.n===4;
}
export async function privateRosterReady(){
  const [row]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='trigger' AND name='wpu_private_roster_attach_on_publish'");
  return row?.ready===1;
}
export async function mixedEntryReady(){
  const [row]=await queryD1("SELECT 1 AS ok FROM sqlite_master WHERE type='trigger' AND name='wpu_external_roster_mode_update'");
  return row?.ok===1;
}
export async function externalSinglesInUse(event:string) {
  const [row]=await queryD1("SELECT 1 AS enabled FROM wpu_event_registration WHERE event_id=? AND kind='singles' AND closes_at=0 LIMIT 1",[event]);
  return !!row;
}
export async function readExternalRoster(account:string,event:string,division?:string){
  const rows=await queryD1(`SELECT x.division_id,x.receipt,x.entries_json FROM wpu_event_external_rosters x JOIN wpu_studio_events e ON e.id=x.event_id
    WHERE e.id=? AND ${organiserPredicate("e.organisation_id")} ${division?"AND x.division_id=?":""} ORDER BY x.division_id COLLATE BINARY`,[event,account,...(division?[division]:[])]);
  return rows.map(r=>({divisionId:String(r.division_id),receipt:String(r.receipt),entries:(JSON.parse(String(r.entries_json)) as ExternalEntrant[]).map(e=>({...e,label:rosterLabel(e.players)}))}));
}
export async function organiserRosterEditingReady(){
  const [row]=await queryD1("SELECT 1 AS ok FROM sqlite_master WHERE type='trigger' AND name='wpu_external_roster_edit_before_lock'");
  return row?.ok===1;
}
const kindOf=(d:Division)=>isIndividualEntryKind(d.kind)?"singles":"doubles";
export function canImportExternalDivision(d:Division,managed=false){
  if(d.kind==="rotational-doubles")return d.format===d.kind&&d.entry.mode==="open"&&!!d.rotation&&Number.isInteger(d.capacity)&&d.capacity!==null&&d.capacity>=4&&d.capacity<=48;
  if(d.entry.mode!=="open"||!canRegisterDivision(d,managed)||!d.capacity)return false;
  return d.format==="pools"?d.capacity>=MIN_POOL_PAIRS&&d.capacity<=MAX_POOL_PAIRS:
    d.format==="round-robin"&&d.capacity>=MIN_PAIRS&&d.capacity<=MAX_PAIRS;
}
const scopedEvent=(privateEnabled:boolean)=>`e.id=? AND e.revision=? ${privateEnabled?"":"AND e.published_revision=e.revision"} AND ${organiserPredicate("e.organisation_id")}`;
const ordinary=`EXISTS(SELECT 1 FROM wpu_event_registration r WHERE r.event_id=e.id AND r.closes_at>0 AND (r.division_id=? OR ?=0))`;
const locked=`EXISTS(SELECT 1 FROM wpu_tournament_runs x WHERE x.event_id=e.id AND x.division_id=? AND json_array_length(x.state_json,'$.pairs')>0)`;
export async function lockedExternalDivisions(event:string){
  const rows=await queryD1("SELECT division_id FROM wpu_tournament_runs WHERE event_id=? AND json_array_length(state_json,'$.pairs')>0",[event]);
  return rows.map(r=>String(r.division_id));
}
export const externalRosterReceiptSQL=(alias:string)=>`(SELECT json_group_array(json_array(division_id,receipt)) FROM
  (SELECT division_id,receipt FROM wpu_event_external_rosters WHERE event_id=${alias}.id ORDER BY division_id COLLATE BINARY))`;
const rosterVersion=(rows:StoredRoster[])=>JSON.stringify(rows.map(r=>[r.divisionId,r.receipt]));
const editableError="The roster or division changed while you were editing. Reopen the roster and review the latest entries. No change was saved.";
const rosterLabel=(players:PrivatePlayer[])=>players.map(p=>rosterPlayerName(p).displayName).join(" / ");
const makeEntry=(players:PrivatePlayer[],id=randomUUID() as string,batch?:string):ExternalEntrant=>
  ({id,label:rosterLabel(players),players,...(batch?{batch}:{})});
const present=(p:PrivatePlayer,q:PrivatePlayer)=>p.name===q.name&&
  (!p.details?.gender||!q.details?.gender||p.details.gender===q.details.gender)&&
  (!p.details?.birthDate||!q.details?.birthDate||p.details.birthDate===q.details.birthDate);
function validatePlayers(players:PrivatePlayer[],division:Division,date:string){
  for(const p of players){
    const gender=p.details?.gender;
    if(usesStartingScoreRules(division.startingScore)&&!gender)return p.name+" needs a recorded gender for the starting-score rules.";
    if((division.kind==="mens-singles"||division.kind==="mens-doubles")&&gender!=="male")return p.name+" needs Male gender for this division.";
    if((division.kind==="womens-singles"||division.kind==="womens-doubles")&&gender!=="female")return p.name+" needs Female gender for this division.";
    if(!meetsMinimumAge(p.details?.birthDate??undefined,date,division.minimumAge))
      return p.name+" needs a date of birth that meets the "+division.minimumAge+"+ rule on the event date.";
  }
  if(division.kind==="mixed"&&(!players[0]?.details?.gender||!players[1]?.details?.gender||players[0].details.gender===players[1].details.gender))
    return "Mixed Doubles needs one Male and one Female player.";
}
// Preflight draft lists before they become eligible for live check-in.
export async function checkPrivateRosters(account:string,event:string,divisions:Division[],date:string){
  if(!await privateRosterReady())return;
  const rows=await readExternalRoster(account,event);
  if(!rows.length)return {version:rosterVersion(rows),issues:[]};
  const active=new Set((await queryD1("SELECT division_id FROM wpu_event_registration WHERE event_id=?",[event])).map(r=>r.division_id));
  const issues:string[]=[];
  for(const row of rows){
    if(active.has(row.divisionId))continue;
    const division=divisions.find(d=>d.id===row.divisionId);
    if(!division)continue; // The draft may omit this division. Its list stays private.
    if(!canImportExternalDivision(division,isManagedPilotEvent(event))||row.entries.length>division.capacity!||
      row.entries.some(e=>e.players.length!==(kindOf(division)==="singles"?1:2)||validatePlayers(e.players,division,date)))
      issues.push("Review the private player list for "+division.name+". Some entries no longer fit the division settings.");
  }
  return {version:rosterVersion(rows),issues};
}
async function context(account:string,event:EventRecord,divisionId:string){
  const rotationPrivate=event.draft.divisions.some(d=>d.id===divisionId&&d.kind==="rotational-doubles"&&d.format===d.kind);
  if(!await externalRosterReady(event.id,rotationPrivate)||!await organiserRosterEditingReady())return bad(404,"Organiser rosters are not enabled here.");
  const privateEnabled=await privateRosterReady();
  if(!privateEnabled&&event.publishedRevision!==event.revision)return bad(409,"Player list editing is temporarily unavailable. Please try again shortly.");
  const mixed=await mixedEntryReady();
  const [status]=await queryD1(`SELECT ${ordinary} AS ordinary,${locked} AS locked,r.division_json,r.event_date
    FROM wpu_studio_events e LEFT JOIN wpu_event_registration r ON r.event_id=e.id AND r.division_id=? AND r.closes_at=0
    WHERE ${scopedEvent(privateEnabled)}`,
    [divisionId,mixed?1:0,divisionId,divisionId,event.id,event.revision,account]);
  if(!status)return bad(409,editableError);
  if(status.ordinary)return bad(409,"This division uses Passport registration. Use Manage entries to change its player list.");
  const division=typeof status.division_json==="string"?JSON.parse(status.division_json) as Division:event.draft.divisions.find(d=>d.id===divisionId);
  if(!division||!canImportExternalDivision(division,isManagedPilotEvent(event.id)))return bad(422,"Use a supported singles, doubles or private rotational doubles division.");
  if(division.kind==="rotational-doubles"&&(!privateEnabled||status.division_json))return bad(409,"Rotation entries are private preparation only.");
  const [rotation]=rotationPrivate?await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='wpu_rotation_active_allocations'"):[];
  const [reserved]=rotation?.ready===1?await queryD1("SELECT 1 AS active FROM wpu_rotation_active_allocations WHERE event_id=? AND division_id=? AND active=1",[event.id,divisionId]):[];
  const rows=await readExternalRoster(account,event.id);
  const current=rows.find(r=>r.divisionId===divisionId);
  return {ok:true as const,division,rows,current,date:typeof status.event_date==="string"?status.event_date:event.draft.date,
    privateList:!status.division_json&&(!event.publishedRevision||event.publishedRevision!==event.revision),locked:status.locked===1||reserved?.active===1};
}
async function writeRoster(account:string,event:EventRecord,division:string,read:StoredRoster[],entries:ExternalEntrant[],receipt:string){
  const rows=await queryD1(`INSERT INTO wpu_event_external_rosters(event_id,division_id,event_revision,receipt,entries_json,actor_account_id)
    SELECT e.id,?,e.revision,?,?,? FROM wpu_studio_events e
    WHERE ${scopedEvent(await privateRosterReady())} AND NOT ${ordinary} AND NOT ${locked} AND ${externalRosterReceiptSQL("e")}=?
    ON CONFLICT(event_id,division_id) DO UPDATE SET event_revision=excluded.event_revision,receipt=excluded.receipt,
      entries_json=excluded.entries_json,actor_account_id=excluded.actor_account_id RETURNING division_id`,
    [division,receipt,JSON.stringify(entries),account,event.id,event.revision,account,division,(await mixedEntryReady())?1:0,division,rosterVersion(read)]).catch(error=>{if(error instanceof Error&&error.message.includes("release private rotation courts first"))return [];throw error;});
  return rows.length===1;
}
export async function importExternalRoster(account:string,event:EventRecord,divisionId:string,csv:unknown,receipt:unknown,preview:boolean){
  const ctx=await context(account,event,divisionId);
  if(!ctx.ok)return ctx;
  const {division,rows,current}=ctx;
  const kind=kindOf(division);
  const parsed=parseExternalCsv(csv,kind,division.capacity!,1);
  if("error" in parsed)return bad(422,parsed.error);
  const token=hash([event.id,event.revision,divisionId,parsed.groups]);
  const already=()=>current?.receipt===token||current?.entries.some(e=>e.batch===token);
  if(!preview&&receipt!==token)return bad(409,"Preview this roster again before importing it.");
  if(already()){
    const existing=current!.entries.filter(e=>e.batch===token);
    return preview?{ok:true as const,receipt:token,preview:(existing.length?existing:current!.entries).map(e=>e.label)}:
      {ok:true as const,imported:existing.length||current!.entries.length,duplicate:true};
  }
  if(ctx.locked)return bad(409,"The draw is locked. Release any private court reservations before importing entries.");
  const allPlayers=new Map(rows.flatMap(r=>r.entries.flatMap(e=>e.players.map(p=>[p.key,p] as const))));
  const currentPlayers=new Set(current?.entries.flatMap(e=>e.players.map(p=>p.key)));
  const entries=parsed.groups.map(({players})=>makeEntry(players.map(p=>{
    const scopedRef=p.reference.startsWith("~row-")?[divisionId,token,p.reference]:p.reference;
    const key="external:"+hash([event.id,scopedRef]);
    return {key,name:p.name,...(p.details?{details:p.details}:{})};
  }),undefined,token));
  for(const e of entries){
    for(const p of e.players){
      const existing=allPlayers.get(p.key);
      if(existing&&!present(p,existing))return bad(422,"A player ID has a different name or eligibility details in another entry. Check the CSV.");
      if(currentPlayers.has(p.key))return bad(422,p.name+" is already entered in this division.");
      if(existing?.pinyinOverride)p.pinyinOverride=existing.pinyinOverride;
      if(existing?.details){
        p.details={...existing.details,gender:existing.details.gender??p.details?.gender??null,
          birthDate:existing.details.birthDate??p.details?.birthDate??null};
      }
    }
    e.label=rosterLabel(e.players);
    const reason=validatePlayers(e.players,division,ctx.date);
    if(reason)return bad(422,reason);
  }
  const combined=[...current?.entries??[],...entries];
  if(combined.length>division.capacity!)return bad(422,"The existing and imported entries exceed the division capacity.");
  if(preview)return {ok:true as const,receipt:token,preview:entries.map(e=>e.label)};
  if(await writeRoster(account,event,divisionId,rows,combined,token))return {ok:true as const,imported:entries.length,duplicate:false};
  const retry=(await readExternalRoster(account,event.id,divisionId))[0];
  return retry?.receipt===token||retry?.entries.some(e=>e.batch===token)?
    {ok:true as const,imported:entries.length,duplicate:true}:bad(409,editableError);
}
export async function organiserExternalRoster(account:string,event:EventRecord,divisionId:string){
  const ctx=await context(account,event,divisionId);
  if(!ctx.ok)return ctx;
  const players=new Map<string,PrivatePlayer>();
  for(const row of ctx.rows)for(const entry of row.entries)for(const p of entry.players)players.set(p.key,p);
  const entries=(ctx.current?.entries??[]).map(e=>({id:e.id,label:e.label,players:e.players.map(({passport,details,...p})=>({
    ...p,...rosterPlayerName(p),...(!p.fromPassport&&details?{details}:{}),...(passport?{passportCode:passport.code}:{})}))}));
  return {ok:true as const,locked:ctx.locked,privateList:ctx.privateList,version:hash([event.revision,rosterVersion(ctx.rows)]),entries,
    players:[...players.values()].map(p=>({key:p.key,name:p.name,...rosterPlayerName(p),pinyinOverride:p.pinyinOverride})).sort((a,b)=>a.name.localeCompare(b.name))};
}
export async function organiserPassportSearch(account:string,event:EventRecord,divisionId:string,input:string){
  const ctx=await context(account,event,divisionId);
  if(!ctx.ok)return ctx;
  if(ctx.locked)return bad(409,"The live draw is locked.");
  return searchRosterPassports(input);
}
export async function editExternalRoster(account:string,event:EventRecord,divisionId:string,command:Record<string,unknown>){
  const ctx=await context(account,event,divisionId);
  if(!ctx.ok)return ctx;
  if(ctx.locked)return bad(409,"The draw is locked. Release any private court reservations before editing the roster.");
  if(command.version!==hash([event.revision,rosterVersion(ctx.rows)]))return bad(409,editableError);
  const entries=ctx.current?.entries??[];
  const index=entries.findIndex(e=>e.id===command.entry);
  if((command.action==="remove-external"||command.entry!==undefined)&&index<0)return bad(404,"Find the entry in the current roster first.");
  const next=[...entries];
  if(command.action==="remove-external")next.splice(index,1);
  else{
    const kind=kindOf(ctx.division);
    if(!Array.isArray(command.players)||command.players.length!==(kind==="doubles"?2:1))return bad(422,"Enter the required players.");
    if(index<0&&next.length>=ctx.division.capacity!)return bad(422,"This division is full.");
    const pool=new Map(ctx.rows.flatMap(r=>r.entries.flatMap(e=>e.players.map(p=>[p.key,p] as const))));
    const occupied=new Set(entries.filter((_,i)=>i!==index).flatMap(e=>e.players.map(p=>p.key)));
    const players:PrivatePlayer[]=[];
    for(const input of command.players){
      if(!input||typeof input!=="object")return bad(422,"Enter each player’s name.");
      let p:PrivatePlayer|undefined;
      if(input.selectedPassportCode!==undefined){
        const code=typeof input.selectedPassportCode==="string"?input.selectedPassportCode.trim().toUpperCase():"";
        if(!completePassport.test(code))return bad(422,"Select a player with a complete WPU Passport ID.");
        const found=await verifiedRosterPassport(code);
        if(!found)return bad(422,"No active verified Passport matches this ID.");
        const {profile}=found;
        const person=String(profile.person_id),name=String(profile.display_name);
        const previous=[...pool.values()].find(player=>player.passport?.person===person);
        p={key:previous?.key??"passport:"+hash([event.id,person]),name,passport:{person,code},fromPassport:true,
          details:{firstName:String(profile.given_name??name),lastName:String(profile.family_name??""),
            gender:profile.gender==="male"||profile.gender==="female"?profile.gender:null,
            birthDate:typeof profile.birth_date==="string"?profile.birth_date:null},pinyinOverride:previous?.pinyinOverride};
      }else if(typeof input.existing==="string")p=pool.get(input.existing);
      else{
        const details=playerDetails(input);
        if(!details)return bad(422,"Enter first and last names and a valid date of birth, or leave the date blank.");
        const old=entries[index]?.players[players.length];
        const reference=input.reference??"";
        if(typeof reference!=="string"||reference&&!playerReference.test(reference))return bad(422,"Use letters, numbers, dots, dashes or underscores for the player ID.");
        if(old&&reference)return bad(422,"The player ID cannot change during an edit. Use the existing player picker to replace this slot.");
        const key=old?.key??"external:"+hash([event.id,reference?reference.toLowerCase():randomUUID()]);
        p={key,name:details.firstName+" "+details.lastName,details,passport:old?.passport,pinyinOverride:old?.pinyinOverride};
        if(!old&&pool.has(key))return bad(422,"That player ID is already in this event. Select the existing player instead.");
        if(old&&ctx.rows.some(r=>r.entries.some(e=>e.id!==entries[index].id&&e.players.some(q=>q.key===old.key)))&&
          (old.name!==p.name||JSON.stringify(old.details)!==JSON.stringify(details)))
          return bad(422,"This player is used in another entry. Keep their existing details or select a different player for this slot.");
      }
      if(!p)return bad(422,"Choose an existing player from this event.");
      if(input.pinyinOverride!==undefined){
        const value=typeof input.pinyinOverride==="string"?input.pinyinOverride.trim():null;
        if(value===null||value.length>120||value&&!/^[\p{Script=Latin}][\p{Script=Latin}\p{M} '’-]*$/u.test(value))
          return bad(422,"Use Latin letters, spaces, apostrophes or hyphens for pinyin. Leave it blank to use automatic spelling.");
        if(value&&!isChineseName(p.name))return bad(422,"A pinyin spelling can only be added to a Chinese name.");
        p={...p,pinyinOverride:value||undefined};
      }else if(!isChineseName(p.name)&&p.pinyinOverride){
        p={...p,pinyinOverride:undefined};
      }
      if(input.selectedPassportCode===undefined&&input.passportCode!==undefined){
        if(typeof input.passportCode!=="string"||input.passportCode.length>64)return bad(422,"Enter a valid Passport player ID.");
        const code=input.passportCode.trim().toUpperCase();
        if(!code)p={...p,passport:undefined};
        else{
          const [link]=await queryD1(`SELECT p.person_id,p.public_player_code,n.display_name FROM wpu_player_profiles p JOIN wpu_persons n ON n.id=p.person_id
            WHERE upper(p.public_player_code)=? AND EXISTS(SELECT 1 FROM wpu_event_entries t
              WHERE t.event_id=? AND t.status='confirmed' AND p.person_id IN(t.lead_id,t.partner_id))
              AND EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails m ON m.account_id=a.id AND m.verified_at IS NOT NULL
                WHERE a.person_id=p.person_id AND a.status='active')`,[code,event.id]);
          if(!link)return bad(422,"No confirmed entry in this event uses that Passport player ID.");
          const identityName=(value:string)=>value.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
          if(identityName(p.name)!==identityName(String(link.display_name)))
            return bad(422,"The imported name does not match this Passport player ID. Check both before linking.");
          const [claims]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='wpu_event_passport_claims'");
          if(claims?.ready===1&&(await queryD1(`SELECT 1 FROM wpu_event_passport_claims
            WHERE event_id=? AND player_key=? AND action='claim' AND person_id<>?`,[event.id,p.key,link.person_id])).length)
            return bad(409,"This imported player has already claimed results on a different Passport.");
          p={...p,passport:{code:String(link.public_player_code),person:String(link.person_id)}};
        }
      }
      if(p.passport&&ctx.rows.some(r=>r.entries.some(e=>e.id!==entries[index]?.id&&e.players.some(q=>
        q.passport&&q.passport.person!==p!.passport!.person&&q.key===p!.key))))
        return bad(422,"This event player is already linked to a different Passport in another entry.");
      const samePassport=(q:PrivatePlayer)=>!!p!.passport&&q.passport?.person===p!.passport.person;
      if(players.some(samePassport)||entries.some((e,i)=>i!==index&&e.players.some(samePassport)))
        return bad(422,"That Passport player is already entered in this division.");
      if(occupied.has(p.key)||players.some(x=>x.key===p!.key))return bad(422,p.name+" is already in this division.");
      players.push(p);
    }
    const reason=validatePlayers(players,ctx.division,ctx.date);
    if(reason)return bad(422,reason);
    const entry=makeEntry(players,entries[index]?.id,entries[index]?.batch);
    if(index<0)next.push(entry);else next[index]=entry;
  }
  if(await writeRoster(account,event,divisionId,ctx.rows,next,randomUUID()))return {ok:true as const};
  const updated=await context(account,event,divisionId);
  if(!updated.ok)return updated;
  return bad(409,updated.locked?"The live draw has just been locked. The roster was not changed.":editableError);
}


