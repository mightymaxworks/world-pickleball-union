import { randomUUID } from "node:crypto";
import { batchD1, queryD1 } from "../supporters-db.ts";
import { emptyDraft,eventSlug,parseDraft } from "./model.ts";
import { organiserApprovalSources,personOrganiserApproval,identityHasOrganiserApproval } from "./organiser-identity.ts";
import { completePassport } from "../entries/roster-passports.ts";
import { isManagedPilotEvent,pilotEventSQL } from "./tournament-test-event.ts";
import { isCalendarDate } from "./competition.ts";

export function hostOnboardingEnabled(){
  const context=(globalThis as unknown as Record<symbol,{env?:Record<string,string>}|undefined>)[Symbol.for("__cloudflare-context__")];
  return (context?.env?.WPU_SELF_SERVE_HOSTING_ENABLED??process.env.WPU_SELF_SERVE_HOSTING_ENABLED)==="true";
}
export async function hostStartAllowed(account:string){
  if(!hostOnboardingEnabled()||await identityHasOrganiserApproval(account))return false;
  const context=(globalThis as unknown as Record<symbol,{env?:Record<string,string>}|undefined>)[Symbol.for("__cloudflare-context__")];
  const invited=context?.env?.WPU_SELF_SERVE_HOSTING_ACCOUNTS??process.env.WPU_SELF_SERVE_HOSTING_ACCOUNTS;
  if(invited?.split(",").some(id=>id.trim()===account))return true;
  const configured=context?.env?.WPU_SELF_SERVE_HOSTING_PASSPORTS??process.env.WPU_SELF_SERVE_HOSTING_PASSPORTS;
  const passports=new Set(configured?.split(",").map(code=>code.trim().toUpperCase()).filter(code=>completePassport.test(code)));
  if(!passports.size)return false;
  const [profile]=await queryD1(`SELECT p.public_player_code FROM wpu_accounts a
    JOIN wpu_player_profiles p ON p.person_id=a.person_id
    WHERE a.id=? AND a.status='active' AND EXISTS(
      SELECT 1 FROM wpu_auth_emails h WHERE h.account_id=a.id AND h.verified_at IS NOT NULL
    )`,[account]);
  return typeof profile?.public_player_code==="string"&&passports.has(profile.public_player_code.toUpperCase());
}
export async function hostOnboardingReady(){
  return hostOnboardingEnabled()&&(await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_tournament_hosts','wpu_tournament_host_audit')"))[0]?.n===2;
}
const active=(id:string)=>`EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails h ON h.account_id=a.id AND h.verified_at IS NOT NULL WHERE a.id=${id} AND a.status='active')`;
// The controlled WPU Event Studio release identifies its nominated operations
// account by these active appointments. This is host-review access only.
const tournamentReviewGrant=`(
  EXISTS(SELECT 1 FROM wpu_role_assignments r WHERE r.account_id=a.id AND r.role='wpu_admin'
    AND r.scope_type='global' AND r.revoked_at IS NULL)
  OR (
    EXISTS(SELECT 1 FROM wpu_organisation_intake_reviewers i WHERE i.account_id=a.id AND i.revoked_at IS NULL)
    AND EXISTS(SELECT 1 FROM wpu_federation_publishers p WHERE p.account_id=a.id AND p.revoked_at IS NULL)
    AND EXISTS(SELECT 1 FROM wpu_role_assignments r JOIN wpu_organisations o ON o.id=r.scope_id
      WHERE r.account_id=a.id AND r.role='organiser' AND r.scope_type='organisation' AND r.revoked_at IS NULL
      AND o.status='verified' AND lower(trim(o.name)) IN ('world pickleball union','world pickleball union (wpu)'))
  )
)`;
export const tournamentReviewAuthority=`EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails h ON h.account_id=a.id AND h.verified_at IS NOT NULL
  WHERE a.id=? AND a.status='active' AND h.email_normalized=? AND ${tournamentReviewGrant})`;
type Reviewer={account:string;email:string};
/** Application dashboard identity for tournament approvals only.
 * The email is taken from the signed-in account, never from a request parameter.
 * Other WPU Control tools continue to require the staff access gate. */
export async function tournamentDashboardReviewer(account:string):Promise<Reviewer|null>{
  const [row]=await queryD1(`SELECT h.email_normalized FROM wpu_accounts a
    JOIN wpu_auth_emails h ON h.account_id=a.id AND h.verified_at IS NOT NULL
    WHERE a.id=? AND a.status='active' AND ${tournamentReviewGrant}
    ORDER BY h.email_normalized LIMIT 1`,[account]);
  return typeof row?.email_normalized==="string"?{account,email:row.email_normalized}:null;
}
export async function canReviewHosts(reviewer:Reviewer){
  return await hostOnboardingReady()&&(await queryD1("SELECT 1 WHERE "+tournamentReviewAuthority,[reviewer.account,reviewer.email])).length>0;
}
const view=(r:Record<string,unknown>)=>({name:String(r.organiser_name),revision:Number(r.revision),state:String(r.state),
  note:r.decision_note?String(r.decision_note):null,event:r.event_id?String(r.event_id):null,draft:parseDraft(JSON.parse(String(r.draft_json)))!});
export type HostDraft=ReturnType<typeof view>;
export async function hostDraft(account:string){
  const [r]=await queryD1(`SELECT * FROM wpu_tournament_hosts WHERE account_id=? AND ${active("account_id")}`,[account]);
  return r?view(r):null;
}
const clean=(v:unknown,max:number)=>typeof v==="string"&&v.trim().length>0&&v.trim().length<=max&&!/\p{Cc}/u.test(v)?v.trim():undefined;
export async function editHostDraft(account:string,command:Record<string,unknown>){
  const action=command.action,revision=command.revision;
  if(!Number.isSafeInteger(revision)||Number(revision)<0||(action!=="save"&&action!=="request"))
    return {status:422,error:"Check the draft and try again."} as const;
  const current=await hostDraft(account);
  if(await identityHasOrganiserApproval(account))
    return {status:409,error:"You already have an organiser workspace."} as const;
  if(current?.state==="approved"||current?.state==="requested"||Number(revision)!==(current?.revision??0))
    return {status:409,error:"This workspace has changed. Reload to see its status."} as const;
  const name=clean(command.name,100),title=clean(command.title,100),venue=clean(command.venue,100);
  const date=clean(command.date,10),timezone=clean(command.timezone,60);
  const draft=parseDraft({...emptyDraft(),title,venue,date,timezone});
  if(!name||!title||!venue||!date||!isCalendarDate(date)||!timezone||!draft||draft.timezone!==timezone)
    return {status:422,error:"Enter a host name, tournament name, venue, date and venue time zone."} as const;
  const sources=await organiserApprovalSources();
  const next=Number(revision)+1,state=action==="request"?"requested":"draft";
  const rows=await queryD1(`INSERT INTO wpu_tournament_hosts(account_id,revision,organiser_name,draft_json,state,requested_at)
    SELECT ?,?,?,?,?,CASE WHEN ?='requested' THEN datetime('now') END WHERE EXISTS(SELECT 1 FROM wpu_accounts candidate
     WHERE candidate.id=? AND ${active("candidate.id")} AND NOT (${personOrganiserApproval("candidate.id",sources)}))
    ON CONFLICT(account_id) DO UPDATE SET revision=excluded.revision,organiser_name=excluded.organiser_name,draft_json=excluded.draft_json,
      state=excluded.state,requested_at=excluded.requested_at,decision_note=NULL,reviewer_id=NULL,updated_at=datetime('now')
    WHERE wpu_tournament_hosts.revision=? AND wpu_tournament_hosts.state IN ('draft','changes') RETURNING *`,
  [account,next,name,JSON.stringify(draft),state,state,account,revision]);
  return rows.length?{draft:view(rows[0])}:{status:409,error:"The draft changed. Reload and try again."};
}
/** Competition Interest submissions are correspondence, never applications or role grants. */
export async function competitionEnquiries(reviewer:Reviewer,page:number){
  const offset=(page-1)*20;
  const sources=await organiserApprovalSources();
  const cleared=sources.current?`AND NOT EXISTS(SELECT 1 FROM wpu_organiser_applications app
    WHERE app.enquiry_id=i.id AND (${personOrganiserApproval("app.account_id",sources)}))`:"";
  const filter=`i.form_type='competition' AND i.status='pending' AND i.consent=1 AND ${tournamentReviewAuthority} ${cleared}`;
  const params=[reviewer.account,reviewer.email];
  const [[count],rows]=await Promise.all([
    queryD1(`SELECT count(*) AS total FROM wpu_inquiries i WHERE ${filter}`,params),
    queryD1(`SELECT i.id,i.organisation,i.country,i.contact_name,i.email,i.details_json,i.created_at
      FROM wpu_inquiries i WHERE ${filter} ORDER BY i.created_at DESC,i.id LIMIT 20 OFFSET ?`,[...params,offset]),
  ]);
  return {total:Number(count?.total??0),rows:rows.map(i=>{
    let details:Record<string,unknown>={};
    try{
      const raw=JSON.parse(String(i.details_json));
      if(raw&&typeof raw==="object"&&!Array.isArray(raw))details=raw;
    }catch{/* Invalid older details leave the rest of the enquiry readable. */}
    const field=(key:string)=>typeof details[key]==="string"?details[key]:"";
    return {id:String(i.id),organisation:String(i.organisation),country:String(i.country),contact:String(i.contact_name),
      email:String(i.email),received:String(i.created_at).slice(0,10),interest:field("interest"),date:field("date"),message:field("message")};
  })};
}
export async function pendingHosts(reviewer:Reviewer){
  const sources=await organiserApprovalSources();
  const rows=await queryD1(`SELECT h.* FROM wpu_tournament_hosts h WHERE h.state='requested' AND ${active("h.account_id")} AND NOT (${personOrganiserApproval("h.account_id",sources)}) AND ${tournamentReviewAuthority}
    ORDER BY h.requested_at,h.account_id LIMIT 50`,[reviewer.account,reviewer.email]);
  return rows.map(r=>({...view(r),id:String(r.account_id)}));
}
export async function reviewHost(reviewer:Reviewer,command:Record<string,unknown>){
  const {id,revision,decision}=command,note=clean(command.note,500);
  if(typeof id!=="string"||!id||id.length>128||!Number.isSafeInteger(revision)||Number(revision)<1||!note||
    (decision!=="approve"&&decision!=="changes")||id===reviewer.account) return false;
  const sources=await organiserApprovalSources();
  const pending=`account_id=? AND revision=? AND state='requested' AND ${active("wpu_tournament_hosts.account_id")}
    AND NOT (${personOrganiserApproval("wpu_tournament_hosts.account_id",sources)})
    AND NOT EXISTS(SELECT 1 FROM wpu_accounts approver JOIN wpu_accounts applicant ON applicant.person_id=approver.person_id
      WHERE approver.id=? AND applicant.id=wpu_tournament_hosts.account_id) AND ${tournamentReviewAuthority}`;
  const [r]=await queryD1(`SELECT draft_json FROM wpu_tournament_hosts WHERE ${pending}`,[id,revision,reviewer.account,reviewer.account,reviewer.email]);
  if(!r)return false;
  const approved=decision==="approve",host="host:"+randomUUID(),event=randomUUID(),leaseRevision=Number(revision)+1;
  const guard=[id,revision,reviewer.account,reviewer.account,reviewer.email];
  const lease="SELECT * FROM wpu_tournament_hosts WHERE account_id=? AND revision=? AND organisation_id=? AND event_id=?";
  if(!approved){
    // A single update wins, and its database trigger records the reviewer in the same write.
    return (await queryD1(`UPDATE wpu_tournament_hosts SET state='changes',revision=revision+1,reviewer_id=?,decision_note=?,updated_at=datetime('now')
      WHERE ${pending} RETURNING revision`,
    [reviewer.account,note,...guard])).length===1;
  }
  const draft=parseDraft(JSON.parse(String(r.draft_json)));
  if(!draft)return false;
  const bind=[id,leaseRevision,host,event];
  await batchD1([
    {sql:`UPDATE wpu_tournament_hosts SET state='approved',revision=revision+1,reviewer_id=?,decision_note=?,organisation_id=?,event_id=?,updated_at=datetime('now')
      WHERE ${pending}`,params:[reviewer.account,note,host,event,...guard]},
    {sql:`INSERT INTO wpu_organisations(id,name,status,organisation_type)
      SELECT organisation_id,organiser_name,'verified','tournament_organiser' FROM (${lease})`,params:bind},
    {sql:`INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id,granted_by_account_id)
      SELECT ?,account_id,'organiser','organisation',organisation_id,reviewer_id FROM (${lease})`,params:[randomUUID(),...bind]},
    {sql:`INSERT INTO wpu_studio_events(id,organisation_id,slug,draft_json,actor_account_id)
      SELECT event_id,organisation_id,?,json_set(draft_json,'$._scheduleVisibility','staged-v1'),account_id FROM (${lease})`,params:[eventSlug(draft.title,event),...bind]},
  ]);
  return (await queryD1("SELECT 1 FROM ("+lease+")",bind)).length===1;
}


export async function publicHostSchedule(slug:string){
  if((await queryD1(`SELECT 1 FROM wpu_studio_events e WHERE e.slug=? AND e.published_json IS NOT NULL AND ${pilotEventSQL("e.id")}`,[slug])).length)return true;
  if(!await hostOnboardingReady())return false;
  return (await queryD1(`SELECT 1 FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
    JOIN wpu_tournament_hosts h ON h.organisation_id=o.id AND h.state='approved'
    WHERE e.slug=? AND e.published_json IS NOT NULL`,[slug])).length>0;
}


export async function approvedHostEvent(event:string){
  if(isManagedPilotEvent(event))return true;
  if(!await hostOnboardingReady())return false;
  return (await queryD1(`SELECT 1 FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
    JOIN wpu_tournament_hosts h ON h.organisation_id=o.id AND h.state='approved' WHERE e.id=?`,[event])).length>0;
}
