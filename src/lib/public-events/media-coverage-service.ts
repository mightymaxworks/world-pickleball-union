import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {paDispatchFixtureAllowed} from "../scheduling/pa-event-proof.ts";
import {loadSchedule} from "../scheduling/service.ts";
import {readDisplayFeed} from "./display-feed-service.ts";
import {courtCoverage,parseStreamLink,type StreamLink} from "./media-contract.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";
const scope=`e.id LIKE 'a2d2e9d7-7a58-8%' AND e.organisation_id LIKE 'organiser-pilot:%'
 AND EXISTS(SELECT 1 FROM wpu_player_inbox_scopes s WHERE s.event_id=e.id)
 AND EXISTS(SELECT 1 FROM wpu_organisations o WHERE o.id=e.organisation_id AND o.status='verified')
 AND e.published_json IS NOT NULL AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)`;
async function ready(){
 const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_event_court_media','wpu_player_inbox_scopes')");
 return r?.n===2;
}
export type MediaCourt={id:string;name:string;revision:number;url:string;published:boolean};
export async function mediaDesk(account:string,event:string){
 if(!paDispatchFixtureAllowed(event,event)||!await ready())return null;
 const [e]=await queryD1(`SELECT e.slug FROM wpu_studio_events e WHERE e.id=? AND ${scope} AND ${organiserPredicate("e.organisation_id")}`,[event,account]);
 if(!e)return null;
 const schedule=await loadSchedule(account,event);
 if(!schedule?.revision)return {slug:String(e.slug),scheduleRevision:0,courts:[] as MediaCourt[]};
 const rows=await queryD1("SELECT court_id,revision,url,published FROM wpu_event_court_media WHERE event_id=?",[event]);
 return {slug:String(e.slug),scheduleRevision:schedule.revision,courts:schedule.book.plans[0].courts.map(c=>{
  const row=rows.find(r=>r.court_id===c.id);
  return {id:c.id,name:c.name,revision:Number(row?.revision??0),url:String(row?.url??""),published:row?.published===1};
 })};
}
export async function saveCourtMedia(account:string,event:string,court:string,revision:number,scheduleRevision:number,link:StreamLink,published:boolean){
 if(!paDispatchFixtureAllowed(event,event)||!await ready())return false;
 const result=await queryD1(`INSERT INTO wpu_event_court_media(event_id,court_id,revision,url,provider,published,actor_account_id)
 SELECT e.id,?,1,?,?,?,? FROM wpu_studio_events e JOIN wpu_event_schedule_drafts d ON d.event_id=e.id
 WHERE e.id=? AND d.revision=? AND ${scope} AND ${organiserPredicate("e.organisation_id")}
 AND EXISTS(SELECT 1 FROM json_each(d.plan_json,'$.plans[0].courts') c WHERE json_extract(c.value,'$.id')=?)
 AND (?=0 OR EXISTS(SELECT 1 FROM wpu_event_court_media m WHERE m.event_id=e.id AND m.court_id=?))
 ON CONFLICT(event_id,court_id) DO UPDATE SET revision=wpu_event_court_media.revision+1,url=excluded.url,
 provider=excluded.provider,published=excluded.published,actor_account_id=excluded.actor_account_id,updated_at=unixepoch()
 WHERE wpu_event_court_media.revision=? RETURNING revision`,[court,link.url,link.provider,published?1:0,account,event,scheduleRevision,account,court,revision,court,revision]);
 return result.length===1;
}
export async function publicWatch(slug:string,locale:WaypointLocale){
 if(!await ready())return null;
 const rows=await queryD1(`SELECT e.id, m.url,m.provider,json_extract(c.value,'$.name') AS court FROM wpu_studio_events e
 JOIN wpu_event_court_media m ON m.event_id=e.id AND m.published=1
 JOIN wpu_event_schedule_drafts d ON d.event_id=e.id
 JOIN json_each(d.plan_json,'$.plans[0].courts') c ON json_extract(c.value,'$.id')=m.court_id
 WHERE e.slug=? AND ${scope} AND json_extract(d.plan_json,'$.publication.stage')='fixtures' ORDER BY m.court_id`,[slug]);
 const mappings=rows.flatMap(r=>{
  if(!paDispatchFixtureAllowed(String(r.id),String(r.id)))return [];
  const link=parseStreamLink(r.url);
  return link&&link.provider===r.provider&&typeof r.court==="string"?[{...link,court:r.court}]:[];
 });
 if(!mappings.length)return null;
 const feed=await readDisplayFeed(slug,locale);
 return feed?{title:feed.title,slug,locale,courts:courtCoverage(feed,mappings)}:null;
}
