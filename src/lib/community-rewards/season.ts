import {parseCommunityPolicy,type CommunityPolicy,type CompetitionLevel} from "./policy.ts";

// A private, deterministic calendar preview. No event IDs, registrations,
// issuance, publication, or database writes. A later authorised service must
// bind these candidates to its scoped programme and immutable policy snapshot.
export type SeasonSetup={
  programme:string;season:string;organisation:string;timezone:string;start:string;end:string;
  weeklyDay:number|null;monthlyDay:number|null;championshipDate:string|null;
  policy:CommunityPolicy;
};
export type SeasonCandidate={key:string;level:CompetitionLevel;date:string;policyVersion:number;status:"draft-preview"};
type CalendarResult={status:"ready";candidates:SeasonCandidate[];sameDayReviews:{date:string;levels:CompetitionLevel[]}[];
  policy:CommunityPolicy;timezone:string;applyEligible:false}|
  {status:"invalid";reason:string;applyEligible:false};
const fail=(reason:string):CalendarResult=>({status:"invalid",reason,applyEligible:false});
const id=(x:unknown):x is string=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
const orgId=(x:unknown):x is string=>typeof x==="string"&&/^[a-zA-Z0-9:_-]{1,128}$/.test(x);
const date=(x:unknown):x is string=>typeof x==="string"&&/^20\d\d-\d\d-\d\d$/.test(x)&&
  Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
const day=(x:unknown,min:number,max:number)=>x===null||typeof x==="number"&&Number.isInteger(x)&&x>=min&&x<=max;
export function previewSeasonCalendar(input:SeasonSetup):CalendarResult {
  if(!input||!id(input.programme)||!id(input.season)||!orgId(input.organisation)||
    typeof input.timezone!=="string"||input.timezone.length>100||!input.timezone.trim())return fail("Choose a programme, season and time zone.");
  try{new Intl.DateTimeFormat("en",{timeZone:input.timezone});}catch{return fail("Choose a valid time zone.");}
  const policy=parseCommunityPolicy(input.policy);
  if(!policy||!date(input.start)||!date(input.end)||input.start>input.end)return fail("Choose valid season dates and points rules.");
  const start=Date.parse(input.start+"T00:00:00Z"),end=Date.parse(input.end+"T00:00:00Z");
  if((end-start)/86400000>=366)return fail("A season preview is limited to 366 calendar days.");
  if(!day(input.weeklyDay,0,6)||!day(input.monthlyDay,1,31)||
    input.championshipDate!==null&&(!date(input.championshipDate)||input.championshipDate<input.start||input.championshipDate>input.end))
    return fail("Choose valid recurring days and a championship date inside the season.");
  if(input.weeklyDay===null&&input.monthlyDay===null&&input.championshipDate===null)return fail("Choose at least one competition series.");
  const candidates:SeasonCandidate[]=[];
  const add=(level:CompetitionLevel,localDate:string)=>{
    candidates.push({key:[input.organisation,input.programme,input.season,level,localDate].map(encodeURIComponent).join(":"),
      level,date:localDate,policyVersion:policy.version,status:"draft-preview"});
  };
  // UTC is used for calendar arithmetic only, never to infer a venue's local
  // time or convert a user's weekly recurrence across daylight saving changes.
  for(let ms=start;ms<=end;ms+=86400000){
    const d=new Date(ms),localDate=d.toISOString().slice(0,10);
    if(input.weeklyDay!==null&&d.getUTCDay()===input.weeklyDay)add("weekly",localDate);
    // 29/30/31 fall back to the final day in a shorter month; never skip it.
    const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
    if(input.monthlyDay!==null&&d.getUTCDate()===Math.min(input.monthlyDay,last))add("monthly",localDate);
    if(input.championshipDate===localDate)add("championship",localDate);
  }
  const allDates=new Map<string,CompetitionLevel[]>();
  for(const item of candidates){const levels=allDates.get(item.date)??[];levels.push(item.level);allDates.set(item.date,levels);}
  const sameDayReviews=[...allDates].filter(([,levels])=>levels.length>1).map(([date,levels])=>({date,levels}));
  return {status:"ready",candidates,sameDayReviews,policy,timezone:input.timezone,applyEligible:false};
}
