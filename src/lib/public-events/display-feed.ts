import type {MatchDayRow} from "../tournaments/match-day.ts";
import {publishedMatchCode,matchSearchText} from "../tournaments/published-match-link.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";

// Read-only, versioned projection of the already-public schedule. Public
// display and broadcast clients never receive run state, device IDs, referee
// IDs, draft lineups, scores awaiting result publication, or private references.
export type DisplayMatch={
 code:string; date:string; time:string; court:string; courtLabel:string; division:string;
 detail?:string; teams?:[string,string]; status:"scheduled"|"playing"|"complete";
 score?:[number,number]; games?:[number,number][]; serve?:"a"|"b";
};
export type DisplayFeed={version:1;slug:string;locale:WaypointLocale;title:string;date:string;timezone:string;generatedAt:string;matches:DisplayMatch[];calls?:{id:string;code:string;date:string;court:string;time:string;slug:string}[]};
const points=(value:unknown):value is [number,number]=>Array.isArray(value)&&value.length===2&&value.every(n=>Number.isInteger(n)&&n>=0&&n<=99);
export function projectDisplayMatches(rows:readonly MatchDayRow[],labels:{court:(name:string)=>string;division:(name:string)=>string;detail:(name:string)=>string}):DisplayMatch[]{
 const counts=new Map<string,number>();
 for(const row of rows){const code=publishedMatchCode(row.matchCode);if(code){const key=matchSearchText(code);counts.set(key,(counts.get(key)??0)+1);}}
 return rows.flatMap(row=>{
  const code=publishedMatchCode(row.matchCode);
  if(!code||counts.get(matchSearchText(code))!==1||!["scheduled","playing","complete"].includes(row.status))return [];
  // Do not reconstruct non-public player or team names from the source.
  const teams=row.publicTeams;
  const result:DisplayMatch={code,date:row.date,time:row.time,court:row.court,courtLabel:labels.court(row.court),division:labels.division(row.division),status:row.status,
   ...(row.detail?{detail:labels.detail(row.detail)}:{}),...(teams?{teams:[teams[0],teams[1]]}:{})};
  if(row.status==="playing"&&typeof row.liveScore==="string"&&/^\d{1,2}–\d{1,2}$/.test(row.liveScore)){
   const score=row.liveScore.split("–").map(Number);
   if(points(score)){result.score=score;
    if(Array.isArray(row.liveGames)&&row.liveGames.length<=5&&row.liveGames.every(points))result.games=row.liveGames.map(([a,b])=>[a,b]);
    if(row.servingSide==="a"||row.servingSide==="b")result.serve=row.servingSide;
   }
  }
  return [result];
 });
}
export function displayMatch(matches:readonly DisplayMatch[],code:unknown){
 const parsed=publishedMatchCode(code);
 if(!parsed)return undefined;
 const found=matches.filter(match=>matchSearchText(match.code)===matchSearchText(parsed));
 return found.length===1?found[0]:undefined;
}
export function preferredDisplayDay(matches:readonly DisplayMatch[],fallback:string){
 return matches.find(m=>m.status==="playing")?.date??matches.find(m=>m.status==="scheduled")?.date??matches.at(-1)?.date??fallback;
}
