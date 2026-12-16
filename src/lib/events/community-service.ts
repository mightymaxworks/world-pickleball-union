import { randomUUID } from "node:crypto";
import { queryD1 } from "../supporters-db.ts";
import { organiserPredicate } from "./organiser-scope.ts";
import { pilotEventSQL } from "./tournament-test-event.ts";

function communityEnv(key:string) {
  const context=(globalThis as unknown as Record<symbol,{env?:Record<string,string>}|undefined>)[Symbol.for("__cloudflare-context__")];
  return context?.env?.[key]??process.env[key];
}

export function communityPilotEnabled() {
  return communityEnv("WPU_COMMUNITY_EVENTS_PILOT_ENABLED")==="true";
}

export function communityPilotOrganisations() {
  return (communityEnv("WPU_COMMUNITY_EVENTS_PILOT_ORGANISATIONS")??"").split(",").map(id=>id.trim()).filter(Boolean);
}

export async function communityReady() {
  if(!communityPilotEnabled())return false;
  const [row]=await queryD1("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_community_registration','wpu_community_attendance')");
  return row?.n===2;
}

const programme=(field:string)=>`json_extract(e.published_json,'$.programme.${field}')`;
const scope=`e.published_json IS NOT NULL AND ${programme("community.kind")} IN ('clinic','social','festival')
  AND ${pilotEventSQL("e.id")}
  AND EXISTS (SELECT 1 FROM wpu_organisations o WHERE o.id=e.organisation_id AND o.status='verified')
  AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)`;
const count="(SELECT COUNT(*) FROM wpu_community_attendance a WHERE a.event_id=e.id)";
const registrationOpen="EXISTS (SELECT 1 FROM wpu_community_registration r WHERE r.event_id=e.id AND r.is_open=1)";
const canOrganise=organiserPredicate("e.organisation_id");
const hasPassport=`EXISTS(SELECT 1 FROM wpu_accounts a WHERE a.id=? AND a.status='active'
  AND EXISTS(SELECT 1 FROM wpu_auth_emails m WHERE m.account_id=a.id AND m.verified_at IS NOT NULL))`;

export async function publicCommunity(slug:string, account:string|null) {
  const [row]=await queryD1(`SELECT ${programme("community.capacity")} capacity,${programme("community.mode")} mode,
    ${count} total,${registrationOpen} accepting,EXISTS(SELECT 1 FROM wpu_community_attendance a WHERE a.event_id=e.id AND a.account_id=?) booked
    FROM wpu_studio_events e WHERE e.slug=? AND ${scope}`,[account,slug]);
  return row ? {capacity:Number(row.capacity),total:Number(row.total),accepting:row.accepting===1,booked:row.booked===1,walkIn:row.mode==="walk-in"} : null;
}

export async function registerCommunity(slug:string, account:string, name:string) {
  await queryD1(`INSERT INTO wpu_community_attendance(id,event_id,account_id,name)
    SELECT ?,e.id,?,? FROM wpu_studio_events e WHERE e.slug=? AND ${scope} AND ${hasPassport}
      AND ${programme("community.mode")}!='walk-in' AND ${registrationOpen} AND ${count}<${programme("community.capacity")}
    ON CONFLICT(event_id,account_id) DO NOTHING`,[randomUUID(),account,name,slug,account]);
  return publicCommunity(slug,account);
}

export async function communityDesk(id:string,account:string) {
  const [event]=await queryD1(`SELECT ${registrationOpen} accepting FROM wpu_studio_events e WHERE e.id=? AND ${scope} AND ${canOrganise}`,[id,account]);
  if(!event)return null;
  const attendees=await queryD1(`SELECT a.id,a.name,a.checked_in FROM wpu_community_attendance a
    JOIN wpu_studio_events e ON e.id=a.event_id WHERE e.id=? AND ${scope} AND ${canOrganise} ORDER BY a.name,a.id`,[id,account]);
  return {accepting:event.accepting===1,attendees:attendees.map(a=>({id:String(a.id),name:String(a.name),present:a.checked_in===1}))};
}

export async function setCommunityOpen(id:string,account:string,open:boolean) {
  const result=await queryD1(`INSERT INTO wpu_community_registration(event_id,is_open)
    SELECT e.id,? FROM wpu_studio_events e WHERE e.id=? AND ${scope} AND ${canOrganise} AND ${programme("community.mode")}!='walk-in'
    ON CONFLICT(event_id) DO UPDATE SET is_open=excluded.is_open RETURNING event_id`,[open?1:0,id,account]);
  return result.length>0;
}

export async function checkInCommunity(id:string,account:string,attendee:string) {
  const result=await queryD1(`UPDATE wpu_community_attendance SET checked_in=1 WHERE id=? AND event_id=? AND EXISTS(
    SELECT 1 FROM wpu_studio_events e WHERE e.id=wpu_community_attendance.event_id AND ${scope} AND ${canOrganise})
    RETURNING id`,[attendee,id,account]);
  return result.length>0;
}

export async function addCommunityGuest(id:string,account:string,name:string,requestId:string) {
  const result=await queryD1(`INSERT INTO wpu_community_attendance(id,event_id,name,checked_in)
    SELECT ?,e.id,?,1 FROM wpu_studio_events e WHERE e.id=? AND ${scope} AND ${canOrganise}
      AND ${count}<${programme("community.capacity")}
    ON CONFLICT(id) DO NOTHING RETURNING id`,[requestId,name,id,account]);
  if(result.length)return true;
  const [prior]=await queryD1(`SELECT a.id FROM wpu_community_attendance a JOIN wpu_studio_events e ON e.id=a.event_id
    WHERE a.id=? AND e.id=? AND a.name=? AND a.account_id IS NULL AND ${scope} AND ${canOrganise}`,[requestId,id,name,account]);
  return !!prior;
}
