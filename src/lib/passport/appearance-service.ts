import { randomUUID } from "node:crypto";
import { queryD1 } from "../supporters-db.ts";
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
export async function savePlayerPhoto(accountId:string,bytes:Uint8Array):Promise<PlayerAppearance|undefined>{
  const clean=cleanPlayerJpeg(bytes);
  if(!clean||!await schema())return undefined;
  const [row]=await queryD1(`INSERT INTO wpu_player_appearance_v2(person_id,avatar_choice,photo_jpeg,photo_version)
    SELECT p.person_id,NULL,?,? ${accountScope} WHERE a.id=? AND a.status='active' ${verified}
    ON CONFLICT(person_id) DO UPDATE SET avatar_choice=NULL,photo_jpeg=excluded.photo_jpeg,photo_version=excluded.photo_version,updated_at=datetime('now')
    RETURNING avatar_choice,photo_version`,[Buffer.from(clean).toString("base64"),randomUUID(),accountId]);
  return row?appearance(row,true):undefined;
}
export async function readPlayerPhoto(accountId:string,version:string):Promise<Uint8Array<ArrayBuffer>|undefined>{
  if(!/^[a-f0-9-]{36}$/.test(version)||!await schema())return undefined;
  const [row]=await queryD1(`SELECT v.photo_jpeg ${accountScope}
    JOIN wpu_player_appearance_v2 v ON v.person_id=p.person_id
    WHERE a.id=? AND a.status='active' AND v.photo_version=? ${verified}`,[accountId,version]);
  if(typeof row?.photo_jpeg!=="string")return undefined;
  return Uint8Array.from(Buffer.from(row.photo_jpeg,"base64"));
}
