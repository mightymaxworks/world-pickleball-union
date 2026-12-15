import type { TestRankingCutoff } from "./test-ranking-cutoff.ts";
import { isManagedPilotEvent, pilotEventSQL } from "../events/tournament-test-event.ts";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { externalRosterReady, privateRosterReady, readExternalRoster } from "./external-roster.ts";
import { rosterPlayerName } from "./chinese-name.ts";
import { batchD1, queryD1 } from "../supporters-db.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { parseDraft } from "../events/model.ts";
import { isSinglesKind, validMinimumAge } from "../events/competition.ts";
import {
  canJoinKind, canRegisterDivision, meetsMinimumAge, parseRegistrationSetup, validBirthDate, type Currency, type EntryPlayer, type EntryStatus,
  type EntryView, type PilotKind, type Registration, type RegistrationInput, type RegistrationSetup, type RegistrationSetupChange, type SavedRegistrationSetup,
} from "./model.ts";

const now=()=>Math.floor(Date.now()/1000);
export const HOLD_SECONDS=20*60;
const active="status NOT IN ('withdrawn','expired')";
const seatRoom=(r:string)=>`(SELECT count(*) FROM wpu_event_entries t WHERE t.event_id=${r}.event_id AND t.division_id=${r}.division_id AND t.reserved=1)<${r}.capacity`;
const noWaiting=(r:string)=>`NOT EXISTS(SELECT 1 FROM wpu_event_entries t WHERE t.event_id=${r}.event_id AND t.division_id=${r}.division_id AND t.status='waitlisted')`;
const ageMinimum="json_extract(r.division_json,'$.minimumAge')";
const meetsAgeSql=(person:"p"|"l")=>`(${ageMinimum} IS NULL OR (
  CAST(substr(r.event_date,1,4) AS INTEGER)-CAST(substr(${person}.birth_date,1,4) AS INTEGER)-
  (substr(r.event_date,6,5)<substr(${person}.birth_date,6,5)))>=${ageMinimum})`;
// Keep the original D1 kind as the entry shape. The locked division snapshot
// is the source of truth for the singles category and its eligibility.
function registrationKind(row:Record<string,unknown>):PilotKind {
  const category=row.category;
  return row.kind==="singles"&&isSinglesKind(category)?category:row.kind as PilotKind;
}
const startingScoresSql=`(${pilotEventSQL("r.event_id")} AND json_type(r.division_json,'$.startingScore')='object'
  AND (json_extract(r.division_json,'$.startingScore.gameTo')<>11 OR EXISTS(
    SELECT 1 FROM json_each(r.division_json,'$.startingScore.matchups') m WHERE json_extract(m.value,'$.ahead')<>'none')))`;
const ranked="json_extract(r.division_json,'$.entry.mode')='ranking'";
const meetsTestCutoffSql=(person:"p"|"l",required:boolean)=>!required?`(${ranked} IS NOT TRUE)`:`(${ranked} AND ${pilotEventSQL("r.event_id")} AND EXISTS (
  SELECT 1 FROM wpu_event_registration_setup setup
  JOIN json_each(setup.setup_json,'$.testCutoff.entries') points
  JOIN wpu_player_profiles profile ON profile.person_id=${person}.id AND profile.public_player_code=json_extract(points.value,'$.code')
  WHERE setup.event_id=r.event_id AND setup.division_id=r.division_id
    AND json_extract(setup.setup_json,'$.testCutoff.track')=json_extract(r.division_json,'$.entry.track')
    AND json_extract(setup.setup_json,'$.testCutoff.date')=json_extract(r.division_json,'$.entry.cutoffDate')
    AND json_extract(points.value,'$.points')>=json_extract(r.division_json,'$.entry.minimum')
))`;
const divisionCategory="json_extract(r.division_json,'$.kind')";

