import { acceptanceEventIds,pilotEventSQL,isAcceptanceEvent } from "../events/tournament-test-event.ts";
import { createHash,createHmac,randomBytes,timingSafeEqual } from "node:crypto";
import { normalizeEmail } from "../auth/challenge.ts";
import { authEnvironment } from "../auth/runtime.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import { queryD1 } from "../supporters-db.ts";
import { externalRosterEnabled } from "../tournaments/entrant.ts";
import { verifiedPlacements,type SportingResult } from "../tournaments/sporting-record.ts";
import type { PublicRun } from "../tournaments/round-robin.ts";

const claimKey=/^external:[a-f0-9]{64}$/;
const hex=/^[a-f0-9]{64}$/;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
const emailDigest=(email:string,pepper:string)=>createHmac("sha256",pepper).update("wpu:passport-claim:email:"+email).digest("hex");
const now=()=>Math.floor(Date.now()/1000);
const fail=(status:number,error:string)=>({ok:false as const,status,error});
const unavailable=()=>fail(404,"This claim is unavailable. Ask the organiser for a fresh link.");
const conflict=()=>fail(409,"This claim or result needs organiser review. No Passport record was changed.");
const verified="wpu_external_claim_verified_entries";
const claims="wpu_event_passport_claims";

export async function passportClaimsReady(){
  const [row]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE name IN ('wpu_event_passport_claims','wpu_external_claim_verified_entries','wpu_claim_audit_insert','wpu_claim_audit_update')");
  return row?.n===4;
}

export async function organiserClaims(account:string,event:string){
  const rows=await queryD1(`SELECT v.player_key,min(v.player_name) AS name,count(DISTINCT v.division_id) AS divisions,
    c.action,c.revision,c.expires_at
    FROM ${verified} v LEFT JOIN ${claims} c ON c.event_id=v.event_id AND c.player_key=v.player_key
    WHERE v.event_id=? AND ${organiserPredicate("v.organisation_id")}
    GROUP BY v.player_key ORDER BY name,v.player_key`,[event,account]);
  return rows.map(r=>({key:String(r.player_key),name:String(r.name),divisions:Number(r.divisions),revision:Number(r.revision??0),
    state:r.action==="claim"?"linked":r.action==="issue"&&Number(r.expires_at)>now()?"issued":"unclaimed"}));
}

export async function issuePassportClaim(account:string,event:string,command:Record<string,unknown>){
  if(typeof command.player!=="string"||!claimKey.test(command.player)||!Number.isSafeInteger(command.revision))return fail(400,"Select a player from the verified results.");
  const email=command.email;
  if(email!==undefined&&typeof email!=="string")return fail(400,"Enter a valid email address.");
  let emailHash:string|null=null;
  if(typeof email==="string"&&email.trim()){
    const pepper=authEnvironment().AUTH_CODE_PEPPER;
    if(!pepper||pepper.length<32)return fail(503,"Email-bound claims are temporarily unavailable.");
    try{emailHash=emailDigest(normalizeEmail(email),pepper);}catch{return fail(422,"Enter a valid email address.");}
  }else if(command.checkedInPerson!==true)return fail(422,"Confirm you verified the player in person before issuing an unbound code.");
  const token=randomBytes(32).toString("base64url"),expiresAt=now()+7*86400;
  const rows=await queryD1(`INSERT INTO ${claims}(event_id,player_key,token_hash,email_hash,expires_at,actor_account_id,action)
    SELECT v.event_id,v.player_key,?,?,?,?, 'issue' FROM ${verified} v
    WHERE v.event_id=? AND v.player_key=? AND ${organiserPredicate("v.organisation_id")}
      AND coalesce((SELECT revision FROM ${claims} c WHERE c.event_id=v.event_id AND c.player_key=v.player_key),0)=?
    LIMIT 1
    ON CONFLICT(event_id,player_key) DO UPDATE SET token_hash=excluded.token_hash,email_hash=excluded.email_hash,
      expires_at=excluded.expires_at,actor_account_id=excluded.actor_account_id,action='issue',reason=NULL,revoked_at=NULL,
      person_id=NULL,linked_at=NULL,revision=${claims}.revision+1
    WHERE ${claims}.person_id IS NULL AND ${claims}.revision=?
    RETURNING revision`,[digest(token),emailHash,expiresAt,account,event,command.player,account,command.revision,command.revision]);
  return rows.length?{ok:true as const,token,expiresAt}:conflict();
}

