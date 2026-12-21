import {randomUUID} from "node:crypto";
import {batchD1,queryD1} from "../supporters-db.ts";
import {parseSignupVisibility,SPORTING_NOTICE} from "./signup-visibility.ts";
import {avatarChoicePath,isAvatarChoice} from "./appearance-choice.ts";

const keyPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const adult="n.birth_date IS NOT NULL AND date(n.birth_date,'+0 days')=n.birth_date AND date(n.birth_date,'+18 years')<=date('now')";
const verified="EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id AND e.verified_at IS NOT NULL WHERE a.person_id=n.id AND a.status='active')";
const ownerVerified="EXISTS(SELECT 1 FROM wpu_auth_emails e WHERE e.account_id=a.id AND e.verified_at IS NOT NULL)";
const ownerScope="FROM wpu_accounts a JOIN wpu_persons n ON n.id=a.person_id JOIN wpu_player_profiles p ON p.person_id=n.id";
const appearance="LEFT JOIN wpu_player_appearance v ON v.person_id=n.id LEFT JOIN wpu_player_appearance_v2 v2 ON v2.person_id=n.id";
const currentPhoto="s.photo_version IS NOT NULL AND s.photo_version=v2.photo_version AND v2.photo_jpeg IS NOT NULL";
export type SportingVisibility={available:boolean;eligible:boolean;public:boolean;photoEligible:boolean;photoPublic:boolean;photoDefault?:true;needsBirthDate?:true;url?:string};
export type SportingProjection={name:string;avatar:string;photo?:string};
export type VisibilityChoice={public:boolean;photoVersion?:string};
const unavailable:SportingVisibility={available:false,eligible:false,public:false,photoEligible:false,photoPublic:false};
async function ready(){
  const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_sporting_visibility','wpu_player_appearance','wpu_player_appearance_v2')");
  return r?.n===3;
}
export async function ownSportingVisibility(account:string):Promise<SportingVisibility>{
  if(!await ready())return unavailable;
  const [r]=await queryD1(`SELECT ${adult} AND ${ownerVerified} AS eligible,
    n.birth_date IS NULL AND ${ownerVerified} AS needs_birth_date,
    s.profile_public,s.public_key,s.source,v2.photo_version IS NOT NULL AND v2.photo_jpeg IS NOT NULL AS has_photo,
    ${currentPhoto} AS photo_public
    ${ownerScope} LEFT JOIN wpu_sporting_visibility s ON s.person_id=n.id
    LEFT JOIN wpu_player_appearance_v2 v2 ON v2.person_id=n.id WHERE a.id=? AND a.status='active'`,[account]);
  if(!r)return unavailable;
  const eligible=r.eligible===1,publicProfile=eligible&&r.profile_public===1&&typeof r.public_key==="string"&&keyPattern.test(r.public_key);
  return {available:true,eligible,public:publicProfile,photoEligible:eligible&&r.has_photo===1,
    photoPublic:publicProfile&&r.photo_public===1,
    ...(publicProfile&&(r.source==="onboarding-default"||r.photo_public===1)?{photoDefault:true as const}:{}),
    ...(r.needs_birth_date===1?{needsBirthDate:true as const}:{}),...(publicProfile?{url:"/players/"+r.public_key}:{})};
}
// Existing independent result-photo consent is not changed. Explicit sharing
// is tied to the current photo version; replacement requires the upload choice.
export async function setSportingVisibility(account:string,choice:VisibilityChoice):Promise<SportingVisibility|undefined>{
  if(!await ready()||typeof choice.public!=="boolean"||choice.photoVersion!==undefined&&
    (!choice.public||!keyPattern.test(choice.photoVersion)))return undefined;
  const version=choice.photoVersion??null;
  const [r]=await queryD1(`INSERT INTO wpu_sporting_visibility(person_id,profile_public,public_key,photo_version,source)
    SELECT n.id,?, ?,?,'explicit' ${ownerScope}
    LEFT JOIN wpu_player_appearance_v2 v2 ON v2.person_id=n.id
    WHERE a.id=? AND a.status='active' AND (?=0 OR (${adult} AND ${ownerVerified}))
      AND (? IS NULL OR (v2.photo_version=? AND v2.photo_jpeg IS NOT NULL))
    ON CONFLICT(person_id) DO UPDATE SET profile_public=excluded.profile_public,
      public_key=CASE WHEN wpu_sporting_visibility.profile_public=1 AND excluded.profile_public=1 THEN wpu_sporting_visibility.public_key ELSE excluded.public_key END,
      photo_version=excluded.photo_version,source='explicit',updated_at=datetime('now') RETURNING person_id`,
    [choice.public?1:0,choice.public?randomUUID():null,version,account,choice.public?1:0,version,version]);
  return r?ownSportingVisibility(account):undefined;
}
// A verified legacy member can deliberately complete a missing birth date and
// publish their profile. Existing dates (including minors) cannot be changed.
export async function completeMissingBirthDate(account:string,birthDate:string):Promise<SportingVisibility|undefined>{
  if(!await ready()||!parseSignupVisibility({notice:SPORTING_NOTICE,birthDate,public:true}))return undefined;
  if(!(await ownSportingVisibility(account)).needsBirthDate)return undefined;
  await batchD1([
    {sql:`UPDATE wpu_persons SET birth_date=? WHERE birth_date IS NULL AND EXISTS(
      SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id AND e.verified_at IS NOT NULL
      JOIN wpu_player_profiles p ON p.person_id=a.person_id WHERE a.id=? AND a.person_id=wpu_persons.id AND a.status='active')`,params:[birthDate,account]},
    {sql:`INSERT INTO wpu_sporting_visibility(person_id,profile_public,public_key,source,notice_version)
      SELECT n.id,1,?,'explicit',? ${ownerScope} WHERE a.id=? AND a.status='active'
      AND n.birth_date=? AND ${adult} AND ${ownerVerified}
      ON CONFLICT(person_id) DO UPDATE SET profile_public=1,public_key=excluded.public_key,photo_version=NULL,
      source='explicit',updated_at=datetime('now'),notice_version=excluded.notice_version`,params:[randomUUID(),SPORTING_NOTICE,account,birthDate]}
  ]);
  const status=await ownSportingVisibility(account);
  return status.public?status:undefined;
}
const projectionScope=`FROM wpu_sporting_visibility s JOIN wpu_persons n ON n.id=s.person_id
  JOIN wpu_player_profiles p ON p.person_id=n.id ${appearance}
  WHERE s.public_key=? AND s.profile_public=1 AND ${adult} AND ${verified}`;
export async function publicSportingProfile(key:string):Promise<SportingProjection|undefined>{
  if(!keyPattern.test(key)||!await ready())return undefined;
  const [r]=await queryD1(`SELECT n.display_name,p.public_player_code,CASE WHEN v2.person_id IS NULL THEN v.avatar_choice ELSE v2.avatar_choice END AS avatar_choice,
    ${currentPhoto} AS photo_public ${projectionScope}`,[key]);
  if(!r)return undefined;
  return {name:String(r.display_name),avatar:avatarChoicePath(isAvatarChoice(r.avatar_choice)?r.avatar_choice:null,String(r.public_player_code)),
    ...(r.photo_public===1?{photo:"/api/public/sporting-profile/"+key+"/photo"}:{})};
}
export async function publicSportingPhoto(key:string):Promise<Uint8Array<ArrayBuffer>|undefined>{
  if(!keyPattern.test(key)||!await ready())return undefined;
  const [r]=await queryD1(`SELECT v2.photo_jpeg ${projectionScope} AND ${currentPhoto}`,[key]);
  return typeof r?.photo_jpeg==="string"?Uint8Array.from(Buffer.from(r.photo_jpeg,"base64")):undefined;
}