export async function entriesReady() {
  const [row]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_event_registration','wpu_event_entries')");
  return row?.n===2;
}
export async function registrationSetupReady() {
  const [row]=await queryD1("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='wpu_event_registration_setup'");
  return row?.ok===1;
}
function toSetup(row:Record<string,unknown>):SavedRegistrationSetup {
  const settings=parseRegistrationSetup(JSON.parse(String(row.setup_json)));
  if(!settings)throw new Error("Invalid registration setup");
  return {divisionId:String(row.division_id),revision:Number(row.revision),settings};
}
export async function organiserRegistrationSetup(account:string,eventId:string) {
  const rows=await queryD1(`SELECT s.division_id,s.revision,s.setup_json FROM wpu_event_registration_setup s
    JOIN wpu_studio_events e ON e.id=s.event_id WHERE e.id=? AND ${organiserPredicate("e.organisation_id")}`,[eventId,account]);
  return rows.map(toSetup);
}
export async function saveRegistrationSetup(account:string,eventId:string,eventRevision:number,divisionId:string,expected:number,settings:RegistrationSetup) {
  return (await saveRegistrationSetups(account,eventId,eventRevision,[{divisionId,revision:expected,settings}]))?.[0]??null;
}
export async function saveRegistrationSetups(account:string,eventId:string,eventRevision:number,changes:RegistrationSetupChange[]) {
  if(!changes.length||new Set(changes.map(c=>c.divisionId)).size!==changes.length)return null;
  const rows=await queryD1(`WITH selected AS MATERIALIZED (
    SELECT json_extract(value,'$.divisionId') AS division_id,json_extract(value,'$.revision') AS expected,
      json_extract(value,'$.settings') AS setup_json FROM json_each(?)
  ), valid AS MATERIALIZED (
    SELECT e.id AS event_id,s.division_id,s.setup_json FROM wpu_studio_events e CROSS JOIN selected s
    LEFT JOIN wpu_event_registration_setup a ON a.event_id=e.id AND a.division_id=s.division_id
    WHERE e.id=? AND e.revision=? AND ${organiserPredicate("e.organisation_id")}
      AND coalesce(a.revision,0)=s.expected
      AND EXISTS (SELECT 1 FROM json_each(e.draft_json,'$.divisions') d WHERE json_extract(d.value,'$.id')=s.division_id)
      AND NOT EXISTS(SELECT 1 FROM wpu_event_registration r WHERE r.event_id=e.id AND r.division_id=s.division_id)
  )
  INSERT INTO wpu_event_registration_setup(event_id,division_id,setup_json)
    SELECT event_id,division_id,setup_json FROM valid WHERE (SELECT count(*) FROM valid)=(SELECT count(*) FROM selected)
    ON CONFLICT(event_id,division_id) DO UPDATE SET setup_json=excluded.setup_json,revision=wpu_event_registration_setup.revision+1
    RETURNING division_id,revision,setup_json`,[JSON.stringify(changes),eventId,eventRevision,account]);
  return rows.length===changes.length?rows.map(toSetup):null;
}
export async function entryPlayer(account:string):Promise<EntryPlayer|null> {
  const [r]=await queryD1(`SELECT p.id,p.display_name,p.birth_date,p.gender FROM wpu_accounts a
    JOIN wpu_persons p ON p.id=a.person_id JOIN wpu_player_profiles q ON q.person_id=p.id
    WHERE a.id=? AND a.status='active' AND EXISTS(SELECT 1 FROM wpu_auth_emails m WHERE m.account_id=a.id AND m.verified_at IS NOT NULL)`,[account]);
  const birthDate=validBirthDate(r?.birth_date)?String(r?.birth_date):undefined;
  return r?{id:String(r.id),name:String(r.display_name),hasBirthDate:!!birthDate,...(birthDate?{birthDate}:{}),
    gender:r.gender==="male"||r.gender==="female"?r.gender:null}:null;
}
export async function saveBirthDate(account:string,value:string) {
  if (!validBirthDate(value)) return false;
  await queryD1(`UPDATE wpu_persons AS p SET birth_date=?,updated_at=datetime('now') WHERE p.birth_date IS NULL
    AND EXISTS(SELECT 1 FROM wpu_accounts a WHERE a.id=? AND a.person_id=p.id AND a.status='active'
      AND EXISTS(SELECT 1 FROM wpu_auth_emails m WHERE m.account_id=a.id AND m.verified_at IS NOT NULL))`,[value,account]);
  return (await entryPlayer(account))?.hasBirthDate===true;
}
export async function openRegistration(account:string,eventId:string,divisionId:string,input:RegistrationInput,paidHost:string|null,setupRevision?:number,testCutoff?:TestRankingCutoff) {
  const [event]=await queryD1(`SELECT e.published_json,e.published_revision,e.organisation_id FROM wpu_studio_events e
    WHERE e.id=? AND e.published_json IS NOT NULL AND ${organiserPredicate("e.organisation_id")}`,[eventId,account]);
  if (!event) return "missing";
  if (input.amount && paidHost!==event.organisation_id) return "payments";
  const snapshot=JSON.parse(String(event.published_json));
  if(snapshot.sanctionPolicy!==1)return "unsupported";
  const draft=parseDraft(snapshot.programme);
  const division=draft?.divisions.find(d=>d.id===divisionId);
  if (!draft||!division||!canRegisterDivision(division,isManagedPilotEvent(eventId))||!division.capacity) return "unsupported";
  if(division.entry.mode==="ranking"&&(!isManagedPilotEvent(eventId)||setupRevision===undefined||
    !testCutoff||testCutoff.track!==division.entry.track||testCutoff.date!==division.entry.cutoffDate))return "cutoff";
  const closeDate=new Intl.DateTimeFormat("sv-SE",{timeZone:draft.timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(input.closesAt*1000));
  if (closeDate>draft.date||input.closesAt<=now()) return "closing";
  const rows=await queryD1(`INSERT INTO wpu_event_registration(event_id,division_id,division_name,kind,capacity,closes_at,fee_minor,currency,terms,contact,division_json,event_date,venue,time_zone)
    SELECT e.id,?,?,?,?,?,?,?,?,?,json(d.value),json_extract(e.published_json,'$.programme.date'),json_extract(e.published_json,'$.programme.venue'),json_extract(e.published_json,'$.programme.timezone')
    FROM wpu_studio_events e JOIN json_each(e.published_json,'$.programme.divisions') d ON json_extract(d.value,'$.id')=?
    WHERE e.id=? AND e.published_revision=? AND e.published_json IS NOT NULL
    AND ${organiserPredicate("e.organisation_id")}
    ${setupRevision===undefined?"":`AND e.revision=e.published_revision AND EXISTS (SELECT 1 FROM wpu_event_registration_setup s
      WHERE s.event_id=e.id AND s.division_id=? AND s.revision=?)`}
    ON CONFLICT(event_id,division_id) DO NOTHING RETURNING division_id`,
    [divisionId,division.name,isSinglesKind(division.kind)?"singles":division.kind,division.capacity,input.closesAt,input.amount,input.currency,input.terms,input.contact,divisionId,eventId,event.published_revision,account,
      ...(setupRevision===undefined?[]:[divisionId,setupRevision])]);
  return rows.length?"ok":"conflict";
}
export async function setRegistrationPaused(account:string,eventId:string,divisionId:string,paused:boolean) {
  const rows=await queryD1(`UPDATE wpu_event_registration AS r SET paused=? WHERE r.event_id=? AND r.division_id=? AND r.closes_at>0 AND
    EXISTS(SELECT 1 FROM wpu_studio_events e WHERE e.id=r.event_id AND e.published_json IS NOT NULL AND ${organiserPredicate("e.organisation_id")}) RETURNING division_id`,
    [paused?1:0,eventId,divisionId,account]);
  return rows.length===1;
}
export async function resetUnusedRegistration(account:string,eventId:string,divisionId:string) {
  const rows=await queryD1(`DELETE FROM wpu_event_registration AS r WHERE r.event_id=? AND r.division_id=?
    AND r.closes_at>0 AND (r.paused=1 OR r.closes_at<=?) AND NOT EXISTS(SELECT 1 FROM wpu_event_entries t WHERE t.event_id=r.event_id AND t.division_id=r.division_id)
    AND EXISTS(SELECT 1 FROM wpu_studio_events e WHERE e.id=r.event_id AND ${organiserPredicate("e.organisation_id")}) RETURNING division_id`,
    [eventId,divisionId,now(),account]);
  return rows.length===1;
}
function registration(r:Record<string,unknown>):Registration {
  return {divisionId:String(r.division_id),name:String(r.division_name),kind:registrationKind(r),capacity:Number(r.capacity),closesAt:Number(r.closes_at),
    ...(Number(r.closes_at)===0?{external:true}:{}),terms:String(r.terms),contact:String(r.contact),accepting:r.paused===0&&Number(r.closes_at)>now(),ended:Number(r.closes_at)<=now(),
    fee:{amount:Number(r.fee_minor),currency:r.currency as Currency}};
}
export async function publicRegistration(slug:string) {
  const rows=await queryD1(`SELECT r.*,${divisionCategory} AS category FROM wpu_event_registration r JOIN wpu_studio_events e ON e.id=r.event_id
    JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified' WHERE e.slug=? AND e.published_json IS NOT NULL AND r.closes_at>0`,[slug]);
  return rows.map(registration);
}
export async function organiserRegistrations(account:string,eventId:string) {
  const rows=await queryD1(`SELECT r.*,${divisionCategory} AS category,t.status,count(t.id) AS n
    FROM wpu_event_registration r JOIN wpu_studio_events e ON e.id=r.event_id
    LEFT JOIN wpu_event_entries t ON t.event_id=r.event_id AND t.division_id=r.division_id
      AND (t.hold_until IS NULL OR t.hold_until>?)
    WHERE r.event_id=? AND ${organiserPredicate("e.organisation_id")}
    GROUP BY r.division_id,t.status`,[now(),eventId,account]);
  const result=new Map<string,Registration>();
  for (const row of rows) {
    const id=String(row.division_id);
    const view=result.get(id)??{...registration(row),counts:{}};
    if(typeof row.status==="string") view.counts![row.status as EntryStatus]=Number(row.n);
    result.set(id,view);
  }
  if([...result.values()].some(r=>r.external)){
    for(const row of await readExternalRoster(account,eventId)){
      const item=result.get(row.divisionId);
      if(item)item.counts={confirmed:row.entries.length};
    }
  }
  return [...result.values()];
}
const entryAdminLocked=(t:string)=>`EXISTS(SELECT 1 FROM wpu_tournament_runs x
  WHERE x.event_id=${t}.event_id AND x.division_id=${t}.division_id AND json_array_length(x.state_json,'$.pairs')>0)`;
const adminEntryVersion=(row:Record<string,unknown>)=>createHash("sha256").update(JSON.stringify([
  row.status,row.partner_id,row.invite,row.payment_ref,row.checkout_attempt])).digest("hex");
export async function entryAdminReady(){
  const [row]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_entry_admin_audit','wpu_tournament_runs')");
  return row?.n===2;
}
type EntryAdminAction="withdraw-entry"|"replace-partner";
function entryAdminBlock(row:Record<string,unknown>,action:EntryAdminAction,time:number){
  if(row.locked===1)return "The draw is locked. Leave this entry in the draw and use the Live desk to handle a match that cannot be played.";
  if(row.payment_ref||row.checkout_attempt||row.status==="paying")return "This entry has a payment or checkout in progress. Contact the event team before changing it. No payment was changed.";
  if(action==="replace-partner"){
    if(row.kind==="singles"||!row.partner_id||row.status!=="confirmed")return "Only a confirmed doubles pair can receive a replacement invitation.";
    if(row.fee_minor!==0)return "Partner replacement is only available for free divisions.";
    if(row.paused===1||Number(row.closes_at)<=time)return "Registration is closed or paused. A new partner must be able to accept before registration closes.";
  }
  if(!["invited","waitlisted","offered","ready","confirmed"].includes(String(row.status)))return "This entry is no longer active. Refresh the entry list.";
  return null;
}
export async function managePassportEntry(account:string,eventId:string,divisionId:string,id:string,action:EntryAdminAction,version:string){
  if(!await entryAdminReady())return {status:503,error:"Organiser entry changes are not available yet. No entry was changed."} as const;
  const scope=`t.id=? AND t.event_id=? AND t.division_id=? AND r.closes_at>0
    AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)
    AND ${organiserPredicate("e.organisation_id")}`;
  const joins=`FROM wpu_event_entries t JOIN wpu_studio_events e ON e.id=t.event_id
    JOIN wpu_event_registration r ON r.event_id=t.event_id AND r.division_id=t.division_id`;
  const params=[id,eventId,divisionId,account];
  const [row]=await queryD1(`SELECT t.*,r.closes_at,r.kind,r.fee_minor,r.paused,${entryAdminLocked("t")} AS locked ${joins} WHERE ${scope}`,params);
  if(!row)return {status:404,error:"This Passport entry is not in the selected division. No entry was changed."} as const;
  const time=now();
  const error=entryAdminBlock(row,action,time);
  if(error)return {status:409,error} as const;
  if(adminEntryVersion(row)!==version)return {status:409,error:"This entry changed since you opened it. Refresh the entries and review the latest details. Nothing was changed."} as const;
  const auditId=randomUUID(), replace=action==="replace-partner", invite=replace?randomBytes(24).toString("hex"):null;
  const check=`${scope} AND NOT ${entryAdminLocked("t")} AND t.status=? AND t.partner_id IS ?
    AND t.invite IS ? AND t.payment_ref IS NULL AND t.checkout_attempt IS NULL
    ${replace?"AND r.fee_minor=0 AND r.paused=0 AND r.closes_at>unixepoch()":""}`;
  await batchD1([
    {sql:`INSERT INTO wpu_entry_admin_audit(id,entry_id,actor,action,from_status,former_partner)
      SELECT ?,t.id,?,?,t.status,t.partner_id ${joins} WHERE ${check}`,
     params:[auditId,account,action,...params,row.status,row.partner_id,row.invite]},
    {sql:`UPDATE wpu_event_entries SET status=?,invite=?,reserved=${replace?"reserved":"0"},hold_until=?,
        partner_id=${replace?"NULL":"partner_id"},queued_at=${replace?"NULL":"queued_at"}
        WHERE id=? AND EXISTS(SELECT 1 FROM wpu_entry_admin_audit WHERE id=? AND entry_id=wpu_event_entries.id)`,
     params:[replace?"invited":"withdrawn",invite,replace?Math.min(Number(row.closes_at),time+HOLD_SECONDS):null,id,auditId]}
  ]);
  const [applied]=await queryD1("SELECT 1 AS ok FROM wpu_entry_admin_audit WHERE id=?",[auditId]);
  if(!applied)return {status:409,error:"The roster, entry or deadline changed before saving. Refresh entries and check the draw. Nothing was changed."} as const;
  if(!replace)await reconcile(eventId,divisionId).catch(()=>undefined);
  return {status:200,updated:true} as const;
}
export async function organiserEntryList(account:string,eventId:string,divisionId:string,offset:number) {
  const [scope]=await queryD1(`SELECT 1 AS ok FROM wpu_studio_events e WHERE e.id=? AND ${organiserPredicate("e.organisation_id")}`,[eventId,account]);
  if(!scope)return {more:false,items:[]};
  const [registered]=await queryD1("SELECT closes_at FROM wpu_event_registration WHERE event_id=? AND division_id=?",[eventId,divisionId]);
  if(registered&&Number(registered.closes_at)===0){
    const entries=(await readExternalRoster(account,eventId,divisionId))[0]?.entries??[];
    return {more:entries.length>offset+50,items:entries.slice(offset,offset+50).map(e=>({
      id:e.id,status:"confirmed" as const,lead:rosterPlayerName(e.players[0]).displayName,partner:e.players[1]?rosterPlayerName(e.players[1]).displayName:null,holdUntil:null}))};
  }
  await reconcile(eventId,divisionId);
  const editable=await entryAdminReady();
  const rows=await queryD1(`SELECT t.id,t.status,t.hold_until,t.partner_id,t.invite,t.checkout_attempt,t.payment_ref,
    r.kind,r.fee_minor,r.paused,r.closes_at,${editable?entryAdminLocked("t"):"0"} AS locked,l.display_name AS lead,p.display_name AS partner
    FROM wpu_event_entries t JOIN wpu_studio_events e ON e.id=t.event_id
    JOIN wpu_event_registration r ON r.event_id=t.event_id AND r.division_id=t.division_id
    JOIN wpu_persons l ON l.id=t.lead_id LEFT JOIN wpu_persons p ON p.id=t.partner_id
    WHERE t.event_id=? AND t.division_id=? AND t.${active} AND ${organiserPredicate("e.organisation_id")}
    ORDER BY CASE t.status WHEN 'confirmed' THEN 0 WHEN 'waitlisted' THEN 2 ELSE 1 END,coalesce(t.queued_at,t.created_at),t.id LIMIT 51 OFFSET ?`,[eventId,divisionId,account,offset]);
  return {more:rows.length>50,items:rows.slice(0,50).map(r=>({id:String(r.id),status:r.status as EntryStatus,lead:String(r.lead),
    partner:typeof r.partner==="string"?r.partner:null,holdUntil:r.hold_until===null?null:Number(r.hold_until),
    ...(editable?{version:adminEntryVersion(r),withdrawBlock:entryAdminBlock(r,"withdraw-entry",now()),
      partnerBlock:r.kind!=="singles"&&r.status==="confirmed"?entryAdminBlock(r,"replace-partner",now()):undefined}:{})}))};
}
// Organiser-only read. Use rehearsal-local player numbers to join across
// divisions without exposing person/account keys to this workspace.
export async function rehearsalRoster(account:string,eventId:string) {
  const rows=await queryD1(`SELECT t.id,t.division_id,t.lead_id,t.partner_id,l.display_name AS lead,p.display_name AS partner
    FROM wpu_event_entries t JOIN wpu_studio_events e ON e.id=t.event_id
    JOIN wpu_event_registration r ON r.event_id=t.event_id AND r.division_id=t.division_id
    JOIN wpu_persons l ON l.id=t.lead_id LEFT JOIN wpu_persons p ON p.id=t.partner_id
    WHERE t.event_id=? AND t.status='confirmed' AND (r.kind='singles' OR t.partner_id IS NOT NULL)
    AND ${organiserPredicate("e.organisation_id")} ORDER BY t.division_id,t.created_at,t.id LIMIT 6001`,[eventId,account]);
  const [hasExternal]=await queryD1("SELECT 1 AS found FROM wpu_event_registration WHERE event_id=? AND closes_at=0 LIMIT 1",[eventId]);
  if(hasExternal||await privateRosterReady()&&await externalRosterReady(eventId)){
    for(const division of await readExternalRoster(account,eventId))for(const entry of division.entries){
      const [lead,partner]=entry.players;
      rows.push({id:entry.id,division_id:division.divisionId,lead_id:lead.passport?.person??lead.key,partner_id:partner?.passport?.person??partner?.key,lead:rosterPlayerName(lead).displayName,partner:partner?rosterPlayerName(partner).displayName:undefined});
    }
  }
  if(rows.length>6000)return null;
  const [waiting]=await queryD1(`SELECT count(*) AS pending FROM wpu_event_entries t JOIN wpu_studio_events e ON e.id=t.event_id
    WHERE t.event_id=? AND t.status IN ('invited','offered','waitlisted','ready')
    AND (t.hold_until IS NULL OR t.hold_until>?) AND ${organiserPredicate("e.organisation_id")}`,[eventId,now(),account]);
  const people=new Map<string,number>();
  function player(key:unknown,value:unknown){
    const p=String(key);
    if(!people.has(p))people.set(p,people.size+1);
    return {id:people.get(p)!,label:String(value)};
  }
  return {entries:rows.map((r,i)=>({id:"confirmed-"+(i+1),division:String(r.division_id),
    players:[player(r.lead_id,r.lead),...(r.partner_id?[player(r.partner_id,r.partner)]:[])]})),pending:Number(waiting?.pending??0)};
}
export async function registrationFor(slug:string,divisionId:string) {
  const [row]=await queryD1(`SELECT r.*,${divisionCategory} AS category,${ageMinimum} AS minimum_age,(${startingScoresSql}) AS handicap,(${ranked}) AS ranked,e.slug,e.organisation_id,json_extract(e.published_json,'$.programme.timezone') AS event_zone FROM wpu_event_registration r JOIN wpu_studio_events e ON e.id=r.event_id
    JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
    WHERE e.slug=? AND r.division_id=? AND r.closes_at>0 AND e.published_json IS NOT NULL`,[slug,divisionId]);
  return row?{...registration(row),eventId:String(row.event_id),hostId:String(row.organisation_id),slug:String(row.slug),timeZone:String(row.event_zone??"UTC"),
    eventDate:String(row.event_date),handicap:row.handicap===1,ranked:row.ranked===1,minimumAge:validMinimumAge(row.minimum_age)?row.minimum_age:undefined}:null;
}
type RegisterContext=NonNullable<Awaited<ReturnType<typeof registrationFor>>>;
export async function meetsTestCutoff(context:RegisterContext,person:string){
  if(!context.ranked)return true;
  const [row]=await queryD1(`SELECT 1 AS eligible FROM wpu_event_registration r JOIN wpu_persons p ON p.id=?
    WHERE r.event_id=? AND r.division_id=? AND ${meetsTestCutoffSql("p",true)}`,[person,context.eventId,context.divisionId]);
  return row?.eligible===1;
}

async function reconcile(eventId:string,divisionId:string) {
  const time=now();
  await queryD1(`UPDATE wpu_event_entries SET status='expired',reserved=0,hold_until=NULL
    WHERE event_id=? AND division_id=? AND status IN ('invited','offered','ready') AND hold_until<=?`,[eventId,divisionId,time]);
  // Allocate open places in queue order. Confirmed or provider-pending seats are never reclaimed by this clock.
  await queryD1(`UPDATE wpu_event_entries SET status='offered',reserved=1,hold_until=?
    WHERE status='waitlisted' AND id IN (
      SELECT t.id FROM wpu_event_entries t JOIN wpu_event_registration r ON r.event_id=t.event_id AND r.division_id=t.division_id
      WHERE t.event_id=? AND t.division_id=? AND t.status='waitlisted' AND r.paused=0 AND r.closes_at>?
      ORDER BY t.queued_at,t.id
      LIMIT (SELECT max(0,r.capacity-(SELECT count(*) FROM wpu_event_entries q
        WHERE q.event_id=r.event_id AND q.division_id=r.division_id AND q.reserved=1))
        FROM wpu_event_registration r WHERE r.event_id=? AND r.division_id=?)
    )`,[time+HOLD_SECONDS,eventId,divisionId,time,eventId,divisionId]);
}

const viewEntry=(r:Record<string,unknown>,playerId:string):EntryView=>{
  const lead=r.lead_id===playerId;
  return {id:String(r.id),status:r.status as EntryStatus,divisionId:String(r.division_id),name:String(r.division_name),
    eventSlug:String(r.slug),eventTitle:String(r.event_title??"WPU tournament"),kind:registrationKind(r),holdUntil:r.hold_until===null?null:Number(r.hold_until),
    seatHeld:r.reserved===1,role:lead?"lead":"partner",...(lead&&r.status==="invited"?{invite:String(r.invite)}:{}),
    fee:{amount:Number(r.fee_minor),currency:r.currency as Currency},...(Number(r.closes_at)===0?{external:true}:{}),terms:String(r.terms),contact:String(r.contact),
    canPay:r.status==="ready"||r.status==="paying"&&r.payer_id===playerId};
};
const entryFields=`t.*,r.kind,${divisionCategory} AS category,r.division_name,r.fee_minor,r.currency,r.terms,r.contact,e.slug,e.organisation_id,json_extract(e.published_json,'$.programme.title') AS event_title`;
const entryJoin=`FROM wpu_event_entries t JOIN wpu_event_registration r ON r.event_id=t.event_id AND r.division_id=t.division_id
  JOIN wpu_studio_events e ON e.id=t.event_id`;
export async function entryFor(context:RegisterContext,playerId:string) {
  await reconcile(context.eventId,context.divisionId);
  const [r]=await queryD1(`SELECT ${entryFields} ${entryJoin} WHERE t.event_id=? AND t.division_id=? AND (t.lead_id=? OR t.partner_id=?)
    ORDER BY CASE WHEN t.${active} THEN 0 ELSE 1 END,t.created_at DESC,t.rowid DESC LIMIT 1`,[context.eventId,context.divisionId,playerId,playerId]);
  return r?viewEntry(r,playerId):null;
}
export async function playerEntries(playerId:string) {
  await queryD1(`UPDATE wpu_event_entries SET status='expired',reserved=0,hold_until=NULL
    WHERE (lead_id=? OR partner_id=?) AND status IN ('invited','offered','ready') AND hold_until<=?`,[playerId,playerId,now()]);
  const rows=await queryD1(`SELECT ${entryFields} ${entryJoin} WHERE t.lead_id=? OR t.partner_id=? ORDER BY t.created_at DESC,t.rowid DESC LIMIT 60`,[playerId,playerId]);
  return rows.map(r=>viewEntry(r,playerId));
}
export async function invitation(context:RegisterContext,code:string) {
  await reconcile(context.eventId,context.divisionId);
  const [r]=await queryD1(`SELECT p.display_name FROM wpu_event_entries t JOIN wpu_persons p ON p.id=t.lead_id
    WHERE t.event_id=? AND t.division_id=? AND t.invite=? AND t.status='invited' AND t.hold_until>?`,[context.eventId,context.divisionId,code,now()]);
  return typeof r?.display_name==="string"?r.display_name:null;
}
export async function startEntry(context:RegisterContext,player:EntryPlayer) {
  if(context.handicap&&!player.gender||!canJoinKind(context.kind,player)||!meetsMinimumAge(player.birthDate,context.eventDate,context.minimumAge))return "ineligible";
  if(!await meetsTestCutoff(context,player.id))return "ranking";
  await reconcile(context.eventId,context.divisionId);
  const time=now(),id=randomUUID(),invite=isSinglesKind(context.kind)?null:randomBytes(24).toString("hex");
  const rows=await queryD1(`WITH choice AS (
    SELECT r.event_id,r.division_id,r.kind,r.fee_minor,(${seatRoom("r")} AND ${noWaiting("r")}) AS room
      FROM wpu_event_registration r JOIN wpu_studio_events e ON e.id=r.event_id
      JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
      JOIN wpu_persons p ON p.id=? AND p.birth_date IS NOT NULL
      WHERE r.event_id=? AND r.division_id=? AND r.paused=0 AND r.closes_at>? AND e.published_json IS NOT NULL
        AND ${meetsAgeSql("p")} AND ${meetsTestCutoffSql("p",context.ranked)} AND (${startingScoresSql} IS NOT TRUE OR p.gender IN ('male','female'))
        AND (CASE ${divisionCategory} WHEN 'mens-singles' THEN p.gender='male' WHEN 'womens-singles' THEN p.gender='female'
          WHEN 'mens-doubles' THEN p.gender='male' WHEN 'womens-doubles' THEN p.gender='female'
          WHEN 'mixed' THEN p.gender IN ('male','female') ELSE 1 END)
  )
  INSERT INTO wpu_event_entries(id,event_id,division_id,lead_id,invite,status,reserved,hold_until,created_at,queued_at)
    SELECT ?,event_id,division_id,?,?,
      CASE WHEN kind<>'singles' THEN 'invited' WHEN NOT room THEN 'waitlisted' WHEN fee_minor=0 THEN 'confirmed' ELSE 'ready' END,
      room,CASE WHEN kind<>'singles' OR (room AND fee_minor>0) THEN ? END,?,
      CASE WHEN kind='singles' AND NOT room THEN ? END
      FROM choice r WHERE NOT EXISTS(SELECT 1 FROM wpu_event_entries t WHERE t.event_id=r.event_id AND t.division_id=r.division_id AND t.${active}
        AND (t.lead_id=? OR t.partner_id=?))
    RETURNING id`,[player.id,context.eventId,context.divisionId,time,id,player.id,invite,time+HOLD_SECONDS,time,time,player.id,player.id]);
  return rows.length?"ok":"unavailable";
}
export async function acceptEntry(context:RegisterContext,player:EntryPlayer,code:string) {
  await reconcile(context.eventId,context.divisionId);
  const time=now();
  const [lead]=await queryD1(`SELECT l.gender,t.lead_id FROM wpu_event_entries t JOIN wpu_persons l ON l.id=t.lead_id
    WHERE t.event_id=? AND t.division_id=? AND t.invite=? AND t.status='invited' AND t.hold_until>?`,[context.eventId,context.divisionId,code,time]);
  if (!lead||lead.lead_id===player.id) return "unavailable";
  if(!await meetsTestCutoff(context,player.id)||!await meetsTestCutoff(context,String(lead.lead_id)))return "ranking";
  if(context.handicap&&(!player.gender||!lead.gender)||!canJoinKind(context.kind,player,(lead.gender??null) as EntryPlayer["gender"])||!meetsMinimumAge(player.birthDate,context.eventDate,context.minimumAge))return "ineligible";
  const rows=await queryD1(`WITH choice AS (
    SELECT t.id,r.fee_minor,(t.reserved=1 OR (${seatRoom("r")} AND ${noWaiting("r")})) AS room
    FROM wpu_event_entries t JOIN wpu_event_registration r ON r.event_id=t.event_id AND r.division_id=t.division_id
    WHERE t.event_id=? AND t.division_id=? AND t.invite=? AND t.status='invited' AND t.hold_until>? AND r.paused=0 AND r.closes_at>?
      AND t.lead_id<>? AND NOT EXISTS(SELECT 1 FROM wpu_event_entries a WHERE a.event_id=t.event_id AND a.division_id=t.division_id
        AND a.${active} AND (a.lead_id=? OR a.partner_id=?))
      AND EXISTS(SELECT 1 FROM wpu_persons l JOIN wpu_persons p ON p.id=? WHERE l.id=t.lead_id
        AND l.birth_date IS NOT NULL AND p.birth_date IS NOT NULL AND ${meetsAgeSql("p")} AND ${meetsAgeSql("l")}
        AND ${meetsTestCutoffSql("p",context.ranked)} AND ${meetsTestCutoffSql("l",context.ranked)}
        AND (${startingScoresSql} IS NOT TRUE OR l.gender IN ('male','female') AND p.gender IN ('male','female'))
        AND (r.kind='doubles' OR r.kind='mens-doubles' AND l.gender='male' AND p.gender='male'
          OR r.kind='womens-doubles' AND l.gender='female' AND p.gender='female' OR r.kind='mixed' AND l.gender<>p.gender))
  )
  UPDATE wpu_event_entries SET partner_id=?,invite=NULL,reserved=choice.room,
    status=CASE WHEN NOT choice.room THEN 'waitlisted' WHEN choice.fee_minor=0 THEN 'confirmed' ELSE 'ready' END,
    hold_until=CASE WHEN choice.room AND choice.fee_minor>0 THEN ? END,queued_at=CASE WHEN NOT choice.room THEN ? END
  FROM choice WHERE wpu_event_entries.id=choice.id AND wpu_event_entries.status='invited' RETURNING id`,
  [context.eventId,context.divisionId,code,time,time,player.id,player.id,player.id,player.id,player.id,time+HOLD_SECONDS,time]);
  return rows.length?"ok":"unavailable";
}
export async function claimOffer(context:RegisterContext,playerId:string,id:string) {
  await reconcile(context.eventId,context.divisionId);
  const time=now();
  const rows=await queryD1(`UPDATE wpu_event_entries SET status=?,hold_until=?
    WHERE id=? AND event_id=? AND division_id=? AND status='offered' AND hold_until>? AND (lead_id=? OR partner_id=?) RETURNING id`,
    [context.fee.amount?"ready":"confirmed",context.fee.amount?time+HOLD_SECONDS:null,id,context.eventId,context.divisionId,time,playerId,playerId]);
  return rows.length===1;
}
async function hasTournamentRuns(){
  const [table]=await queryD1("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='wpu_tournament_runs'");
  return !!table;
}
export async function passportDrawLocked(context:RegisterContext){
  if(!await hasTournamentRuns())return false;
  const [row]=await queryD1("SELECT 1 AS ok FROM wpu_tournament_runs WHERE event_id=? AND division_id=? AND json_array_length(state_json,'$.pairs')>0",[context.eventId,context.divisionId]);
  return !!row;
}
export async function withdrawEntry(context:RegisterContext,playerId:string,id:string) {
  const lockGuard=await hasTournamentRuns()? `AND NOT ${entryAdminLocked("wpu_event_entries")}`:"";
  const rows=await queryD1(`UPDATE wpu_event_entries SET status='withdrawn',invite=NULL,reserved=0,hold_until=NULL
    WHERE id=? AND event_id=? AND division_id=? AND (lead_id=? OR partner_id=?)
    AND status IN ('invited','offered','waitlisted','ready','confirmed') AND payment_ref IS NULL AND checkout_attempt IS NULL ${lockGuard} RETURNING id`,
    [id,context.eventId,context.divisionId,playerId,playerId]);
  if (rows.length)await reconcile(context.eventId,context.divisionId);
  return rows.length===1;
}
