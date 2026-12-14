import { randomUUID } from "node:crypto";
import { batchD1,queryD1 } from "../supporters-db.ts";
import { tournamentReviewAuthority } from "./host-onboarding.ts";
import { organiserPredicate } from "./organiser-scope.ts";
import { completePassport } from "../entries/roster-passports.ts";
import { pilotOrganiserPrefix } from "./tournament-test-event.ts";

type Reviewer={account:string;email:string};
const verified=(id:string)=>`EXISTS(SELECT 1 FROM wpu_accounts verified_account JOIN wpu_auth_emails m ON m.account_id=verified_account.id AND m.verified_at IS NOT NULL
 WHERE verified_account.id=${id} AND verified_account.status='active')`;
const invited=(id:string)=>`EXISTS(SELECT 1 FROM wpu_organiser_pilot_invites i WHERE i.account_id=${id} AND i.revoked_at IS NULL)`;
const matchesEnquiry=(id:string)=>`EXISTS(SELECT 1 FROM wpu_auth_emails m WHERE m.account_id=${id}
 AND m.verified_at IS NOT NULL AND m.email_normalized=lower(trim(q.email)))`;
const clean=(x:unknown,max:number)=>typeof x==="string"&&x.trim().length<=max&&!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(x)?x.trim():"";
const note=(x:unknown)=>clean(x,500);
const compact=(r:Record<string,unknown>)=>({id:String(r.account_id),revision:Number(r.revision),state:String(r.state),
  kind:String(r.organiser_kind),name:String(r.organiser_name),proposal:String(r.proposal),note:String(r.decision_note??""),
  enquiry:typeof r.enquiry_id==="string"?r.enquiry_id:null});
export type OrganiserApplication=ReturnType<typeof compact>;

export async function organiserApplicationsReady(){
  const [r]=await queryD1(`SELECT count(*) n FROM sqlite_master WHERE type='table' AND name IN
   ('wpu_organiser_pilot_invites','wpu_organiser_applications','wpu_organiser_application_audit')`);
  return r?.n===3;
}
export async function organiserApplication(account:string){
  const [row]=await queryD1("SELECT * FROM wpu_organiser_applications WHERE account_id=? AND "+verified("wpu_organiser_applications.account_id"),[account]);
  return row?compact(row):null;
}
export async function canApplyForOrganiser(account:string){
  return (await queryD1(`SELECT 1 WHERE ${verified("?")} AND ${invited("?")}`,[account,account])).length>0;
}
export async function linkableCompetitionEnquiries(account:string){
  const rows=await queryD1(`SELECT q.id,q.organisation,q.details_json FROM wpu_inquiries q
   WHERE q.form_type='competition' AND q.consent=1 AND q.status='pending' AND ${matchesEnquiry("?")}
   AND NOT EXISTS(SELECT 1 FROM wpu_organiser_applications x WHERE x.enquiry_id=q.id AND x.account_id<>?)
   ORDER BY q.created_at DESC,q.id LIMIT 20`,[account,account]);
  return rows.map(r=>{
    let proposal="";
    try{proposal=clean(JSON.parse(String(r.details_json))?.message,2000);}catch{/* Legacy enquiry without a message. */}
    return {id:String(r.id),name:String(r.organisation),proposal};
  });
}

export async function submitOrganiserApplication(account:string,body:Record<string,unknown>){
  const revision=body.revision,kind=body.kind,name=clean(body.name,120),proposal=clean(body.proposal,2000);
  const enquiry=body.enquiry??null;
  if(!Number.isSafeInteger(revision)||Number(revision)<0||!(kind==="individual"||kind==="organisation")||
    !name||!proposal||!(enquiry===null||typeof enquiry==="string"&&/^[0-9a-f-]{36}$/.test(enquiry)))return 422;
  const rows=await queryD1(`INSERT INTO wpu_organiser_applications(account_id,revision,state,organiser_kind,organiser_name,proposal,enquiry_id)
   SELECT ?,?,'requested',?,?,?,? WHERE ${verified("?")} AND ${invited("?")}
   AND NOT EXISTS(SELECT 1 FROM wpu_organisations o WHERE ${organiserPredicate("o.id")})
   AND (EXISTS(SELECT 1 FROM wpu_organiser_applications WHERE account_id=? AND revision=? AND state='changes') OR
      (?=0 AND NOT EXISTS(SELECT 1 FROM wpu_organiser_applications WHERE account_id=?)))
   AND (? IS NULL OR EXISTS(SELECT 1 FROM wpu_inquiries q WHERE q.id=? AND q.form_type='competition'
     AND q.status='pending' AND q.consent=1 AND ${matchesEnquiry("?")}
     AND NOT EXISTS(SELECT 1 FROM wpu_organiser_applications x WHERE x.enquiry_id=q.id AND x.account_id<>?)))
   ON CONFLICT(account_id) DO UPDATE SET revision=excluded.revision,state='requested',organiser_kind=excluded.organiser_kind,
    organiser_name=excluded.organiser_name,proposal=excluded.proposal,enquiry_id=excluded.enquiry_id,
    reviewer_id=NULL,decision_note=NULL,updated_at=datetime('now')
   WHERE wpu_organiser_applications.revision=? AND wpu_organiser_applications.state='changes' RETURNING revision`,
  [account,Number(revision)+1,kind,name,proposal,enquiry,account,account,account,account,revision,revision,account,
    enquiry,enquiry,account,account,revision]);
  return rows.length?200:409;
}

