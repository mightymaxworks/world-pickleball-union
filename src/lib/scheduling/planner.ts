import { bandStarts } from "./move-input.ts";
import { isCalendarDate, type Division } from "../events/competition.ts";
import { circleDraw, MAX_PAIRS, MIN_PAIRS } from "../tournaments/round-robin.ts";

export const MAX_SCENARIOS=5, MAX_DAYS=10, MAX_COURTS=16, MAX_MATCHES=480;
export type DayCourt={date:string;court:string;start:number;end:number};
export type Court={id:string;name:string};
export type Booking={id:string;name:string;date:string;court:string;start:number;minutes:number};
export type Rule={division:string;size:number;minutes:number;rest:number;days:string[];preferred:string;start:number;end:number;split:boolean};
export type Placement={match:string;date:string;court:string;start:number;pinned:boolean};
export type RehearsalTiming={minutes:number;rest:number};
export type Plan={id:string;name:string;days:string[];courts:Court[];windows:DayCourt[];bookings:Booking[];rules:Rule[];placements:Placement[];timing?:RehearsalTiming};
export type ProgrammeWindow={division:string;date:string;start:number;end:number};
export type SchedulePublication={stage:"private"|"programme"|"fixtures";windows:ProgrammeWindow[]};
export type ScheduleBook={plans:Plan[];publication?:SchedulePublication};

/** An existing plan without a publication is legacy, not a private plan.
 * Never silently withdraw fixtures or change the stage on a venue save. */
export function initialSchedulePublication(previous:SchedulePublication|undefined,revision:number,eligible:boolean,hasBookings:boolean):SchedulePublication|undefined {
  return previous??(revision===0&&eligible&&!hasBookings?{stage:"private",windows:[]}:undefined);
}

