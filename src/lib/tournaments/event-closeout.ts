import { isStandaloneFormat } from "../events/competition.ts";

export type CloseoutDivisionBasis={
  id:string;name:string;kind:string;format:string;teamPilot?:0|1;standalonePilot?:0|1;registered:0|1;locked:0|1;
  liveRevision:number|null;verifiedRevision:number|null;
  total:number;missingScores:number;missingCourts:number;drawLocked:0|1;
};
export type EventCloseoutBasis={publication:number|null;divisions:CloseoutDivisionBasis[]};
export type CloseoutBlock="unsupported"|"setup"|"roster"|"scores"|"draw"|"publish"|"correction";
export type CloseoutDivision=CloseoutDivisionBasis&{block:CloseoutBlock|null};
export type CloseoutReceipt={edition:number;signedAt:string;divisions:{id:string;name:string;verifiedRevision:number}[]};
export type EventCloseout={
  status:"blocked"|"ready"|"closed"|"needs-review";
  divisions:CloseoutDivision[];eventBlock:"unpublished"|"empty"|null;
  basis:string|null;receipt:CloseoutReceipt|null;
};

const kinds=new Set(["singles","mens-singles","womens-singles","doubles","mens-doubles","womens-doubles","mixed"]);
export function closeoutBlock(d:CloseoutDivisionBasis):CloseoutBlock|null {
  if(d.kind==="team"&&d.teamPilot){
    if(!d.registered)return "setup";
    if(!d.locked)return "roster";
    if(d.verifiedRevision!==null&&d.liveRevision!==d.verifiedRevision)return "correction";
    if(!d.total||d.missingScores)return "scores";
    if(d.verifiedRevision===null)return "publish";
    return null;
  }
  if(!kinds.has(d.kind)||(d.format!=="round-robin"&&d.format!=="pools"&&!(isStandaloneFormat(d.format)&&d.standalonePilot)))return "unsupported";
  if(!d.registered)return "setup";
  if(!d.locked)return "roster";
  if(d.verifiedRevision!==null&&d.liveRevision!==d.verifiedRevision)return "correction";
  if(d.missingScores>0||d.missingCourts>0)return "scores";
  if(d.format==="pools"&&!d.drawLocked)return "draw";
  if(!d.total)return "scores";
  if(d.verifiedRevision===null)return "publish";
  return null;
}
