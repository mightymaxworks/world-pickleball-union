import { randomUUID } from "node:crypto";
import { batchD1,queryD1 } from "../supporters-db.ts";
import { isAvatarChoice,type AvatarChoice,type PlayerAppearance } from "./appearance-choice.ts";
import { cleanPlayerJpeg } from "./photo-format.ts";

const schema=async()=>Number((await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='wpu_player_appearance_v2'"))[0]?.n)===1;
const verified="AND EXISTS(SELECT 1 FROM wpu_auth_emails e WHERE e.account_id=a.id AND e.verified_at IS NOT NULL)";
const accountScope="FROM wpu_accounts a JOIN wpu_player_profiles p ON p.person_id=a.person_id";
function appearance(row:Record<string,unknown>,custom=false):PlayerAppearance {
  return {avatarChoice:isAvatarChoice(row.avatar_choice)?row.avatar_choice:null,
    ...(custom?{customImages:true as const}:{}),
    ...(custom&&typeof row.photo_version==="string"?{photoVersion:row.photo_version}:{})};
}
// Caller supplies the authenticated account ID from the session, never a
// person ID, roster name or account ID from the request body.
export async function readPlayerAppearance(accountId:string):Promise<PlayerAppearance|undefined>{
  const custom=await schema();
  const [row]=await queryD1(custom? `SELECT CASE WHEN v2.person_id IS NULL THEN v.avatar_choice ELSE v2.avatar_choice END AS avatar_choice,
    v2.photo_version ${accountScope} LEFT JOIN wpu_player_appearance v ON v.person_id=p.person_id
    LEFT JOIN wpu_player_appearance_v2 v2 ON v2.person_id=p.person_id
    WHERE a.id=? AND a.status='active'`:`SELECT v.avatar_choice ${accountScope}
    LEFT JOIN wpu_player_appearance v ON v.person_id=p.person_id
    WHERE a.id=? AND a.status='active'`,[accountId]);
  return row?appearance(row,custom):undefined;
}
export async function savePlayerAppearance(accountId:string,choice:AvatarChoice):Promise<PlayerAppearance|undefined>{
  if(!isAvatarChoice(choice))return undefined;
  const custom=await schema();
  if(!custom&&choice!==null&&choice>4)return undefined;
  const [row]=await queryD1(custom?`INSERT INTO wpu_player_appearance_v2(person_id,avatar_choice)
    SELECT p.person_id,? ${accountScope} WHERE a.id=? AND a.status='active' ${verified}
    ON CONFLICT(person_id) DO UPDATE SET avatar_choice=excluded.avatar_choice,photo_jpeg=NULL,photo_version=NULL,updated_at=datetime('now')
    RETURNING avatar_choice,photo_version`:`INSERT INTO wpu_player_appearance(person_id,avatar_choice)
    SELECT p.person_id,? ${accountScope} WHERE a.id=? AND a.status='active' ${verified}
    ON CONFLICT(person_id) DO UPDATE SET avatar_choice=excluded.avatar_choice,updated_at=datetime('now')
    RETURNING avatar_choice`,[choice,accountId]);
  return row?appearance(row,custom):undefined;
}
export type PhotoSharingChoice={public:boolean;key:string};
export async function savePlayerPhoto(accountId:string,bytes:Uint8Array,sharing?:PhotoSharingChoice):Promise<PlayerAppearance|undefined>{
  const clean=cleanPlayerJpeg(bytes);
  if(!clean||!await schema())return undefined;
  const version=randomUUID();
  const upload={sql:`INSERT INTO wpu_player_appearance_v2(person_id,avatar_choice,photo_jpeg,photo_version)
    SELECT p.person_id,NULL,?,? ${accountScope} WHERE a.id=? AND a.status='active' ${verified}
    ON CONFLICT(person_id) DO UPDATE SET avatar_choice=NULL,photo_jpeg=excluded.photo_jpeg,photo_version=excluded.photo_version,updated_at=datetime('now')
    RETURNING avatar_choice,photo_version`,params:[Buffer.from(clean).toString("base64"),version,accountId]};
  if(!sharing){const [row]=await queryD1(upload.sql,upload.params);return row?appearance(row,true):undefined;}
  if(typeof sharing.public!=="boolean"||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/).test(sharing.key))return undefined;
  const [schemaRow]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='wpu_sporting_visibility'");
  if(schemaRow?.n!==1)return undefined;
  // Bind the disclosed choice to this exact upload and current public key.
  // Concurrent profile revocation or replacement cannot publish stale bytes.
  await batchD1([upload,{sql:`UPDATE wpu_sporting_visibility SET photo_version=?,source='explicit',updated_at=datetime('now')
    WHERE profile_public=1 AND public_key=? AND person_id IN (
      SELECT n.id FROM wpu_accounts a JOIN wpu_persons n ON n.id=a.person_id
      JOIN wpu_player_appearance_v2 v ON v.person_id=n.id AND v.photo_version=?
      WHERE a.id=? AND a.status='active' ${verified} AND date(n.birth_date,'+0 days')=n.birth_date
      AND date(n.birth_date,'+18 years')<=date('now'))`,params:[sharing.public?version:null,sharing.key,version,accountId]}]);
  const saved=await readPlayerAppearance(accountId);
  return saved?.photoVersion===version?saved:undefined;
}
export async function readPlayerPhoto(accountId:string,version:string):Promise<Uint8Array<ArrayBuffer>|undefined>{
  if(!/^[a-f0-9-]{36}$/.test(version)||!await schema())return undefined;
  const [row]=await queryD1(`SELECT v.photo_jpeg ${accountScope}
    JOIN wpu_player_appearance_v2 v ON v.person_id=p.person_id
    WHERE a.id=? AND a.status='active' AND v.photo_version=? ${verified}`,[accountId,version]);
  if(typeof row?.photo_jpeg!=="string")return undefined;
  return Uint8Array.from(Buffer.from(row.photo_jpeg,"base64"));
}