export async function inviteOrganiser(reviewer:Reviewer,passport:unknown){
  if(typeof passport!=="string")return false;
  const code=passport.trim().toUpperCase();
  if(!completePassport.test(code))return false;
  const [row]=await queryD1(`INSERT INTO wpu_organiser_pilot_invites(account_id,invited_by)
   SELECT applicant.id,? FROM wpu_accounts applicant JOIN wpu_player_profiles p ON p.person_id=applicant.person_id
   WHERE p.public_player_code=? AND applicant.id<>? AND ${verified("applicant.id")} AND ${tournamentReviewAuthority}
   AND NOT EXISTS(SELECT 1 FROM wpu_organisations o WHERE ${organiserPredicate("o.id","applicant.id")})
   AND (SELECT count(*) FROM wpu_accounts candidate JOIN wpu_player_profiles pp ON pp.person_id=candidate.person_id
     WHERE pp.public_player_code=? AND ${verified("candidate.id")})=1
   ON CONFLICT(account_id) DO NOTHING RETURNING account_id`,
  [reviewer.account,code,reviewer.account,reviewer.account,reviewer.email,code]);
  return Boolean(row);
}

export async function pendingOrganiserApplications(reviewer:Reviewer){
  return (await queryD1(`SELECT x.* FROM wpu_organiser_applications x WHERE x.state='requested'
    AND ${verified("x.account_id")} AND ${invited("x.account_id")} AND ${tournamentReviewAuthority}
    ORDER BY x.updated_at,x.account_id LIMIT 50`,[reviewer.account,reviewer.email])).map(compact);
}

export async function decideOrganiserApplication(reviewer:Reviewer,body:Record<string,unknown>){
  const {id,revision,decision}=body,reason=note(body.note);
  if(typeof id!=="string"||!id||id.length>128||id===reviewer.account||!Number.isSafeInteger(revision)||!reason||
    !(decision==="approve"||decision==="changes"||decision==="decline"))return false;
  const match=`account_id=? AND revision=? AND state='requested' AND ${verified("wpu_organiser_applications.account_id")} AND ${invited("wpu_organiser_applications.account_id")}
   AND NOT EXISTS(SELECT 1 FROM wpu_organisations o WHERE ${organiserPredicate("o.id","wpu_organiser_applications.account_id")})
   AND ${tournamentReviewAuthority}`;
  const guard=[id,revision,reviewer.account,reviewer.email];
  if(decision!=="approve"){
    return (await queryD1(`UPDATE wpu_organiser_applications SET state=?,revision=revision+1,reviewer_id=?,decision_note=?,updated_at=datetime('now')
     WHERE ${match} RETURNING revision`,[decision==="decline"?"declined":"changes",reviewer.account,reason,...guard])).length===1;
  }
  const org=pilotOrganiserPrefix+randomUUID(), rev=Number(revision)+1;
  const lease="SELECT * FROM wpu_organiser_applications WHERE account_id=? AND revision=? AND organisation_id=? AND state='approved'";
  const args=[id,rev,org];
  await batchD1([
    {sql:`UPDATE wpu_organiser_applications SET state='approved',revision=revision+1,organisation_id=?,reviewer_id=?,decision_note=?,updated_at=datetime('now')
      WHERE ${match}`,params:[org,reviewer.account,reason,...guard]},
    {sql:`INSERT INTO wpu_organisations(id,name,status,organisation_type)
      SELECT organisation_id,organiser_name,'verified','tournament_organiser' FROM (${lease})`,params:args},
    {sql:`INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id,granted_by_account_id)
      SELECT ?,account_id,'organiser','organisation',organisation_id,reviewer_id FROM (${lease})`,params:[randomUUID(),...args]},
  ]);
  return (await queryD1("SELECT 1 FROM ("+lease+")",args)).length===1;
}
