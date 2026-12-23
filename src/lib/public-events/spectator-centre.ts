import {matchSearchText} from "../tournaments/published-match-link.ts";
type Row={date:string;court:string;division:string;status:"scheduled"|"playing"|"complete";matchCode?:string;detail?:string;publicLabel?:string};
export const stageLabels={announced:"Event announced",registration:"Entries are open",scheduled:"Matches announced",programme:"Playing windows announced",live:"Play underway",results:"Verified results available",played:"Matches played · Results not yet published"} as const;
export function spectatorStage({accepting,rows,hasWindows,hasResults}:{accepting:boolean;rows:readonly Row[];hasWindows:boolean;hasResults:boolean}):keyof typeof stageLabels{
 if(rows.some(r=>r.status==="playing"))return "live";
 if(accepting)return "registration";
 if(rows.some(r=>r.status==="scheduled"))return "scheduled";
 if(hasWindows&&!hasResults)return "programme";
 if(hasResults)return "results";
 if(rows.some(r=>r.status==="complete"))return "played";
 return "announced";
}
export function refreshPublishedSchedule(rows:readonly Row[],timezone:string,now=new Date()):boolean{
 if(rows.some(r=>r.status==="playing"))return true;
 try{
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const date=["year","month","day"].map(part=>parts.find(p=>p.type===part)?.value).join("-");
 return rows.some(r=>r.status==="scheduled"&&r.date===date);
 }catch{return false;}
}
export type MatchFilterStatus="all"|Row["status"];
export function filterPublicMatches<T extends Row>(rows:readonly T[],options:{query:string;exact:boolean;day:string;court:string;division:string;status:MatchFilterStatus},name:(raw:string)=>string,courtName:(raw:string)=>string=raw=>raw):T[]{
 const needle=matchSearchText(options.query);
 return rows.filter(row=>(!options.day||row.date===options.day)&&(!options.court||row.court===options.court)&&(!options.division||row.division===options.division)&&(options.status==="all"||row.status===options.status)&&
 (!needle||(options.exact?!!row.matchCode&&matchSearchText(row.matchCode)===needle:[row.matchCode,row.division,name(row.division),row.court,courtName(row.court),row.publicLabel,row.detail].some(value=>value&&matchSearchText(value).includes(needle)))));
}