export async function revokePassportClaim(account:string,event:string,command:Record<string,unknown>){
  const reason=typeof command.reason==="string"?command.reason.trim():"";
  if(typeof command.player!=="string"||!claimKey.test(command.player)||!Number.isSafeInteger(command.revision)||!reason||reason.length>300)
    return fail(422,"Choose the claim and enter a reason of up to 300 characters.");
  const result=await queryD1(`UPDATE ${claims} SET action='revoke',actor_account_id=?,reason=?,revision=revision+1,revoked_at=unixepoch(),
    token_hash=NULL,email_hash=NULL,person_id=NULL,linked_at=NULL,expires_at=NULL
    WHERE event_id=? AND player_key=? AND revision=? AND action<>'revoke'
      AND EXISTS(SELECT 1 FROM wpu_studio_events e WHERE e.id=? AND ${organiserPredicate("e.organisation_id")})
    RETURNING revision`,[account,reason,event,command.player,command.revision,event,account]);
  return result.length?{ok:true as const}:conflict();
}

type VerifiedRow=Record<string,unknown>;
function sportingResult(row:VerifiedRow):SportingResult|null {
  const placement=verifiedPlacements(JSON.parse(String(row.public_json)) as PublicRun).get(Number(row.pair_index));
  if(!placement)return null;
  return {eventSlug:String(row.slug),divisionId:String(row.division_id),event:String(row.event_title),
    division:String(row.division_name),date:String(row.event_date),revision:Number(row.public_revision),
    ...(typeof row.partner==="string"?{partner:row.partner}:{}),placement};
}
const withPlacements=(rows:VerifiedRow[])=>rows.flatMap(row=>{const result=sportingResult(row);return result?[result]:[];});

export async function claimedSportingResults(account:string){
  if(!await passportClaimsReady())return [];
  const rows=await queryD1(`SELECT v.* FROM wpu_accounts a JOIN ${claims} c ON c.person_id=a.person_id AND c.action='claim'
    JOIN ${verified} v ON v.event_id=c.event_id AND v.player_key=c.player_key
    WHERE a.id=? AND a.status='active' AND v.event_id NOT IN (SELECT value FROM json_each(?)) AND NOT ${pilotEventSQL("v.event_id")} ORDER BY v.event_date DESC,v.division_id LIMIT 60`,[account,JSON.stringify(acceptanceEventIds())]);
  return withPlacements(rows);
}

