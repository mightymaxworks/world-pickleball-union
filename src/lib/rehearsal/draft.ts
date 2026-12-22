import { isCalendarDate, isSinglesKind } from "../events/competition.ts";
import type { EventRecord } from "../events/model.ts";
import { drawForPlan, parseScheduleBook, type Plan, type ScheduleBook } from "../scheduling/planner.ts";
import { poolDefaults, previewPlan, seedDivision } from "./pool-plan.ts";
import { division, rehearsalGroups, type DivisionWindow, type Fixture, type KeptDraftTime, type Settings } from "./fixture.ts";
import type { Division as RehearsalDivision, Entry } from "./draw.ts";

export const MAX_EXPECTED_ENTRIES=256;
export type ConfirmedEntry={division:string;id:string;players:{id:number;label:string}[]};
export type ConfirmedRoster={entries:ConfirmedEntry[];pending:number};
export type DraftSource={event:EventRecord;plan:Plan;revision:number;book:ScheduleBook};
export type KeepSettings={courts:boolean;windows:boolean;timing:boolean};

export function draftFixture(source:DraftSource,timing:{minutes:number;rest:number},counts:Record<string,number>,roster?:ConfirmedRoster,stressOverlap=false,useDivisionTiming=true):Fixture {
  const {event,plan}=source,draft=event.draft;
  if(!isCalendarDate(draft.date)||plan.days[0]!==draft.date)throw new Error("The schedule must start on the event date. Update the event or Schedule first.");
  if(!draft.venue.trim())throw new Error("Add the tournament venue first.");
  if(!plan.courts.length||!plan.windows.length)throw new Error("Add courts and their opening hours in Schedule first.");
  if(!Number.isInteger(timing.minutes)||timing.minutes<5||timing.minutes>120||
    !Number.isInteger(timing.rest)||timing.rest<0||timing.rest>240)throw new Error("Enter a match length of 5–120 whole minutes and a rest time of 0–240 whole minutes.");
  if(draft.divisions.some(d=>d.format==="rotational-doubles"))throw new Error("Rotational doubles needs its own private rehearsal; combined rehearsal is not yet enabled.");
  if(!draft.divisions.length)throw new Error("Add at least one division before rehearsing your tournament.");
  const days=[...plan.days],courts=plan.courts.map((court,i)=>({id:i+1,name:court.name,venue:draft.venue}));
  const courtNumber=(id:string)=>plan.courts.findIndex(c=>c.id===id)+1;
  const notes:string[]=[],playerLabels:Record<number,string>={},seen=new Set<number>();
  if(roster?.pending)notes.push(roster.pending+" entries are pending or waitlisted and are not used in this run.");
  const windows=plan.windows.map(w=>({day:days.indexOf(w.date),court:courtNumber(w.court),start:w.start,end:w.end}));
  const blocks:Settings["blocks"]=plan.bookings.map(b=>({day:days.indexOf(b.date),court:courtNumber(b.court),start:b.start,end:b.start+b.minutes,name:b.name,sourceId:b.id}));
  const divisionWindows:Record<string,DivisionWindow>={};
  let count=0;
  const divisions=draft.divisions.map((d):RehearsalDivision=>{
    const unit=d.kind==="team"?"teams":isSinglesKind(d.kind)?"singles":"doubles";
    const calendar=plan.rules.find(rule=>rule.division===d.id);
    if(calendar)divisionWindows[d.id]={days:calendar.days.map(day=>days.indexOf(day)),preferred:calendar.preferred?days.indexOf(calendar.preferred):undefined,
      start:calendar.start,end:calendar.end,minutes:useDivisionTiming?calendar.minutes:timing.minutes,rest:useDivisionTiming?calendar.rest:timing.rest,split:calendar.split};
    if(roster) {
      const existing=roster.entries.filter(row=>row.division===d.id&&row.players.length===(unit==="singles"?1:unit==="doubles"?2:8));
      if(existing.length<2)notes.push(d.name+" has fewer than two confirmed entries. It has no matches to check.");
      if(existing.length>MAX_EXPECTED_ENTRIES)throw new Error(d.name+" exceeds the supported rehearsal field size of "+MAX_EXPECTED_ENTRIES+".");
      const entries:Entry[]=existing.map((entry,i)=>{
        for(const player of entry.players){seen.add(player.id);playerLabels[player.id]=player.label;}
        return {id:entry.id,players:entry.players.map(p=>p.id),name:entry.players.map(p=>p.label).join(" / "),seed:i+1};
      });
      return {id:d.id,name:d.name,unit,format:d.format,leagueScoring:d.leagueScoring,matchFormats:d.matchFormats??{pool:1,knockout:1},entries,groups:rehearsalGroups(entries,d.format)};
    }
    const size=counts[d.id];
    if(!Number.isInteger(size)||size<2||size>Math.min(d.capacity??MAX_EXPECTED_ENTRIES,MAX_EXPECTED_ENTRIES))throw new Error("Enter a supported expected field for "+d.name+".");
    const slots=size*(unit==="singles"?1:unit==="doubles"?2:8),people=Array.from({length:slots},(_,i)=>stressOverlap&&i<Math.min(8,count)?i+1:++count);
    people.forEach(id=>seen.add(id));
    return {...division({id:d.id,name:d.name,unit,format:d.format,size,people}),leagueScoring:d.leagueScoring,matchFormats:d.matchFormats??{pool:1,knockout:1}};
  }).map(d=>{
    if(d.format!=="pools"||!d.groups.length)return d;
    const entries=roster?d.entries:d.entries.map(e=>({...e,points:d.entries.length-e.seed+1}));
    const saved=draft.divisions.find(division=>division.id===d.id);
    const settings={...poolDefaults(d.id),advance:saved?.poolAdvance??2,mode:saved?.knockoutSeeding??"seeded"}, seeded=seedDivision({...d,entries},d.groups.length,settings);
    return {...seeded,poolPlan:previewPlan(seeded,settings)};
  });
  if(roster&&divisions.every(d=>d.entries.length<2))throw new Error("No division has enough confirmed entries to rehearse. Use expected entries for now.");
  // A true round robin remains a single table. Do not silently turn it into pools.
  if(divisions.reduce((n,d)=>{
    const groupMatches=d.groups.reduce((sum,group)=>sum+group.length*(group.length-1)/2,0);
    const bracket=d.format==="pools"?Math.max(0,d.groups.length*2-1):d.format==="round-robin"?0:2*d.entries.length;
    return n+(groupMatches+bracket)*(d.unit==="teams"?3:1);
  },0)>12000)
    throw new Error("This draft produces too many fixtures to rehearse at once. Review the fields or use a smaller expected field.");
  if(draft.divisions.some(d=>d.kind==="team")) notes.push("Team estimates use the existing three-line rehearsal format.");
  if(draft.divisions.some(d=>d.format==="pools")) notes.push("In Round Robin + Knockout, every entry plays everyone else in its group. Open Draws to configure advancement and lock a private knockout draw.");
  if(!roster)notes.push(stressOverlap?"Some fictional players enter several divisions in this stress test. These are not real player clashes.":"Expected entries are fictional and distinct across divisions. This checks the schedule and match volume, not real cross-division player clashes.");
  else notes.push("The confirmed roster is a snapshot. Seed order and all results in this rehearsal are simulated.");
  const keptDraftTimes:KeptDraftTime[]=[];
  if(plan.placements.some(p=>p.pinned)){
    const legacy=new Map(drawForPlan(plan,draft.divisions).matches.map(m=>[m.id,m]));
    for(const pin of plan.placements.filter(p=>p.pinned)){
      const match=legacy.get(pin.match);
      if(!match)continue;
      const day=days.indexOf(pin.date),court=courtNumber(pin.court);
      const size=divisions.find(d=>d.id===match.division)?.entries.length;
      if(!roster&&size===match.rule.size){
        keptDraftTimes.push({division:match.division,seedA:match.a,seedB:match.b,day,court,start:pin.start,minutes:match.minutes});
      }else{
        blocks.push({day,court,start:pin.start,end:pin.start+match.minutes,name:"Kept draft time · "+match.name,sourceId:undefined,previewOnly:true});
      }
    }
    const stale=plan.placements.filter(p=>p.pinned&&!legacy.has(p.match)).length;
    if(stale)notes.push(stale+" outdated round-robin pins were not matched to this draw. Review them in Prepare → Courts → Court board.");
  }
  return {keptDraftTimes,name:draft.title||"Untitled tournament",days,courts,divisions,participants:seen.size,notes,playerLabels,entryMode:roster?"confirmed":"expected",
    settings:{...timing,courtCount:courts.length,opening:Math.min(...windows.map(w=>w.start)),closing:Math.max(...windows.map(w=>w.end)),
      blocks,windows,divisionWindows}};
}