export function programmeWindows(plan:Plan,divisions:readonly {id:string}[]):ProgrammeWindow[]{
  return divisions.flatMap(d=>{
    const rule=plan.rules.find(r=>r.division===d.id);
    const days=rule?.days.length?rule.days:plan.days;
    return days.flatMap(date=>{
      const windows=plan.windows.filter(w=>w.date===date&&w.end>(rule?.start??0)&&w.start<(rule?.end??1440));
      if(!windows.length)return [];
      const start=Math.max(rule?.start??0,Math.min(...windows.map(w=>w.start)));
      const end=Math.min(rule?.end??1440,Math.max(...windows.map(w=>w.end)));
      return [{division:d.id,date,start,end}];
    });
  });
}
export type DrawMatch={id:string;division:string;name:string;round:number;a:number;b:number;minutes:number;rule:Rule};
type ScheduleDivision=Pick<Division,"id"|"name"|"capacity"|"format"|"kind">;
const number=(x:unknown,min:number,max:number):x is number=>typeof x==="number"&&Number.isInteger(x)&&x>=min&&x<=max;
const list=(x:unknown,max:number):x is unknown[]=>Array.isArray(x)&&x.length<=max;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const id=(x:unknown):x is string=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,48}$/.test(x);
const date=(x:unknown):x is string=>typeof x==="string"&&isCalendarDate(x);
const time=(x:unknown):x is number=>number(x,0,1440);
const name=(x:unknown,max:number):x is string=>typeof x==="string"&&!!x.trim()&&x.length<=max;
const unique=(values:string[])=>new Set(values).size===values.length;
export const timeText=(minutes:number)=>String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
export const timeMinutes=(text:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(text)?Number(text.slice(0,2))*60+Number(text.slice(3)):NaN;
export const supported=(d:ScheduleDivision)=>d.format==="round-robin"&&d.kind!=="team";
export function defaultRule(d:ScheduleDivision):Rule {
  return {division:d.id,size:Math.min(MAX_PAIRS,Math.max(MIN_PAIRS,d.capacity??8)),minutes:20,rest:10,days:[],preferred:"",start:0,end:1440,split:false};
}
export function defaultPlan(eventDate:string):Plan {
  const days=date(eventDate)?[eventDate]:[];
  const courts=[{id:"court-1",name:"Court 1"},{id:"court-2",name:"Court 2"}];
  return {id:"baseline",name:"Base plan",days,courts,windows:days.flatMap(day=>courts.map(c=>({date:day,court:c.id,start:540,end:1020}))),bookings:[],rules:[],placements:[]};
}

export function parseScheduleBook(input:unknown):ScheduleBook|null {
  if(!record(input)||!list(input.plans,MAX_SCENARIOS)||!input.plans.length)return null;
  const plans:Plan[]=[];
  for(const p of input.plans){
    if(!record(p)||!id(p.id)||!name(p.name,60)||!list(p.days,MAX_DAYS)||!p.days.every(date)||!unique(p.days)||
       !list(p.courts,MAX_COURTS)||!list(p.windows,MAX_COURTS*MAX_DAYS)||!list(p.bookings,120)||!list(p.rules,64)||!list(p.placements,MAX_MATCHES))return null;
    const courts:Court[]=[];
    for(const c of p.courts){
      if(!record(c)||!id(c.id)||!name(c.name,40))return null;
      courts.push({id:c.id,name:c.name.trim()});
    }
    if(!unique(courts.map(x=>x.id))||!unique(courts.map(x=>x.name.toLowerCase())))return null;
    const days=p.days;
    const hasDay=(x:unknown):x is string=>date(x)&&days.includes(x);
    const court=(x:unknown):x is string=>id(x)&&courts.some(c=>c.id===x);
    const windows:DayCourt[]=[],bookings:Booking[]=[],rules:Rule[]=[],placements:Placement[]=[];
    for(const x of p.windows){
      if(!record(x)||!hasDay(x.date)||!court(x.court)||!time(x.start)||!time(x.end)||x.end<=x.start)return null;
      windows.push({date:x.date,court:x.court,start:x.start,end:x.end});
    }
    if(!unique(windows.map(x=>x.date+":"+x.court)))return null;
    for(const x of p.bookings){
      if(!record(x)||!id(x.id)||!name(x.name,80)||!hasDay(x.date)||!court(x.court)||!time(x.start)||
         !number(x.minutes,5,1440)||x.start+x.minutes>1440)return null;
      bookings.push({id:x.id,name:x.name.trim(),date:x.date,court:x.court,start:x.start,minutes:x.minutes});
    }
    for(const x of p.rules){
      if(!record(x)||!id(x.division)||!number(x.size,MIN_PAIRS,MAX_PAIRS)||!number(x.minutes,5,120)||!number(x.rest,0,240)||
         !list(x.days,MAX_DAYS)||!x.days.every(hasDay)||!unique(x.days)||!(x.preferred===""||(hasDay(x.preferred)&&(!x.days.length||x.days.includes(x.preferred))))||
         !time(x.start)||!time(x.end)||x.end<=x.start||typeof x.split!=="boolean")return null;
      rules.push({division:x.division,size:x.size,minutes:x.minutes,rest:x.rest,days:x.days,preferred:x.preferred,start:x.start,end:x.end,split:x.split});
    }
    for(const x of p.placements){
      if(!record(x)||typeof x.match!=="string"||!/^[-a-zA-Z0-9_]{1,48}:\d{1,2}-\d{1,2}-\d{1,2}$/.test(x.match)||!hasDay(x.date)||
         !court(x.court)||!number(x.start,0,1439)||typeof x.pinned!=="boolean")return null;
      placements.push({match:x.match,date:x.date,court:x.court,start:x.start,pinned:x.pinned});
    }
    if(!unique(bookings.map(x=>x.id))||!unique(rules.map(x=>x.division))||!unique(placements.map(x=>x.match)))return null;
    let timing:RehearsalTiming|undefined;
    if(p.timing!==undefined){
      if(!record(p.timing)||!number(p.timing.minutes,5,120)||!number(p.timing.rest,0,240))return null;
      timing={minutes:p.timing.minutes,rest:p.timing.rest};
    }
    plans.push({id:p.id,name:p.name.trim(),days:[...days].sort(),courts,windows,bookings,rules,placements,...(timing?{timing}:{})});
  }
  if(!unique(plans.map(p=>p.id)))return null;
  const publication=input.publication;
  if(publication===undefined)return {plans};
  if(!record(publication)||(publication.stage!=="private"&&publication.stage!=="programme"&&publication.stage!=="fixtures")||
    !list(publication.windows,MAX_DAYS*64))return null;
  const windows:ProgrammeWindow[]=[];
  for(const w of publication.windows){
    if(!record(w)||!id(w.division)||!date(w.date)||!time(w.start)||!time(w.end)||w.end<=w.start)return null;
    windows.push({division:w.division,date:w.date,start:w.start,end:w.end});
  }
  if(!unique(windows.map(w=>w.division+":"+w.date)))return null;
  return {plans,publication:{stage:publication.stage,windows}};
}

export function drawForPlan(plan:Plan,divisions:readonly ScheduleDivision[]) {
  const matches:DrawMatch[]=[], skipped:string[]=[];
  for(const d of divisions){
    if(!supported(d)){skipped.push(d.name);continue;}
    const rule=plan.rules.find(r=>r.division===d.id)??{...defaultRule(d),...plan.timing};
    for(const m of circleDraw(rule.size))matches.push({id:d.id+":"+rule.size+"-"+m.id,division:d.id,name:d.name,round:m.round,a:m.a+1,b:m.b+1,minutes:rule.minutes,rule});
  }
  return {matches,skipped};
}

const dayClock=(d:string)=>Date.parse(d+"T00:00:00Z")/60000;
const overlap=(a:number,al:number,b:number,bl:number)=>a<b+bl&&b<a+al;
const resource=(date:string,court:string)=>date+":"+court;
const shares=(a:DrawMatch,b:DrawMatch)=>a.division===b.division&&[a.a,a.b].some(p=>p===b.a||p===b.b);
const allowed=(rule:Rule,day:string)=>!rule.days.length||rule.days.includes(day);
function windowFor(plan:Plan,date:string,court:string){
  return plan.windows.find(w=>w.date===date&&w.court===court);
}
export function bookingIssue(plan:Plan,booking:Booking,matches:DrawMatch[]):string|null {
  const w=windowFor(plan,booking.date,booking.court);
  if(!w||booking.start<w.start||booking.start+booking.minutes>w.end)return "Outside open court hours.";
  if(plan.bookings.some(b=>b.id!==booking.id&&b.date===booking.date&&b.court===booking.court&&overlap(b.start,b.minutes,booking.start,booking.minutes)))return "Overlaps another reservation.";
  if(plan.placements.some(p=>{
    const m=matches.find(m=>m.id===p.match);
    return m&&p.date===booking.date&&p.court===booking.court&&overlap(p.start,m.minutes,booking.start,booking.minutes);
  }))return "Overlaps a scheduled match.";
  return null;
}
export function placementIssue(plan:Plan,match:DrawMatch|undefined,placement:Placement,matches:DrawMatch[]):string|null {
  if(!match)return "This fixture no longer exists. Remove it or restore the division and field size.";
  const w=windowFor(plan,placement.date,placement.court);
  if(!w||placement.start<w.start||placement.start+match.minutes>w.end)return "Outside open court hours.";
  if(!allowed(match.rule,placement.date)||placement.start<match.rule.start||placement.start+match.minutes>match.rule.end)return "Outside the division’s required window.";
  if(plan.bookings.some(b=>b.court===placement.court&&b.date===placement.date&&overlap(b.start,b.minutes,placement.start,match.minutes)))return "Overlaps a court reservation.";
  const byId=new Map(matches.map(m=>[m.id,m]));
  const start=dayClock(placement.date)+placement.start;
  for(const other of plan.placements){
    if(other.match===match.id)continue;
    const m=byId.get(other.match);
    if(!m)continue;
    if(placement.date===other.date&&placement.court===other.court&&overlap(placement.start,match.minutes,other.start,m.minutes))return "Court is already booked.";
    if(match.division===m.division&&!match.rule.split&&other.date!==placement.date)return "This division must finish on one day.";
    if(!shares(match,m))continue;
    const otherTime=dayClock(other.date)+other.start;
    if((m.round<match.round&&otherTime+m.minutes+match.rule.rest>start)||(m.round>match.round&&start+match.minutes+match.rule.rest>otherTime))
      return "Breaks the pair’s round order or minimum rest.";
  }
  return null;
}

export function placementOptions(plan:Plan,match:DrawMatch,matches:DrawMatch[],target:{date:string;court?:string;start:number;end?:number},limit=3):Placement[]{
  const current=plan.placements.find(p=>p.match===match.id);
  const windows=plan.windows.filter(w=>w.date===target.date&&(!target.court||w.court===target.court));
  const choices=windows.flatMap(w=>{
    const start=Math.max(w.start,match.rule.start,target.end===undefined?0:target.start);
    const end=Math.min(w.end,match.rule.end,target.end??1440);
    return bandStarts(start,end).map(start=>({match:match.id,date:target.date,court:w.court,start,pinned:true}));
  }).sort((a,b)=>Math.abs(target.start-a.start)-Math.abs(target.start-b.start));
  const found:Placement[]=[];
  for(const at of choices){
    if(current&&at.date===current.date&&at.court===current.court&&at.start===current.start)continue;
    if(!placementIssue(plan,match,at,matches))found.push(at);
    if(found.length>=limit)break;
  }
  return found;
}

type Busy={start:number;end:number};
function fit(plan:Plan,group:DrawMatch[],placed:Placement[],pinned:Map<string,Placement>,byId:Map<string,DrawMatch>,days:string[]) {
  const result=[...placed];
  const occupied=new Map<string,Busy[]>();
  const local:Placement[]=placed.filter(p=>byId.get(p.match)?.division===group[0].division);
  function occupy(date:string,court:string,start:number,minutes:number){
    const key=resource(date,court), blocks=occupied.get(key)??[];
    blocks.push({start,end:start+minutes});blocks.sort((a,b)=>a.start-b.start);occupied.set(key,blocks);
  }
  for(const r of plan.bookings)occupy(r.date,r.court,r.start,r.minutes);
  for(const p of placed){const m=byId.get(p.match);if(m)occupy(p.date,p.court,p.start,m.minutes);}
  const windows=plan.windows.filter(w=>days.includes(w.date));
  const preferred=group[0].rule.preferred;
  windows.sort((a,b)=>Number(b.date===preferred)-Number(a.date===preferred)||a.date.localeCompare(b.date)||a.start-b.start||a.court.localeCompare(b.court));
  for(const m of group){
    if(pinned.has(m.id))continue;
    let earliest=-Infinity,latest=Infinity;
    for(const p of local){
      const prior=byId.get(p.match)!;
      if(!shares(m,prior))continue;
      const begin=dayClock(p.date)+p.start;
      if(prior.round<m.round)earliest=Math.max(earliest,begin+prior.minutes+m.rule.rest);
      if(prior.round>m.round)latest=Math.min(latest,begin-m.minutes-m.rule.rest);
    }
    let best:Placement|undefined;
    for(const w of windows){
      const day=dayClock(w.date);
      let start=Math.ceil(Math.max(w.start,m.rule.start,earliest-day)/5)*5;
      const end=Math.min(w.end,m.rule.end,latest-day+m.minutes);
      for(const busy of occupied.get(resource(w.date,w.court))??[]){
        if(busy.end<=start)continue;
        if(busy.start>=start+m.minutes)break;
        start=Math.ceil(busy.end/5)*5;
      }
      if(start+m.minutes>end)continue;
      if(!best || (w.date===preferred && best.date!==preferred) ||
        ((w.date===preferred)===(best.date===preferred)&&day+start<dayClock(best.date)+best.start))
        best={match:m.id,date:w.date,court:w.court,start,pinned:false};
    }
    if(best){result.push(best);local.push(best);occupy(best.date,best.court,best.start,m.minutes);}
  }
  return result;
}

export function generatePlan(plan:Plan,matches:DrawMatch[]):Placement[] {
  const pins=plan.placements.filter(p=>p.pinned);
  if(matches.length+pins.filter(p=>!matches.some(m=>m.id===p.match)).length>MAX_MATCHES)return plan.placements;
  const pinned=new Map(pins.map(p=>[p.match,p]));
  const byId=new Map(matches.map(m=>[m.id,m]));
  const byDivision=new Map<string,DrawMatch[]>();
  for(const m of matches){const group=byDivision.get(m.division)??[];group.push(m);byDivision.set(m.division,group);}
  const groups=[...byDivision.values()].sort((a,b)=>(a[0].rule.days.length||plan.days.length)-(b[0].rule.days.length||plan.days.length)||
    (a[0].rule.end-a[0].rule.start)-(b[0].rule.end-b[0].rule.start)||b.length-a.length||a[0].division.localeCompare(b[0].division));
  let result=pins;
  for(const group of groups){
    const rule=group[0].rule;
    const pinDays=[...new Set(pins.filter(p=>byId.get(p.match)?.division===rule.division).map(p=>p.date))];
    const days=plan.days.filter(d=>allowed(rule,d)).sort((a,b)=>Number(b===rule.preferred)-Number(a===rule.preferred)||a.localeCompare(b));
    if(rule.split){result=fit(plan,group,result,pinned,byId,days);continue;}
    if(pinDays.length>1)continue;
    // Try each day before choosing the first full fit or the fullest partial fit.
    let best=result;
    for(const day of pinDays.length?days.filter(d=>d===pinDays[0]):days){
      const trial=fit(plan,group,result,pinned,byId,[day]);
      if(trial.length>best.length)best=trial;
      if(trial.length-result.length===group.filter(m=>!pinned.has(m.id)).length)break;
    }
    result=best;
  }
  return result;
}
