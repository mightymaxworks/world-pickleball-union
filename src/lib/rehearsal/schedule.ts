import { bandStarts } from "../scheduling/move-input.ts";
import { dependencies, gameLines, playersOnLine, possibleEntries, resolve, slotId, type Draw, type Result } from "./draw.ts";
import { courtHours, type Fixture, type Settings } from "./fixture.ts";

export const step=5;
const dayMinutes=1440;
export type Slot={id:string;game:string;line:number;day:number;court:number;start:number;minutes:number;pinned:boolean;rest?:number};
export type Schedule={slots:Map<string,Slot>;unplaced:{id:string;game:string;reason:string}[]};
export type Conflict={a:Slot;b:Slot;player:number;kind:"confirmed"|"possible";rest:boolean};
export const absolute=(s:{day:number;start:number})=>s.day*dayMinutes+s.start;
export const clock=(m:number)=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
export const minute=(s:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
export const dayLabel=(s:string)=>new Intl.DateTimeFormat("en-GB",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(s+"T00:00:00Z"));
const begins=(s:Slot)=>absolute(s);
const ends=(s:Slot)=>absolute(s)+s.minutes;

export function timingIssue(s:Slot,settings:Settings,days:number,requiredDay?:number,division?:string):string|null {
  if(!Number.isInteger(s.day)||s.day<0||s.day>=days)return "Choose a tournament day.";
  if(!Number.isInteger(s.court)||s.court<1||s.court>settings.courtCount)return "That court is not in use.";
  if(requiredDay!==undefined&&requiredDay!==s.day)return "This division must play on its required day.";
  if(!Number.isInteger(s.start)||s.start%step!==0)return "Choose a start time on a five-minute mark.";
  const hours=courtHours(settings,s.day,s.court),rule=division?settings.divisionWindows?.[division]:undefined;
  if(!hours||s.start<hours.start||s.start+s.minutes>hours.end)return "The match would be outside this court’s hours.";
  if(rule&&(rule.days.length&&!rule.days.includes(s.day)||s.start<rule.start||s.start+s.minutes>rule.end))return "The match would be outside the division’s allowed hours.";
  const block=settings.blocks.find(b=>b.court===s.court&&b.day===s.day&&s.start<b.end&&s.start+s.minutes>b.start);
  return block?"That court is reserved for "+block.name+".":null;
}
function memberIndex(draw:Draw,results:Map<string,Result>) {
  const members=new Map<string,number[]>();
  for(const g of draw.games) {
    const a=resolve(draw,g.a,results),b=resolve(draw,g.b,results);
    for(let line=0;line<gameLines(g);line++)members.set(slotId(g,line),[...(a?playersOnLine(a,line,g.team):[]),...(b?playersOnLine(b,line,g.team):[])]);
  }
  return members;
}
class Calendar {
  private courts=new Map<number,Uint16Array>();
  private players=new Map<number,Uint16Array>();
  private playerMatches=new Map<number,Uint16Array>();
  private days:number;
  private rest:number;
  constructor(days:number,rest:number,settings:Settings) {
    this.days=days;this.rest=rest;
    for(const b of settings.blocks) {
      if(b.day<0||b.day>=days||b.court>settings.courtCount)continue;
      this.mark(this.courts,b.court,b.day*dayMinutes+b.start,b.day*dayMinutes+b.end,1);
    }
  }
  private mark(map:Map<number,Uint16Array>,id:number,a:number,b:number,amount:number) {
    let grid=map.get(id);
    if(!grid) {grid=new Uint16Array(this.days*dayMinutes/step);map.set(id,grid);}
    for(let n=Math.max(0,Math.floor(a/step));n<Math.min(grid.length,Math.ceil(b/step));n++)grid[n]+=amount;
  }
  add(s:Slot,members:number[],amount=1) {
    this.mark(this.courts,s.court,begins(s),ends(s),amount);
    for(const p of new Set(members)){
      const rest=s.rest??this.rest;
      this.mark(this.players,p,begins(s)-rest,ends(s)+rest,amount);
      this.mark(this.playerMatches,p,begins(s),ends(s),amount);
    }
  }
  private busyUntil(grid:Uint16Array|undefined,start:number,end:number) {
    if(!grid)return start;
    const to=Math.ceil(end/step);
    for(let i=Math.floor(start/step);i<to;i++)if(grid[i]) {
      while(i<grid.length&&grid[i])i++;
      return i*step;
    }
    return start;
  }
  free(court:number,start:number,end:number,people:number[],rest=this.rest) {
    let jump=this.busyUntil(this.courts.get(court),start,end);
    for(const p of people)jump=Math.max(jump,this.busyUntil(this.players.get(p),start,end),this.busyUntil(this.playerMatches.get(p),start-rest,end+rest)+rest);
    return jump;
  }
  conflict(slot:Slot,people:number[]) {
    if(this.busyUntil(this.courts.get(slot.court),begins(slot),ends(slot))>begins(slot))return "That court is busy at this time.";
    if(this.free(slot.court,begins(slot),ends(slot),people,slot.rest)>begins(slot))return "A player in this run has another match or needs more rest.";
    return null;
  }
}

export function allocate(fixture:Fixture,draw:Draw,projected:Map<string,Result>,settings=fixture.settings,
  prior?:Schedule,changedDivision?:string):Schedule {
  const slots=new Map<string,Slot>(),unplaced:Schedule["unplaced"]=[];
  const calendar=new Calendar(fixture.days.length,settings.rest,settings);
  const members=memberIndex(draw,projected), finish=new Map<string,{end:number;rest:number}>(), divisionDay=new Map<string,number>();
  const pinned=new Map<string,Slot>(), wanted=new Map<string,Slot>();
  const candidates:Slot[]=[], reservedPins=new Set<string>();
  const divMap=new Map(draw.divisions.map(d=>[d.id,d]));
  // Reserve locked times first. Leave an invalid lock in place and report it
  // rather than silently reopening a court or moving that match.
  for(let s of prior?.slots.values()??[]) {
    const match=draw.byId.get(s.game);
    if(!match||match.division===changedDivision)continue;
    const rule=settings.divisionWindows?.[match.division];
    const duration=(rule?.minutes??settings.minutes)+(settings.extraMinutes?.[s.id]??0);
    s={...s,minutes:duration,...(rule?{rest:rule.rest}:{})};
    if(!s.pinned){
      if(changedDivision)candidates.push(s);
      continue;
    }
    pinned.set(s.id,s);
    if(s.day>=0&&s.day<fixture.days.length&&s.court>0&&s.court<=settings.courtCount&&s.start>=0&&s.start<dayMinutes){
      calendar.add(s,members.get(s.id)??[]);reservedPins.add(s.id);
    }
    if(!timingIssue(s,settings,fixture.days.length,divMap.get(match.division)?.requiredDay,match.division)
      &&rule&&!rule.split&&!divisionDay.has(match.division))divisionDay.set(match.division,s.day);
  }
  for(const s of candidates) {
    const people=members.get(s.id)??[];
    const required=divMap.get(draw.byId.get(s.game)!.division)?.requiredDay;
    if(!timingIssue(s,settings,fixture.days.length,required,draw.byId.get(s.game)!.division)&&!calendar.conflict(s,people)){
      wanted.set(s.id,s);calendar.add(s,people);
    }
  }
  const sorted=[...draw.games].sort((a,b)=>Number(divMap.get(b.division)?.requiredDay!==undefined)-Number(divMap.get(a.division)?.requiredDay!==undefined));
  for(const g of sorted){
    const div=divMap.get(g.division)!;
    const rule=settings.divisionWindows?.[g.division],rest=rule?.rest??settings.rest;
    const dep=dependencies(draw,g);
    const earliest=Math.max(0,...dep.map(p=>{const t=finish.get(p);return t?t.end+Math.max(rest,t.rest):Infinity;}));
    const lines:Slot[]=[], unplacedBefore=unplaced.length;
    for(let i=0;i<gameLines(g);i++){
      const id=slotId(g,i),held=pinned.get(id),preferred=wanted.get(id),people=members.get(id)??[];
      if(preferred)calendar.add(preferred,people,-1);
      let result:Slot|undefined;
      const fixed=div.requiredDay??(rule&&!rule.split?divisionDay.get(g.division):undefined);
      const allowedDays=(fixed!==undefined?[fixed]:rule?.days.length?[...rule.days]:fixture.days.map((_,n)=>n)).sort((a,b)=>Number(b===rule?.preferred)-Number(a===rule?.preferred)||a-b);
      const minutes=(rule?.minutes??settings.minutes)+(settings.extraMinutes?.[id]??0);
      if(held) {
        result=held;
        let issue=timingIssue(result,settings,fixture.days.length,div.requiredDay,g.division);
        if(!issue&&reservedPins.has(held.id)){
          calendar.add(held,people,-1);
          issue=calendar.conflict(held,people);
          calendar.add(held,people);
        }
        issue??=fixed!==undefined&&held.day!==fixed?"This division is set to play on one day.":null;
        issue??=earliest>begins(held)?"A kept time is earlier than a match it depends on.":null;
        if(issue)unplaced.push({id,game:g.id,reason:issue});
      } else if(preferred&&allowedDays.includes(preferred.day)&&earliest<=begins(preferred)&&!calendar.conflict(preferred,people)) {
        result=preferred;
      } else if(Number.isFinite(earliest)) {
        outer:for(const day of allowedDays) {
          const midnight=day*dayMinutes;
          let at=Math.ceil(Math.max(settings.opening,rule?.start??0,earliest-midnight)/step)*step;
          for(;at+minutes<=Math.min(settings.closing,rule?.end??1440);){
            let next=Infinity;
            for(let court=1;court<=settings.courtCount;court++) {
              const hours=courtHours(settings,day,court);
              if(!hours||at+minutes>hours.end)continue;
              if(at<hours.start){next=Math.min(next,Math.ceil(hours.start/step)*step);continue;}
              const time=midnight+at, free=calendar.free(court,time,time+minutes,people,rest);
              if(free===time){result={id,game:g.id,line:i,day,court,start:at,minutes,pinned:false,...(rule?{rest}:{})};break outer;}
              next=Math.min(next,free-midnight);
            }
            at=Math.max(at+step,next);
          }
        }
      }
      if(result){
        if(!held)calendar.add(result,people);
        slots.set(id,result);lines.push(result);
        if(rule&&!rule.split&&!divisionDay.has(g.division))divisionDay.set(g.division,result.day);
      } else unplaced.push({id,game:g.id,reason:Number.isFinite(earliest)?"No court time met the court hours and player rest rules.":"An earlier match in this draw has no time yet."});
    }
    if(lines.length===gameLines(g)&&unplacedBefore===unplaced.length)finish.set(g.id,{end:Math.max(...lines.map(ends)),rest});
  }
  return {slots,unplaced};
}

export function scanConflicts(draw:Draw,schedule:Schedule,visible:Map<string,Result>,rest:number):Conflict[] {
  const slots=[...schedule.slots.values()].sort((a,b)=>begins(a)-begins(b)), possible=possibleEntries(draw,visible);
  const data=slots.map(s=>{
    const m=draw.byId.get(s.game)!;
    const a=resolve(draw,m.a,visible),b=resolve(draw,m.b,visible);
    if(m.onlyIfBWon){const f=visible.get(m.onlyIfBWon);if(f&&f.winner.id!==f.b.id)return {m,known:new Set<number>(),all:new Set<number>()};}
    const tentativeReset=Boolean(m.onlyIfBWon&&!visible.has(m.onlyIfBWon));
    const ids=(a?:ReturnType<typeof resolve>,b?:ReturnType<typeof resolve>)=>[...(a?playersOnLine(a,s.line,m.team):[]),...(b?playersOnLine(b,s.line,m.team):[])];
    return {m,known:new Set(tentativeReset?[]:ids(a,b)),
      all:new Set([...possible(m.a),...possible(m.b)].flatMap(e=>playersOnLine(e,s.line,m.team)))};
  });
  const out:Conflict[]=[],maxRest=slots.reduce((max,s)=>Math.max(max,s.rest??rest),rest);
  for(let i=0;i<slots.length;i++){
    const a=slots[i],x=data[i];
    for(let j=i+1;j<slots.length&&begins(slots[j])<ends(a)+maxRest;j++){
      const b=slots[j],y=data[j];
      if(begins(b)>=ends(a)+Math.max(a.rest??rest,b.rest??rest))continue;
      let player=[...x.known].find(p=>y.known.has(p));
      const known=player!==undefined;
      if(!known&&x.m.division!==y.m.division) {
        const [small,big]=x.all.size<y.all.size?[x.all,y.all]:[y.all,x.all];
        for(const p of small)if(big.has(p)){player=p;break;}
      }
      if(player!==undefined)out.push({a,b,player,kind:known?"confirmed":"possible",rest:begins(b)>=ends(a)});
    }
  }
  return out;
}

export type Target={day:number;court?:number;start:number};
function moveChecker(fixture:Fixture,draw:Draw,schedule:Schedule,settings:Settings,projected:Map<string,Result>,keep:string[]) {
  const ids=new Set(keep);
  const sources=[...ids].map(k=>schedule.slots.get(k)).filter((s):s is Slot=>!!s).sort((a,b)=>begins(a)-begins(b));
  if(!sources.length||sources.length!==keep.length)return null;
  const calendar=new Calendar(fixture.days.length,settings.rest,settings),players=memberIndex(draw,projected);
  const divs=new Map(draw.divisions.map(d=>[d.id,d])),affected=new Set(sources.map(s=>s.game));
  for(const s of schedule.slots.values())if(!ids.has(s.id))calendar.add(s,players.get(s.id)??[]);
  const deps=draw.games.map(g=>({g,dep:dependencies(draw,g)})).filter(({g,dep})=>affected.has(g.id)||dep.some(d=>affected.has(d)));
  return function check(target:Target):{changed:Slot[]}|{error:string} {
    const delta=target.day*dayMinutes+target.start-begins(sources[0]);
    const changed=sources.map(s=>{
      const n=begins(s)+delta;
      return {...s,day:Math.floor(n/dayMinutes),start:(n%dayMinutes+dayMinutes)%dayMinutes,court:target.court??s.court,pinned:true};
    });
    const map=new Map(changed.map(s=>[s.id,s]));
    const get=(id:string)=>map.get(id)??schedule.slots.get(id);
    for(const {g,dep} of deps) {
      for(let i=0;i<gameLines(g);i++){
        const s=get(slotId(g,i));if(!s)continue;
        for(const d of dep) {
          const parent=draw.byId.get(d)!;
          for(let j=0;j<gameLines(parent);j++){
            const p=get(slotId(parent,j));
            if(!p||ends(p)+Math.max(p.rest??settings.rest,s.rest??settings.rest)>begins(s))return {error:"An earlier match in the draw must finish, with time for rest, before the next one starts."};
          }
        }
      }
    }
    const marked:Slot[]=[];
    try{
      for(const s of changed){
        const game=draw.byId.get(s.game)!;
        const rule=settings.divisionWindows?.[game.division];
        const splitIssue=rule&&!rule.split&&[...schedule.slots.values()].some(old=>old.id!==s.id&&draw.byId.get(old.game)?.division===game.division&&(map.get(old.id)??old).day!==s.day)?"This division must stay on one day.":null;
        const issue=timingIssue(s,settings,fixture.days.length,divs.get(game.division)?.requiredDay,game.division)??splitIssue??calendar.conflict(s,players.get(s.id)??[]);
        if(issue)return {error:`Match ${game.number}: ${issue}`};
        calendar.add(s,players.get(s.id)??[]);marked.push(s);
      }
      return {changed};
    }finally{
      for(const s of marked)calendar.add(s,players.get(s.id)??[],-1);
    }
  };
}

export function moveSlots(fixture:Fixture,draw:Draw,schedule:Schedule,settings:Settings,projected:Map<string,Result>,
  ids:string[],target:Target):{schedule:Schedule;changed:Slot[]}|{error:string} {
  const check=moveChecker(fixture,draw,schedule,settings,projected,ids);
  if(!check)return {error:"Give those matches times before moving them together."};
  const result=check(target);
  if("error" in result)return result;
  const slots=new Map(schedule.slots),moved=new Set(ids);
  for(const s of result.changed)slots.set(s.id,s);
  return {...result,schedule:{slots,unplaced:schedule.unplaced.filter(x=>!moved.has(x.id))}};
}
export function courtDropTarget(fixture:Fixture,draw:Draw,schedule:Schedule,settings:Settings,projected:Map<string,Result>,
  id:string,target:{day:number;court:number;start:number},end:number):Target|null {
  const original=schedule.slots.get(id),check=moveChecker(fixture,draw,schedule,settings,projected,[id]);
  if(!check||!original)return null;
  for(const start of bandStarts(target.start,end,step)){
    if(original.day===target.day&&original.court===target.court&&original.start===start)continue;
    const at={...target,start};
    if("changed" in check(at))return at;
  }
  return null;
}

export function suggestTimes(fixture:Fixture,draw:Draw,schedule:Schedule,settings:Settings,projected:Map<string,Result>,
  ids:string[],near:Target,maxChecks=Infinity):Target[] {
  const check=moveChecker(fixture,draw,schedule,settings,projected,ids);
  if(!check)return [];
  const found:Target[]=[];let checked=0;
  const original=ids.map(id=>schedule.slots.get(id)!).sort((a,b)=>begins(a)-begins(b))[0];
  const courts=ids.length===1?[...(near.court?[near.court]:[]),...Array.from({length:settings.courtCount},(_,i)=>i+1).filter(c=>c!==near.court)]:[near.court];
  const days=fixture.days.map((_,i)=>i).sort((a,b)=>Math.abs(a-near.day)-Math.abs(b-near.day));
  for(const day of days) {
    const times=Array.from({length:Math.floor((settings.closing-settings.opening)/step)},(_,i)=>i*step+settings.opening)
      .sort((a,b)=>Math.abs(a-near.start)-Math.abs(b-near.start));
    for(const start of times)for(const court of courts) {
      if(day===near.day&&start===near.start&&court===near.court||day===original.day&&start===original.start&&(court===undefined||court===original.court))continue;
      if(checked++>=maxChecks)return found;
      const target={day,court,start};
      if("changed" in check(target)){
        found.push(target);
        if(found.length>=3)return found;
      }
    }
  }
  return found;
}

export function makeRoom(fixture:Fixture,draw:Draw,schedule:Schedule,settings:Settings,projected:Map<string,Result>,played:Set<string>,ids:string[],target:Target):Schedule|null {
  const selected=new Set(ids);
  const sources=ids.map(id=>schedule.slots.get(id)).filter((s):s is Slot=>!!s).sort((a,b)=>begins(a)-begins(b));
  if(!sources.length||sources.length!==ids.length||sources.some(s=>played.has(s.game)))return null;
  const start=target.day*dayMinutes+target.start,delta=start-begins(sources[0]);
  const extra=new Map(sources.map(s=>{
    const n=begins(s)+delta;
    return [s.id,{...s,day:Math.floor(n/dayMinutes),start:(n%dayMinutes+dayMinutes)%dayMinutes,court:target.court??s.court,pinned:true}] as const;
  }));
  const old=new Map([...schedule.slots.values()].map(s=>[s.id,extra.get(s.id)??(played.has(s.game)?{...s,pinned:true}:s)]));
  const next=allocate(fixture,draw,projected,settings,{...schedule,slots:old},"__preserve_other_times");
  const existing=new Set(schedule.unplaced.map(u=>u.id));
  if(next.unplaced.some(u=>selected.has(u.id)||!existing.has(u.id)))return null;
  return next;
}
