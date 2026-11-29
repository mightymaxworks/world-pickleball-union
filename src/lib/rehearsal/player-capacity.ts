import { gameLines, isActive, playersOnLine, possibleEntries, resolve, slotId, type Draw, type Result } from "./draw.ts";
import { courtHours, type Fixture, type Settings } from "./fixture.ts";
import { absolute, type Schedule } from "./schedule.ts";

type EntryLoad={division:string;minutes:number;matches:number;missing:number;possibleMissing:number;reserve:boolean;blocked:boolean};
export type PairIssue={a:string;b:string;type:"scheduled"|"possible";overlap:boolean};
export type PlayerLoad={id:number;events:EntryLoad[];fits:string[];room:string[];issues:PairIssue[];exact:boolean};
export type PlayerCapacity={players:PlayerLoad[];fitsAll:number;needsAttention:number;multiple:number;
  openMinutes:number;matchMinutes:number;bookedMinutes:number};

function maxCompatible(ids:string[],edges:PairIssue[],budget=3500) {
  const edgesBy=new Map(ids.map(id=>[id,new Set<string>()]));
  for(const {a,b} of edges)if(edgesBy.has(a)&&edgesBy.has(b)&&a!==b){edgesBy.get(a)!.add(b);edgesBy.get(b)!.add(a);}
  let best:string[]=[],left=budget,exact=true;
  function choose(todo:string[],take:string[]){
    if(todo.length+take.length<=best.length)return;
    if(--left<0){exact=false;return;}
    const sizes=todo.map(id=>todo.reduce((n,b)=>n+Number(edgesBy.get(id)!.has(b)),0));
    const degree=Math.max(0,...sizes);
    if(degree===0){best=[...take,...todo];return;}
    if(take.length>best.length)best=take;
    const i=sizes.indexOf(degree),candidate=todo[i],rest=todo.filter(id=>id!==candidate);
    choose(rest.filter(id=>!edgesBy.get(candidate)!.has(id)),[...take,candidate]);
    choose(rest,take);
  }
  // A consistent combination remains valid even if the search budget runs out.
  const byFewest=[...ids].sort((a,b)=>edgesBy.get(a)!.size-edgesBy.get(b)!.size);
  for(const id of byFewest)if(best.every(other=>!edgesBy.get(id)!.has(other)))best.push(id);
  choose(ids,[]);
  return {best,exact};
}

function courtMinutes(fixture:Fixture,settings:Settings) {
  let bookedMinutes=0,open=0;
  for(let day=0;day<fixture.days.length;day++)for(let court=1;court<=settings.courtCount;court++){
    const window=courtHours(settings,day,court);
    if(!window)continue;
    open+=window.end-window.start;
    const blocks=settings.blocks.filter(b=>b.day===day&&b.court===court).map(b=>({start:Math.max(window.start,b.start),end:Math.min(window.end,b.end)}))
      .filter(b=>b.start<b.end).sort((a,b)=>a.start-b.start);
    let until=window.start;
    for(const b of blocks){bookedMinutes+=Math.max(0,b.end-Math.max(until,b.start));until=Math.max(until,b.end);}
  }
  return {openMinutes:open-bookedMinutes,bookedMinutes};
}
type Visit={division:string;start:number;end:number;rest:number;projected:boolean;known:boolean};

/**
 * Calculate compatibility against this plan, not an invented registration cap.
 * With unrevealed results, remember every person who could occupy each slot.
 * An individual can therefore have a risk even if another player in the
 * same match also has that risk.
 */