export function mergeRehearsalSettings(source:DraftSource,fixture:Fixture,settings:Settings,keep:KeepSettings):ScheduleBook|null {
  const plan=source.plan;
  const date=(d:number)=>fixture.days[d],court=(c:number)=>plan.courts[c-1]?.id;
  const enabled=(day:number,c:number)=>c<=settings.courtCount&&!settings.blocks.some(b=>b.day===day&&b.court===c&&b.start===0&&b.end===1440);
  const windows=keep.courts?(settings.windows??fixture.days.flatMap((_,day)=>fixture.courts.map(c=>({day,court:c.id,start:settings.opening,end:settings.closing}))))
    .filter(w=>enabled(w.day,w.court)).map(w=>({date:date(w.day),court:court(w.court),start:w.start,end:w.end})):plan.windows;
  const bookings=keep.courts?settings.blocks.filter(b=>!b.previewOnly&&!(b.start===0&&b.end===1440))
    .map(b=>({id:b.sourceId??crypto.randomUUID(),date:date(b.day),court:court(b.court),start:b.start,minutes:b.end-b.start,name:b.name})):plan.bookings;
  const divisionWindows=settings.divisionWindows??{};
  const rules=keep.windows?[...source.event.draft.divisions.flatMap(d=>{
    const w=divisionWindows[d.id],previous=plan.rules.find(r=>r.division===d.id);
    return w?[{division:d.id,size:previous?.size??Math.max(3,Math.min(16,d.capacity??8)),days:w.days.map(date),
      preferred:w.preferred===undefined?"":date(w.preferred),start:w.start,end:w.end,split:w.split,minutes:previous?.minutes??settings.minutes,rest:previous?.rest??settings.rest}]:[];
  }),...plan.rules.filter(r=>!source.event.draft.divisions.some(d=>d.id===r.division))]:plan.rules;
  const next={...plan,windows,bookings,rules,timing:keep.timing?{minutes:settings.minutes,rest:settings.rest}:plan.timing};
  return parseScheduleBook({plans:source.book.plans.map(item=>item.id===next.id?next:item)});
}

