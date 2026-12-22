import {acceptanceEventIds,pilotEventSQL} from "../events/tournament-test-event.ts";
import { queryD1 } from "../supporters-db.ts";
import { organiserPredicate } from "../events/organiser-scope.ts";
import {parseDisplayCopy} from "../events/display-copy.ts";
import { dateKey, externalLink, type Listing } from "./model.ts";

export const publicScope = `e.published_json IS NOT NULL AND o.status='verified'
 AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)`;
export const staffScope = `EXISTS (SELECT 1 FROM wpu_role_assignments r
 JOIN wpu_accounts x ON x.id=r.account_id AND x.status='active'
 JOIN wpu_auth_emails m ON m.account_id=x.id AND m.verified_at IS NOT NULL
 WHERE r.account_id=? AND m.email_normalized=? AND r.role='wpu_admin'
 AND r.scope_type='global' AND r.revoked_at IS NULL)`;
export const organiserScope = `${organiserPredicate("e.organisation_id")}
 AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)`;
export async function rolloutReady() {
  const [row]=await queryD1(`SELECT count(*) n FROM sqlite_master WHERE type='table' AND name IN
    ('wpu_community_listings','wpu_public_event_presentation','wpu_official_applications','wpu_official_event_interest')`);
  return row?.n===4;
}
export async function calendar(from:string,to:string):Promise<Listing[]> {
  const wpu=queryD1(`SELECT e.slug, EXISTS(SELECT 1 FROM wpu_public_event_presentation p WHERE p.event_id=e.id AND p.public_cover IS NOT NULL) has_cover, json_extract(e.published_json,'$.programme.title') title,
 json_extract(e.published_json,'$.programme.date') date, json_extract(e.published_json,'$.programme.venue') venue,
 json_extract(e.published_json,'$.programme.displayCopy') display_copy,
 COALESCE(json_array_length(e.published_json,'$.programme.divisions'),0) compete,
 EXISTS(SELECT 1 FROM wpu_event_registration r WHERE r.event_id=e.id AND r.paused=0 AND r.closes_at>?) open
 FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id
 WHERE ${publicScope} AND json_extract(e.published_json,'$.programme.community.kind') IS NULL
 AND e.id NOT IN (SELECT value FROM json_each(?)) AND NOT ${pilotEventSQL("e.id")} AND date BETWEEN ? AND ? ORDER BY date,e.slug`,[Math.floor(Date.now()/1000),JSON.stringify(acceptanceEventIds()),from,to]);
  const external=queryD1(`SELECT id,title,event_date,venue,event_type,website,registration_open,cover IS NOT NULL has_cover FROM wpu_community_listings WHERE state='approved'
    AND event_date BETWEEN ? AND ? ORDER BY event_date,id`,[from,to]).catch(async error=>{
    if(!(error instanceof Error)||!error.message.includes("no such column: cover"))throw error;
    return queryD1(`SELECT id,title,event_date,venue,event_type,website,registration_open FROM wpu_community_listings
      WHERE state='approved' AND event_date BETWEEN ? AND ? ORDER BY event_date,id`,[from,to]);
  });
  const results=await Promise.allSettled([wpu,external]);
  if(results[0].status!=="fulfilled") throw results[0].reason;
  const events:Listing[]=results[0].value.filter(x=>dateKey(String(x.date))).map(x=>({
    ...(typeof x.display_copy==="string"?{displayCopy:parseDisplayCopy(JSON.parse(x.display_copy),[])??undefined}:{}),id:String(x.slug),title:String(x.title),date:String(x.date),venue:String(x.venue),kind:x.compete?"tournament":"other",
    link:"/events/"+x.slug,source:"wpu",open:!!x.open,compete:!!x.compete,...(x.has_cover?{image:"/events/"+x.slug+"/cover"}:{})}));
  if(results[1].status==="fulfilled") for(const x of results[1].value) {
    const link=externalLink(String(x.website));
    if(link&&dateKey(String(x.event_date)))events.push({id:String(x.id), title:String(x.title),date:String(x.event_date),
    venue:String(x.venue),kind:String(x.event_type),link,source:"community",open:!!x.registration_open,compete:false,...(x.has_cover?{image:"/events/community-cover/"+x.id}:{})});
  } else if(await rolloutReady()) throw results[1].reason;
  return events.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
}
export async function publicPresentation(slug:string) {
  const [row]=await queryD1(`SELECT e.id, p.public_cover IS NOT NULL has_cover,p.public_source,p.public_recruit,
 p.public_revision FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id
 LEFT JOIN wpu_public_event_presentation p ON p.event_id=e.id WHERE e.slug=? AND ${publicScope}`,[slug]);
  return row;
}
export async function publicCover(slug:string) {
  const [row]=await queryD1(`SELECT p.public_cover cover FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id
 JOIN wpu_public_event_presentation p ON p.event_id=e.id WHERE e.slug=? AND ${publicScope}`,[slug]);
  return typeof row?.cover==="string"?row.cover:null;
}
export async function editablePresentation(account:string,id:string,withCover=false) {
  const [row]=await queryD1(`SELECT e.id,e.slug,e.published_revision published,
 p.revision,p.public_revision,p.draft_cover IS NOT NULL has_cover,p.draft_source,p.draft_recruit,p.public_recruit
 ${withCover?",p.draft_cover cover":""}
 FROM wpu_studio_events e LEFT JOIN wpu_public_event_presentation p ON p.event_id=e.id
 WHERE e.id=? AND ${organiserScope}`,[id,account]);
  return row;
}
