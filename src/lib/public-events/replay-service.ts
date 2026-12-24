import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {paDispatchFixtureAllowed} from "../scheduling/pa-event-proof.ts";
import {mediaDesk} from "./media-coverage-service.ts";
import {readDisplayFeed} from "./display-feed-service.ts";
import {completedReplayMatches,parseReplayLink,projectReplays} from "./replay-contract.ts";
import type {StreamLink} from "./media-contract.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";
const scope=`e.id LIKE 'a2d2e9d7-7a58-8%' AND e.organisation_id LIKE 'organiser-pilot:%'
 AND EXISTS(SELECT 1 FROM wpu_player_inbox_scopes s WHERE s.event_id=e.id)
 AND EXISTS(SELECT 1 FROM wpu_organisations o WHERE o.id=e.organisation_id AND o.status='verified')
 AND e.published_json IS NOT NULL AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_archives a WHERE a.event_id=e.id)`;
async function ready(){
 const [r]=await queryD1("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='wpu_event_match_replays'");
 return r?.n===1;
}
export type ReplayDeskEntry={code:string;division:string;date:string;courtLabel:string;eligible:boolean;revision:number;url:string;published:boolean};
export async function replayDesk(account:string,event:string,locale:WaypointLocale){
 if(!paDispatchFixtureAllowed(event,event)||!await ready())return null;
 const base=await mediaDesk(account,event);
 if(!base)return null;
 const rows=await queryD1("SELECT match_code,revision,url,published FROM wpu_event_match_replays WHERE event_id=? ORDER BY match_code",[event]);
 const feed=base.scheduleRevision?await readDisplayFeed(base.slug,locale):null;
 const matches=feed&&base.scheduleRevision?completedReplayMatches(feed):[];
 const entries:ReplayDeskEntry[]=matches.map(m=>{
  const row=rows.find(r=>r.match_code===m.code);
  return {code:m.code,division:m.division,date:m.date,courtLabel:m.courtLabel,eligible:true,revision:Number(row?.revision??0),url:String(row?.url??""),published:row?.published===1};
 });
 for(const row of rows)if(!entries.some(m=>m.code===row.match_code))entries.push({code:String(row.match_code),division:"",date:"",courtLabel:"",eligible:false,revision:Number(row.revision),url:String(row.url),published:row.published===1});
 return {slug:base.slug,scheduleRevision:base.scheduleRevision,entries};
}
export async function saveReplay(account:string,event:string,code:string,revision:number,scheduleRevision:number,link:StreamLink,published:boolean){
 const desk=await replayDesk(account,event,"en");
 if(!desk||(published&&desk.scheduleRevision!==scheduleRevision))return false;
 const entry=desk.entries.find(m=>m.code===code);
 if(!entry||entry.revision!==revision||(published&&!entry.eligible)||(!published&&!revision))return false;
 if(!published){const withdrawn=await queryD1(`UPDATE wpu_event_match_replays SET published=0,revision=revision+1,actor_account_id=?,updated_at=unixepoch() WHERE event_id=? AND match_code=? AND revision=? AND EXISTS(SELECT 1 FROM wpu_studio_events e WHERE e.id=wpu_event_match_replays.event_id AND ${scope} AND ${organiserPredicate("e.organisation_id")}) RETURNING revision`,[account,event,code,revision,account]);return withdrawn.length===1;}
 const stored=await queryD1(`INSERT INTO wpu_event_match_replays(event_id,match_code,revision,url,provider,published,actor_account_id)
 SELECT e.id,?,1,?,?,?,? FROM wpu_studio_events e JOIN wpu_event_schedule_drafts d ON d.event_id=e.id
 WHERE e.id=? AND d.revision=? AND ${scope} AND ${organiserPredicate("e.organisation_id")}
 AND (?=0 OR EXISTS(SELECT 1 FROM wpu_event_match_replays m WHERE m.event_id=e.id AND m.match_code=?))
 ON CONFLICT(event_id,match_code) DO UPDATE SET revision=wpu_event_match_replays.revision+1,url=excluded.url,
 provider=excluded.provider,published=excluded.published,actor_account_id=excluded.actor_account_id,updated_at=unixepoch()
 WHERE wpu_event_match_replays.revision=? RETURNING revision`,[code,link.url,link.provider,published?1:0,account,event,scheduleRevision,account,revision,code,revision]);
 return stored.length===1;
}
export async function publicReplay(slug:string,locale:WaypointLocale){
 if(!await ready())return null;
 const rows=await queryD1(`SELECT e.id,m.match_code,m.url,m.provider FROM wpu_studio_events e JOIN wpu_event_match_replays m ON m.event_id=e.id AND m.published=1
 JOIN wpu_event_schedule_drafts d ON d.event_id=e.id WHERE e.slug=? AND ${scope} AND json_extract(d.plan_json,'$.publication.stage')='fixtures' ORDER BY m.match_code`,[slug]);
 const safe=rows.filter(r=>paDispatchFixtureAllowed(String(r.id),String(r.id))).flatMap(r=>{
  const link=parseReplayLink(r.url);
  return link&&link.provider===r.provider?[{code:String(r.match_code),...link,published:true}]:[];
 });
 if(!safe.length)return null;
 const feed=await readDisplayFeed(slug,locale);
 if(!feed)return null;
 const replays=projectReplays(feed,safe);
 return replays.length?{title:feed.title,slug,locale,replays}:null;
}