import type { EventDraft, EventRecord } from "../events/model.ts";
import { isCalendarDate } from "../events/competition.ts";
import { MAX_DAYS, type Plan } from "../scheduling/planner.ts";
import { draftFixture, type ConfirmedRoster } from "./draft.ts";
import { gameLines, makeDraw, playDraw } from "./draw.ts";
import { allocate, type Slot } from "./schedule.ts";

type Block={date:string;start:number;end:number;matches:number};
export type Forecast={
  plan:Plan; fit:boolean; unplaced:number; matches:number; entries:number; confirmedPlayers?:number;
  days:Block[]; divisions:{id:string;name:string;times:Block[];unplaced:number;minutes:number;rest:number}[];
  addedDays:string[];
};

export function extendForecastDays(plan:Plan,limit=MAX_DAYS):Plan {
  const last=plan.days.at(-1);
  const source=[...plan.days].reverse().find(day=>plan.windows.some(w=>w.date===day));
  if(!last||!source)return plan;
  const days=[...plan.days],windows=[...plan.windows];
  while(days.length<limit){
    const next=new Date(Date.parse(days.at(-1)+"T00:00:00Z")+86_400_000).toISOString().slice(0,10);
    if(!isCalendarDate(next))break;
    days.push(next);
    for(const w of plan.windows)if(w.date===source)windows.push({...w,date:next});
  }
  return {...plan,days,windows};
}

export function forecastEvent(draft:EventDraft,base:Plan,timing:NonNullable<Plan["timing"]>,counts:Record<string,number>,
  overlap:boolean,roster?:ConfirmedRoster,useDivisionTiming=true):Forecast {
  if(!isCalendarDate(draft.date))throw new Error("Set the event date first.");
  if(base.days[0]!==draft.date)throw new Error("Make the first schedule day match the event date.");
  const full=extendForecastDays(base);
  const event={draft:{...draft,venue:draft.venue||"Planning venue"}} as EventRecord;
  const fixture=draftFixture({event,plan:full,book:{plans:[full]},revision:0},timing,counts,roster,overlap,useDivisionTiming);
  const blocked=fixture.divisions.filter(d=>d.poolPlan?.issue);
  if(blocked.length)throw new Error("The knockout format for "+blocked.map(d=>d.name).join(", ")+" needs a valid draw. Try Round Robin for a single pool, or adjust the expected field.");
  const draw=makeDraw(fixture.divisions),results=playDraw(draw,null);
  if(!draw.games.length)throw new Error("There are no matches to estimate yet.");
  const matches=draw.games.reduce((n,g)=>n+gameLines(g),0);
  const minutes=draw.games.reduce((n,g)=>n+gameLines(g)*(fixture.settings.divisionWindows?.[g.division]?.minutes??timing.minutes),0);
  const first=Math.max(1,...(Object.values(fixture.settings.divisionWindows??{}).map(r=>r.days.length?Math.min(...r.days)+1:1)));
  let used=full.days.length,schedule:ReturnType<typeof allocate>|undefined;
  for(let n=first;n<=full.days.length;n++){
    const days=fixture.days.slice(0,n),windows=fixture.settings.windows!.filter(w=>w.day<n);
    // If all court minutes before this horizon are already insufficient, skip the simulation.
    if(n<full.days.length&&windows.reduce((total,w)=>total+w.end-w.start,0)<minutes)continue;
    const divisionWindows=Object.fromEntries(Object.entries(fixture.settings.divisionWindows??{}).map(([id,r])=>[id,{
      ...r,days:r.days.filter(d=>d<n),preferred:r.preferred!==undefined&&r.preferred<n?r.preferred:undefined,
    }]));
    const model={...fixture,days,settings:{...fixture.settings,windows,divisionWindows}};
    schedule=allocate(model,draw,results);used=n;
    if(!schedule.unplaced.length)break;
  }
  if(!schedule)throw new Error("No court days could be checked.");
  const days=full.days.slice(0,used);
  const byDay=new Map<number,Block>(), byDivision=new Map<string,Map<number,Block>>();
  function put(rows:Map<number,Block>,slot:Slot){
    const old=rows.get(slot.day), end=slot.start+slot.minutes;
    rows.set(slot.day,{date:days[slot.day],start:Math.min(old?.start??slot.start,slot.start),end:Math.max(old?.end??end,end),matches:(old?.matches??0)+1});
  }
  for(const slot of schedule.slots.values()){
    put(byDay,slot);
    const id=draw.byId.get(slot.game)!.division, times=byDivision.get(id)??new Map<number,Block>();
    put(times,slot);byDivision.set(id,times);
  }
  const byDate=(items:Iterable<Block>)=>[...items].sort((a,b)=>a.date.localeCompare(b.date));
  const suggested={...base,days:full.days.filter((day,n)=>n<used||base.days.includes(day)),
    windows:full.windows.filter(w=>days.includes(w.date)||base.days.includes(w.date)),timing};
  return {plan:suggested,fit:!schedule.unplaced.length,unplaced:schedule.unplaced.length,matches,
    entries:fixture.divisions.reduce((n,d)=>n+d.entries.length,0),confirmedPlayers:roster?fixture.participants:undefined,
    days:byDate(byDay.values()),addedDays: days.filter(d=>!base.days.includes(d)),
    divisions:fixture.divisions.map(d=>({id:d.id,name:d.name,minutes:fixture.settings.divisionWindows?.[d.id]?.minutes??timing.minutes,rest:fixture.settings.divisionWindows?.[d.id]?.rest??timing.rest,times:byDate(byDivision.get(d.id)?.values()??[]),
      unplaced:schedule!.unplaced.filter(u=>draw.byId.get(u.game)?.division===d.id).length}))};
}
