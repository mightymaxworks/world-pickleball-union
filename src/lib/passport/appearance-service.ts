import { queryD1 } from "../supporters-db.ts";
import { isAvatarChoice,type AvatarChoice,type PlayerAppearance } from "./appearance-choice.ts";

// The caller supplies the authenticated account ID from the session, never
// a person ID, roster name or account ID taken from the request body.
export async function readPlayerAppearance(accountId:string):Promise<PlayerAppearance|undefined>{
  const [row]=await queryD1(`SELECT v.avatar_choice FROM wpu_accounts a
    JOIN wpu_player_profiles p ON p.person_id=a.person_id
    LEFT JOIN wpu_player_appearance v ON v.person_id=p.person_id
    WHERE a.id=? AND a.status='active'`,[accountId]);
  if(!row)return undefined;
  return {avatarChoice:isAvatarChoice(row.avatar_choice)?row.avatar_choice:null};
}
export async function savePlayerAppearance(accountId:string,choice:AvatarChoice):Promise<PlayerAppearance|undefined>{
  if(!isAvatarChoice(choice))return undefined;
  const [row]=await queryD1(`INSERT INTO wpu_player_appearance(person_id,avatar_choice)
    SELECT p.person_id,? FROM wpu_accounts a JOIN wpu_player_profiles p ON p.person_id=a.person_id
    WHERE a.id=? AND a.status='active'
      AND EXISTS(SELECT 1 FROM wpu_auth_emails e WHERE e.account_id=a.id AND e.verified_at IS NOT NULL)
    ON CONFLICT(person_id) DO UPDATE SET avatar_choice=excluded.avatar_choice,updated_at=datetime('now')
    RETURNING avatar_choice`,[choice,accountId]);
  if(!row||!isAvatarChoice(row.avatar_choice))return undefined;
  return {avatarChoice:row.avatar_choice};
}
