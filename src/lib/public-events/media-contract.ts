import type {DisplayFeed} from "./display-feed.ts";

export type StreamProvider="youtube"|"bilibili"|"twitch";
export type StreamLink={provider:StreamProvider;url:string};
// Store a public viewing address only, not an ingest endpoint, signed playback
// token, private credentials, arbitrary iframe or URL to be fetched by WPU.
export function parseStreamLink(value:unknown):StreamLink|null{
 if(typeof value!=="string"||value.length>240)return null;
 try{
  const u=new URL(value.trim());
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash)return null;
  if(u.hostname==="www.youtube.com"&&u.pathname==="/watch"&&[...u.searchParams.keys()].length===1&&/^[A-Za-z0-9_-]{11}$/.test(u.searchParams.get("v")??"")){
   return {provider:"youtube",url:"https://www.youtube.com/watch?v="+u.searchParams.get("v")};
  }
  if(u.hostname==="youtu.be"&&/^\/[A-Za-z0-9_-]{11}$/.test(u.pathname)&&!u.search)return {provider:"youtube",url:"https://www.youtube.com/watch?v="+u.pathname.slice(1)};
  if(u.hostname==="live.bilibili.com"&&/^\/[1-9]\d{0,14}$/.test(u.pathname)&&!u.search)return {provider:"bilibili",url:"https://live.bilibili.com"+u.pathname};
  if(u.hostname==="www.twitch.tv"&&/^\/[A-Za-z0-9_]{3,25}$/.test(u.pathname)&&!u.search)return {provider:"twitch",url:"https://www.twitch.tv"+u.pathname.toLowerCase()};
 }catch{/* unsupported URL */}
 return null;
}
export type CourtCoverage=StreamLink&{court:string};
export type WatchCourt=CourtCoverage&{courtLabel:string;matches:DisplayFeed["matches"]};
/** Physical camera does not follow a fixture; current public fixture court
 * determines the viewing link. Unpublished/absent courts do not get coverage. */
export function courtCoverage(feed:DisplayFeed,mappings:readonly CourtCoverage[]):WatchCourt[]{
 return mappings.flatMap(row=>{
  const link=parseStreamLink(row.url);
  const matches=feed.matches.filter(m=>m.court===row.court&&m.status!=="complete");
  if(!link||link.provider!==row.provider||!matches.length||mappings.filter(m=>m.court===row.court).length!==1)return [];
  return [{...link,court:row.court,courtLabel:matches[0].courtLabel,matches}];
 });
}
