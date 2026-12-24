import type {DisplayFeed} from "./display-feed.ts";
import type {StreamLink} from "./media-contract.ts";
import {parseStreamLink} from "./media-contract.ts";
import {publishedMatchCode,matchSearchText} from "../tournaments/published-match-link.ts";
export function parseReplayLink(value:unknown):StreamLink|null{
 const live=parseStreamLink(value);
 if(live?.provider==="youtube")return live;
 if(typeof value!=="string"||value.length>240)return null;
 try{
  const u=new URL(value.trim());
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash)return null;
  if(u.hostname==="www.bilibili.com"&&/^\/video\/BV[A-Za-z0-9]{10}\/?$/.test(u.pathname))return {provider:"bilibili",url:"https://www.bilibili.com"+u.pathname.replace(/\/$/,"")};
  if(u.hostname==="www.twitch.tv"&&/^\/videos\/[1-9]\d{0,20}$/.test(u.pathname))return {provider:"twitch",url:"https://www.twitch.tv"+u.pathname};
 }catch{/* invalid link */}
 return null;
}
export type ReplayRecord={code:string;url:string;provider:string;published:boolean};
export function completedReplayMatches(feed:DisplayFeed){
 return feed.matches.filter(m=>m.status==="complete"&&!!publishedMatchCode(m.code)&&feed.matches.filter(n=>matchSearchText(n.code)===matchSearchText(m.code)).length===1);
}
export function projectReplays(feed:DisplayFeed,records:readonly ReplayRecord[]){
 return completedReplayMatches(feed).flatMap(m=>{
  const rows=records.filter(r=>r.code===m.code&&r.published);
  if(rows.length!==1)return [];
  const link=parseReplayLink(rows[0].url);
  if(!link||link.provider!==rows[0].provider)return [];
  // Only the public match presentation fields. No score certification is inferred.
  return [{code:m.code,date:m.date,courtLabel:m.courtLabel,division:m.division,...link}];
 });
}