export function playerCapacity(fixture:Fixture,draw:Draw,schedule:Schedule,settings:Settings,visible:Map<string,Result>,projected:Map<string,Result>):PlayerCapacity {
  const loads=new Map<number,Map<string,EntryLoad>>(),visits=new Map<number,Visit[]>();
  const rank=new Map(draw.divisions.map((d,i)=>[d.id,i]));
  for(const d of draw.divisions)for(const e of d.entries)e.players.forEach((p,i)=>{
    const events=loads.get(p)??new Map();
    if(!events.has(d.id))events.set(d.id,{division:d.id,minutes:0,matches:0,missing:0,possibleMissing:0,reserve:d.unit==="teams"&&i>=6,blocked:false});
    loads.set(p,events);
  });
  const invalid=new Set(schedule.unplaced.map(x=>x.id)),candidates=possibleEntries(draw,visible);
  for(const g of draw.games){
    if(!isActive(g,visible)||visible.get(g.id)?.walkover)continue;
    const a=resolve(draw,g.a,projected),b=resolve(draw,g.b,projected),from=[...candidates(g.a),...candidates(g.b)];
    const knownA=resolve(draw,g.a,visible),knownB=resolve(draw,g.b,visible),known=[knownA,knownB].filter(x=>x!==undefined);
    const waitForReset=Boolean(g.onlyIfBWon&&!visible.has(g.onlyIfBWon));
    const projectedEntries=isActive(g,projected)&&!projected.get(g.id)?.walkover?[a,b].filter(x=>x!==undefined):[];
    for(let n=0;n<gameLines(g);n++){
      const id=slotId(g,n),slot=schedule.slots.get(id),usable=slot&&!invalid.has(id);
      const getPlayers=(entries:typeof from)=>new Set(entries.flatMap(e=>playersOnLine(e,n,g.team)));
      const maybe=getPlayers(from),assumed=getPlayers(projectedEntries),confirmed=waitForReset||projected.get(g.id)?.walkover?new Set<number>():getPlayers(known);
      for(const p of new Set([...maybe,...assumed])) {
        const load=loads.get(p)?.get(g.division);
        if(!load)continue;
        if(assumed.has(p)){
          load.matches++;
          if(usable)load.minutes+=slot.minutes;
          else load.missing++;
        }else if(!usable)load.possibleMissing++;
        if(usable) {
          const dates=visits.get(p)??[];
          dates.push({division:g.division,start:absolute(slot),end:absolute(slot)+slot.minutes,rest:slot.rest??settings.rest,projected:assumed.has(p),known:confirmed.has(p)});
          visits.set(p,dates);
        }
      }
    }
  }
  let fitsAll=0,needsAttention=0,multiple=0;
  const players:PlayerLoad[]=[];
  for(const [id,events] of loads){
    const timeline=(visits.get(id)??[]).sort((a,b)=>a.start-b.start);
    const pairs=new Map<string,PairIssue>(),maxRest=timeline.reduce((max,s)=>Math.max(max,s.rest),settings.rest);
    for(let i=0;i<timeline.length;i++) {
      const a=timeline[i];
      for(let j=i+1;j<timeline.length&&timeline[j].start<a.end+maxRest;j++){
        const b=timeline[j];
        if(b.start>=a.end+Math.max(a.rest,b.rest))continue;
        const scheduled=a.projected&&b.projected||a.known&&b.known;
        // Structural constraints handle progression within a division. Different
        // paths in the same draw are not necessarily simultaneous possibilities.
        if(a.division===b.division){if(scheduled)events.get(a.division)!.blocked=true;continue;}
        const [first,second]=(rank.get(a.division)??0)<(rank.get(b.division)??0)?[a.division,b.division]:[b.division,a.division];
        const key=first+"|"+second,old=pairs.get(key),overlap=b.start<a.end;
        const type=scheduled?"scheduled":"possible";
        if(!old||old.type!==type&&scheduled||old.type===type&&overlap&&!old.overlap)pairs.set(key,{a:first,b:second,type,overlap});
      }
    }
    const rows=[...events.values()], issues=[...pairs.values()];
    const ready=rows.filter(e=>!e.missing&&!e.blocked);
    const fits=maxCompatible(ready.map(e=>e.division),issues.filter(i=>i.type==="scheduled"));
    const room=maxCompatible(ready.filter(e=>!e.possibleMissing).map(e=>e.division),issues);
    if(rows.length>1)multiple++;
    if(fits.best.length===rows.length)fitsAll++;
    if(fits.best.length<rows.length||room.best.length<rows.length)needsAttention++;
    players.push({id,events:rows,fits:fits.best,room:room.best,issues,exact:fits.exact&&room.exact});
  }
  const matchMinutes=[...schedule.slots.values()].reduce((n,s)=>n+(invalid.has(s.id)?0:s.minutes),0);
  return {players,fitsAll,needsAttention,multiple,matchMinutes,...courtMinutes(fixture,settings)};
}
