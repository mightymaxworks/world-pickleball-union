import { isCalendarDate, rankingTracks, type RankingTrack } from "../events/competition.ts";

const passport=/^WPU-[A-F0-9]{32}$/;
export const maxTestCutoffPlayers=500;
type RankRow={code:string;points:number};
export type TestRankingCutoff={track:RankingTrack;date:string;entries:RankRow[]};

export function readTestRankingCutoff(input:unknown):TestRankingCutoff|null{
  if(!input||typeof input!=="object")return null;
  const {track,date,entries}=input as Record<string,unknown>;
  if(typeof track!=="string"||track==="team"||!Object.hasOwn(rankingTracks,track)||typeof date!=="string"||!isCalendarDate(date)||
    !Array.isArray(entries)||!entries.length||entries.length>maxTestCutoffPlayers)return null;
  const seen=new Set<string>(), rows:RankRow[]=[];
  for(const item of entries){
    if(!item||typeof item!=="object")return null;
    const {code,points}=item as Record<string,unknown>;
    if(typeof code!=="string"||!passport.test(code)||seen.has(code)||typeof points!=="number"||
      !Number.isSafeInteger(points)||points<0)return null;
    seen.add(code);
    rows.push({code,points});
  }
  return {track:track as RankingTrack,date,entries:rows};
}

export function parseTestRankingRows(text:string){
  const rows=text.trim().split(/\r?\n/).filter(line=>line.trim());
  if(!rows.length||rows.length>maxTestCutoffPlayers)return null;
  return rows.map(line=>{
    const [code="",points="",extra]=line.trim().split(/[\s,]+/);
    return {code:code.toUpperCase(),points:extra===undefined&&/^\d+$/.test(points)?Number(points):NaN};
  });
}
