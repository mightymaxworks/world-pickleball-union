import {randomUUID} from "node:crypto";
import {queryD1} from "../supporters-db.ts";
import type {PlayerIdentity} from "../tournaments/player-avatar.ts";

const tokenPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const adult="n.birth_date IS NOT NULL AND date(n.birth_date,'+0 days')=n.birth_date AND date(n.birth_date,'+18 years')<=date('now')";
const verified="EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id AND e.verified_at IS NOT NULL WHERE a.person_id=n.id AND a.status='active')";
const ownerVerified="EXISTS(SELECT 1 FROM wpu_auth_emails e WHERE e.account_id=a.id AND e.verified_at IS NOT NULL)";
const activeConsent=`c.revoked_at IS NULL AND c.photo_version=v.photo_version AND v.photo_jpeg IS NOT NULL AND ${adult} AND ${verified}`;
const ownerScope="FROM wpu_accounts a JOIN wpu_persons n ON n.id=a.person_id JOIN wpu_player_profiles p ON p.person_id=n.id";
export type PortraitConsentStatus={available:boolean;eligible:boolean;enabled:boolean};
const unavailable:PortraitConsentStatus={available:false,eligible:false,enabled:false};
async function ready(){return Number((await queryD1(`SELECT count(*) AS n FROM sqlite_master WHERE
  (type='table' AND name IN ('wpu_public_portrait_consent','wpu_verified_entrant_portrait_slots','wpu_player_appearance_v2')) OR
  (type='trigger' AND name IN ('wpu_verified_portrait_on_insert','wpu_verified_portrait_on_publish'))`))[0]?.n)===5;}
export async function ownPortraitConsent(account:string):Promise<PortraitConsentStatus>{
  if(!await ready())return unavailable;
  const [r]=await queryD1(`SELECT v.photo_version IS NOT NULL AND v.photo_jpeg IS NOT NULL AND ${adult} AND ${ownerVerified} AS eligible,
    c.public_token IS NOT NULL AND ${activeConsent} AS enabled ${ownerScope}
    LEFT JOIN wpu_player_appearance_v2 v ON v.person_id=n.id LEFT JOIN wpu_public_portrait_consent c ON c.person_id=n.id
    WHERE a.id=? AND a.status='active'`,[account]);
  return r?{available:true,eligible:r.eligible===1,enabled:r.enabled===1}:unavailable;
}
// The current version must be explicitly confirmed. A new upload never inherits consent.
// A revoked or replaced portrait token can no longer retrieve image bytes.
export async function setPortraitConsent(account:string,share:boolean,version?:string):Promise<PortraitConsentStatus|undefined>{
  if(!await ready())return undefined;
  if(!share){
    await queryD1(`UPDATE wpu_public_portrait_consent SET revoked_at=coalesce(revoked_at,datetime('now')) WHERE person_id IN
      (SELECT person_id FROM wpu_accounts WHERE id=? AND status='active')`,[account]);
    const status=await ownPortraitConsent(account);return status.available?status:undefined;
  }
  if(!version||!tokenPattern.test(version))return undefined;
  const [saved]=await queryD1(`INSERT INTO wpu_public_portrait_consent(person_id,photo_version,public_token)
    SELECT n.id,v.photo_version,? ${ownerScope} JOIN wpu_player_appearance_v2 v ON v.person_id=n.id
    WHERE a.id=? AND a.status='active' AND v.photo_version=? AND v.photo_jpeg IS NOT NULL AND ${adult} AND ${ownerVerified}
    ON CONFLICT(person_id) DO UPDATE SET
      public_token=CASE WHEN photo_version=excluded.photo_version AND revoked_at IS NULL THEN public_token ELSE excluded.public_token END,
      consented_at=CASE WHEN photo_version=excluded.photo_version AND revoked_at IS NULL THEN consented_at ELSE datetime('now') END,
      photo_version=excluded.photo_version,revoked_at=NULL RETURNING person_id`,[randomUUID(),account,version]);
  return saved?ownPortraitConsent(account):undefined;
}
const publishedJoin=`JOIN wpu_tournament_runs x ON x.event_id=s.event_id AND x.division_id=s.division_id AND x.public_revision=s.revision
  JOIN wpu_event_registration registration ON registration.event_id=x.event_id AND registration.division_id=x.division_id
  JOIN wpu_studio_events event ON event.id=x.event_id AND event.published_json IS NOT NULL
  JOIN wpu_organisations org ON org.id=event.organisation_id AND org.status='verified'`;
const portraitPath=(token:string)=>"/api/public/player-portrait/"+token;
// Public result rendering receives only the already-visible publication names and
// an opaque revocable image URL. Person IDs and account details stay server-side.
export async function publishedPortraits(slug:string,division:string,revision:number,pairs:readonly string[]):Promise<Record<number,PlayerIdentity[]>>{
  if(!await ready())return {};
  const rows=await queryD1(`SELECT s.pair_index,s.seat,s.name,CASE WHEN ${activeConsent} THEN c.public_token END AS token
    FROM wpu_verified_entrant_portrait_slots s ${publishedJoin} JOIN wpu_persons n ON n.id=s.person_id
    LEFT JOIN wpu_public_portrait_consent c ON c.person_id=n.id LEFT JOIN wpu_player_appearance_v2 v ON v.person_id=n.id
    WHERE event.slug=? AND s.division_id=? AND s.revision=? AND x.public_json IS NOT NULL ORDER BY s.pair_index,s.seat`,[slug,division,revision]);
  const grouped=new Map<number,{seat:number;name:string;token:string|null}[]>();
  for(const r of rows){
    const i=Number(r.pair_index);if(!Number.isInteger(i)||i<0||i>=pairs.length||typeof r.name!=="string")continue;
    const group=grouped.get(i)??[];group.push({seat:Number(r.seat),name:r.name,token:typeof r.token==="string"&&tokenPattern.test(r.token)?r.token:null});grouped.set(i,group);
  }
  const result:Record<number,PlayerIdentity[]>={};
  for(const [i,group] of grouped){
    // Fail closed if a historical or malformed result cannot be matched to exact slots.
    if(group.length>2||!group.every((r,index)=>r.seat===index)||group.map(r=>r.name).join(" / ")!==pairs[i]||!group.some(r=>r.token))continue;
    result[i]=group.map(r=>({name:r.name,...(r.token?{photo:portraitPath(r.token)}:{})}));
  }
  return result;
}
export async function readPublicPortrait(token:string):Promise<Uint8Array<ArrayBuffer>|undefined>{
  if(!tokenPattern.test(token)||!await ready())return undefined;
  const [row]=await queryD1(`SELECT v.photo_jpeg FROM wpu_public_portrait_consent c
    JOIN wpu_player_appearance_v2 v ON v.person_id=c.person_id JOIN wpu_persons n ON n.id=c.person_id
    WHERE c.public_token=? AND ${activeConsent} AND EXISTS(SELECT 1 FROM wpu_verified_entrant_portrait_slots s ${publishedJoin}
      WHERE s.person_id=n.id AND x.public_json IS NOT NULL)`,[token]);
  return typeof row?.photo_jpeg==="string"?Uint8Array.from(Buffer.from(row.photo_jpeg,"base64")):undefined;
}
