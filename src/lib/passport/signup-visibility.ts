// Shared, versioned registration disclosure. Only the new signup path sends it.
export const SPORTING_NOTICE="sporting-profile-v1";
export type SignupVisibility={birthDate:string;public:boolean};
export function parseSignupVisibility(value:unknown,now=new Date()):SignupVisibility|undefined{
  if(!value||typeof value!=="object"||!("notice" in value)||value.notice!==SPORTING_NOTICE||
    !("birthDate" in value)||typeof value.birthDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value.birthDate)||
    !("public" in value)||typeof value.public!=="boolean")return;
  const birth=new Date(value.birthDate+"T00:00:00Z");
  if(!Number.isFinite(birth.valueOf())||birth.toISOString().slice(0,10)!==value.birthDate||birth.getUTCFullYear()<1900)return;
  birth.setUTCFullYear(birth.getUTCFullYear()+18);
  if(birth>now)return;
  return {birthDate:value.birthDate,public:value.public};
}
// Appended to the same transaction as the verified signup grant. The IDs
// are generated for this attempt; the returning-member trigger never creates
// them. Even a concurrent signup cannot update an existing identity.
export function signupVisibilityStatements(personId:string,accountId:string,key:string,choice:SignupVisibility){
  const scope="EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id AND e.verified_at IS NOT NULL WHERE a.id=? AND a.person_id=wpu_persons.id AND a.status='active')";
  return [
    {sql:`UPDATE wpu_persons SET birth_date=? WHERE id=? AND ${scope}`,params:[choice.birthDate,personId,accountId]},
    {sql:`INSERT INTO wpu_sporting_visibility(person_id,profile_public,public_key,source,notice_version)
      SELECT n.id,?,?,?,? FROM wpu_persons n JOIN wpu_player_profiles p ON p.person_id=n.id JOIN wpu_accounts a ON a.person_id=n.id
      WHERE n.id=? AND a.id=? AND a.status='active' AND n.birth_date=?
      AND date(n.birth_date,'+0 days')=n.birth_date AND date(n.birth_date,'+18 years')<=date('now')
      AND EXISTS(SELECT 1 FROM wpu_auth_emails e WHERE e.account_id=a.id AND e.verified_at IS NOT NULL)
      ON CONFLICT(person_id) DO NOTHING`,params:[choice.public?1:0,choice.public?key:null,choice.public?"onboarding-default":"explicit",SPORTING_NOTICE,personId,accountId,choice.birthDate]}
  ];
}
