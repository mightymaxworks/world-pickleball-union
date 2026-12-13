import { queryD1 } from "../supporters-db.ts";

export const completePassport=/^WPU-[A-F0-9]{32}$/;
const verifiedPassport=`EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails m
  ON m.account_id=a.id AND m.verified_at IS NOT NULL WHERE a.person_id=p.person_id AND a.status='active')`;
export async function searchRosterPassports(input:string){
  const term=input.normalize("NFKC").trim().replace(/\s+/g," ");
  const code=term.toUpperCase();
  if(term.length>100||!/^[\p{L}\p{M}\p{N} .’'-]{2,100}$/u.test(term))
    return {ok:false as const,status:422,error:"Enter a name or a complete WPU Passport ID."};
  // The event roster context verifies the organiser's active role. Public profile
  // visibility does not apply to this restricted registration workflow.
  const byCode=completePassport.test(code);
  const rows=await queryD1(`SELECT p.public_player_code AS code,n.display_name AS name
    FROM wpu_player_profiles p JOIN wpu_persons n ON n.id=p.person_id WHERE ${verifiedPassport}
    AND ${byCode?"p.public_player_code=?":`(n.display_name LIKE ? OR n.given_name||' '||n.family_name LIKE ? OR n.family_name||' '||n.given_name LIKE ?)`}
    ORDER BY n.display_name,p.public_player_code LIMIT 12`,byCode?[code]:Array(3).fill("%"+term+"%"));
  return {ok:true as const,players:rows.map(r=>({name:String(r.name),code:String(r.code)}))};
}

export async function verifiedRosterPassport(input:unknown){
  const code=typeof input==="string"?input.trim().toUpperCase():"";
  if(!completePassport.test(code))return undefined;
  const [profile]=await queryD1(`SELECT p.person_id,n.display_name,n.given_name,n.family_name,n.gender,n.birth_date
    FROM wpu_player_profiles p JOIN wpu_persons n ON n.id=p.person_id
    WHERE p.public_player_code=? AND ${verifiedPassport}`,[code]);
  return profile?{code,profile}:undefined;
}
