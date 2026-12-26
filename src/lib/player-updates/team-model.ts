import {myNextMatch,type CardMatch} from "../tournaments/next-match-card.ts";
import type {MatchDayRow} from "../tournaments/match-day.ts";
import type {PlayerUpdate,UpdateLabels} from "./model.ts";
export function teamPlayerUpdate(input:{slug:string;divisionId:string;event:UpdateLabels;division:UpdateLabels;timezone:string;rows:readonly MatchDayRow[]},now:number):PlayerUpdate|undefined{
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug)||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(input.divisionId))return;
 const rows=input.rows.filter(row=>row.status==="scheduled"||row.status==="playing").filter(row=>/^\d{4}-\d\d-\d\d$/.test(row.date)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time)&&row.court.trim().length>0&&row.court.length<=160);
 const candidates:CardMatch[]=rows.map(row=>({key:row.key,slug:input.slug,event:input.event.en,division:input.division.en,timezone:input.timezone,active:row.status==="playing",date:row.date,time:row.time,court:row.court}));
 const match=myNextMatch(candidates,now);
 if(!match)return;
 const row=rows.find(r=>r.key===match.key)!;
 const previous=row.previous;
 const changed=!!previous&&/^\d{4}-\d\d-\d\d$/.test(previous.date)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(previous.time)&&previous.court.trim().length>0&&previous.court.length<=160&&(previous.date!==match.date||previous.time!==match.time||previous.court!==match.court);
 // Only a public event/division key, no private roster/fixture IDs or names.
 return {key:input.slug+"/"+input.divisionId,kind:match.active?"playing":changed?"schedule-changed":"scheduled",event:input.event,division:input.division,date:match.date,timezone:input.timezone,
   href:"/passport/entries?event="+input.slug,match:{date:match.date,time:match.time,court:match.court},...(!match.active&&changed?{previous:{date:previous!.date,time:previous!.time,court:previous!.court}}:{})};
}
