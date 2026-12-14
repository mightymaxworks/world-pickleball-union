import { queryD1 } from "../supporters-db.ts";

export type OrganiserApprovalSources={current:boolean;legacy:boolean};
export async function organiserApprovalSources():Promise<OrganiserApprovalSources>{
  const rows=await queryD1(`SELECT name FROM sqlite_master WHERE type='table' AND name IN
    ('wpu_organiser_applications','wpu_tournament_hosts')`);
  return {current:rows.some(r=>r.name==="wpu_organiser_applications"),legacy:rows.some(r=>r.name==="wpu_tournament_hosts")};
}

// A Passport is tied to person_id. Distinct accounts for that same person do not
// become separate applicants. Never infer a match from name, club or enquiry email.
export function personOrganiserApproval(accountSQL:string,sources:OrganiserApprovalSources){
  const person=`(SELECT owner.person_id FROM wpu_accounts owner WHERE owner.id=${accountSQL})`;
  const recorded=(table:string)=>`EXISTS(SELECT 1 FROM ${table} approval JOIN wpu_accounts holder ON holder.id=approval.account_id
    WHERE holder.person_id=${person} AND approval.state='approved')`;
  const workspace=`EXISTS(SELECT 1 FROM wpu_role_assignments role
    JOIN wpu_accounts holder ON holder.id=role.account_id AND holder.status='active'
    JOIN wpu_organisations org ON org.id=role.scope_id AND org.status='verified'
    WHERE holder.person_id=${person} AND role.role='organiser' AND role.scope_type='organisation' AND role.revoked_at IS NULL
    AND EXISTS(SELECT 1 FROM wpu_auth_emails m WHERE m.account_id=holder.id AND m.verified_at IS NOT NULL))`;
  return [workspace,...(sources.current?[recorded("wpu_organiser_applications")]:[]),
    ...(sources.legacy?[recorded("wpu_tournament_hosts")]:[])].join(" OR ");
}

export async function identityHasOrganiserApproval(account:string){
  const sources=await organiserApprovalSources();
  return (await queryD1(`SELECT 1 FROM wpu_accounts candidate WHERE candidate.id=?
    AND (${personOrganiserApproval("candidate.id",sources)})`,[account])).length>0;
}