export async function passportClaim(account:string,command:Record<string,unknown>){
  if(typeof command.token!=="string"||!tokenPattern.test(command.token)||!await passportClaimsReady())return unavailable();
  const tokenHash=digest(command.token);
  const [claim]=await queryD1(`SELECT event_id,player_key,email_hash,expires_at,person_id,revision FROM ${claims} WHERE token_hash=?`,[tokenHash]);
  if(!claim||isAcceptanceEvent(String(claim.event_id))||!externalRosterEnabled(String(claim.event_id)))return unavailable();
  const user=await queryD1(`SELECT a.person_id,p.display_name,em.email_normalized FROM wpu_accounts a
    JOIN wpu_persons p ON p.id=a.person_id JOIN wpu_auth_emails em ON em.account_id=a.id AND em.verified_at IS NOT NULL
    WHERE a.id=? AND a.status='active' ORDER BY em.created_at,em.email_normalized`,[account]);
  if(!user.length)return fail(403,"Sign in to a verified WPU Passport to continue.");
  const person=String(user[0].person_id);
  if(claim.person_id&&claim.person_id!==person)return unavailable();
  if(!claim.person_id&&Number(claim.expires_at)<=now())return unavailable();
  const pepper=authEnvironment().AUTH_CODE_PEPPER;
  if(typeof claim.email_hash==="string"&&(!pepper||!user.some(u=>emailDigest(String(u.email_normalized),pepper)===claim.email_hash)))
    return fail(403,"Use the verified Passport email this claim was issued to, or ask the organiser for help.");
  const event=String(claim.event_id),key=String(claim.player_key);
  const differentPassport=(event:string,key:string)=>`EXISTS(
    SELECT 1 FROM wpu_event_external_rosters x,json_each(x.entries_json) entry,json_each(entry.value,'$.players') p
    WHERE x.event_id=${event} AND json_extract(p.value,'$.key')=${key}
      AND json_extract(p.value,'$.passport.person')<>?)`;
  const [wrong]=await queryD1(`SELECT ${differentPassport("?","?")} AS wrong`,[event,key,person]);
  if(wrong?.wrong===1)return fail(403,"Use the verified Passport linked to this imported player.");
  const verifiedRows=await queryD1(`SELECT * FROM ${verified} WHERE event_id=? AND player_key=? ORDER BY division_id`,[event,key]);
  const results=withPlacements(verifiedRows);
  if(!results.length)return unavailable();
  const basis=JSON.stringify(results.map(r=>[r.divisionId,r.revision]));
  const review=digest(JSON.stringify([tokenHash,account,claim.revision,basis,command.token]));
  const summary={ok:true as const,player:String(verifiedRows[0].player_name),passport:String(user[0].display_name),passportEmail:String(user[0].email_normalized),
    results,review,linked:claim.person_id===person};
  if(command.action!=="claim"||summary.linked)return summary;
  if(command.confirmed!==true||typeof command.review!=="string"||!hex.test(command.review)||
    !timingSafeEqual(Buffer.from(command.review,"hex"),Buffer.from(review,"hex")))return fail(409,"Review the claim again before confirming.");
  const inserted=await queryD1(`UPDATE ${claims} AS c SET person_id=?,linked_at=unixepoch(),actor_account_id=?,action='claim',revision=revision+1
    WHERE c.event_id=? AND c.player_key=? AND c.token_hash=? AND c.revision=? AND c.person_id IS NULL AND c.expires_at>unixepoch()
      AND EXISTS(SELECT 1 FROM wpu_accounts a JOIN wpu_auth_emails em ON em.account_id=a.id AND em.verified_at IS NOT NULL
        WHERE a.id=? AND a.status='active' AND a.person_id=?)
      AND (SELECT json_group_array(json_array(division_id,public_revision)) FROM
        (SELECT v.division_id,v.public_revision FROM ${verified} v WHERE v.event_id=c.event_id AND v.player_key=c.player_key ORDER BY v.division_id))=?
      AND NOT ${differentPassport("c.event_id","c.player_key")}
      AND NOT EXISTS(SELECT 1 FROM ${claims} other
        JOIN ${verified} old ON old.event_id=other.event_id AND old.player_key=other.player_key
        JOIN ${verified} candidate ON candidate.event_id=old.event_id AND candidate.division_id=old.division_id
        WHERE other.event_id=c.event_id AND other.person_id=? AND other.player_key<>c.player_key AND candidate.player_key=c.player_key)
    RETURNING revision`,[person,account,event,key,tokenHash,claim.revision,account,person,basis,person,person]);
  if(!inserted.length){
    const [retry]=await queryD1(`SELECT person_id FROM ${claims} WHERE token_hash=?`,[tokenHash]);
    if(retry?.person_id!==person)return conflict();
  }
  return {...summary,linked:true};
}
