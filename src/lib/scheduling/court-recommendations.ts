import {participantOverlap,unknownImported,isSourceMarker} from "./participant-overlap.ts";
import {timeText,type Plan} from "./planner.ts";

export type AdvisoryMatch={
  id:string;title:string;division:string;divisionName:string;day:string;court?:string;start?:number;minutes?:number;
  players:string[];checked:number;expected:number;rosterSize?:number;state:"upcoming"|"playing"|"finished";actualStart?:number;finished?:number;estimatedFinish?:number;
  fixed?:boolean;feeder?:string[];rest:number;
};
export type AdvisoryBoard={date:string;now:number;plan:Plan;matches:AdvisoryMatch[]};
type Timing={start:number;end:number};
type Gap={start:number;end:number};
type Change={id:string;title:string;division:string;before?:string;after?:string;beforeCourt?:string;afterCourt?:string;published?:string;state:AdvisoryMatch["state"]};
const NOTICE=10, LOOKAHEAD=30, TURNOVER=3;
const valid=(n:unknown):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=1440;
const abs=(day:string,m:number)=>Date.parse(day+"T00:00:00Z")/60000+m;
const display=(n:number|undefined)=>n===undefined?undefined:timeText(n);
const overlaps=(a:Gap,b:Gap)=>a.start<b.end&&b.start<a.end;

type RequestedMove={id:string;start:number;kind:"same-time"|"early"};

function prepareOpenCourt(board:AdvisoryBoard,requested?:RequestedMove){
  const {date,now,plan}=board;
  const day=board.matches.filter(m=>m.day===date);
  const windows=(id:string)=>plan.windows.filter(w=>w.date===date&&w.court===id);
  const reserved=(id:string)=>plan.bookings.filter(b=>b.date===date&&b.court===id).map(b=>({start:b.start,end:b.start+b.minutes}));
  const otherDay=board.matches.filter(m=>m.day!==date&&Math.abs(abs(m.day,0)-abs(date,0))<=1440);
  const playingEnd=(m:AdvisoryMatch)=>{
    if(!valid(m.actualStart))return;
    const end=m.estimatedFinish??(m.minutes?m.actualStart+m.minutes:undefined);
    return valid(end)&&end>now?end:undefined;
  };
  const uncertainty=day.filter(m=>m.state!=="finished"&&(!m.court||!valid(m.start)||!m.minutes||
    m.state==="playing"&&playingEnd(m)===undefined));
  const blocked=(id:string)=>uncertainty.some(m=>m.court===id||!m.court&&m.state==="playing");
  const knownUpcoming=day.filter(m=>m.state==="upcoming"&&m.court&&valid(m.start)&&m.minutes);
  const peers=new Map(day.map(m=>[m.id,day.filter(n=>n.id!==m.id&&participantOverlap(m.players,n.players))]));
  const ordered=(a:AdvisoryMatch,b:AdvisoryMatch)=>(a.start??0)-(b.start??0)||a.id.localeCompare(b.id);
  const courtName=(id?:string)=>plan.courts.find(c=>c.id===id)?.name??id;
  function project(move?:{id:string;court:string;start:number}){
    const facts=new Map<string,Timing>(),courtEnd=new Map<string,number>();
    for(const m of day){
      if(m.state==="finished"&&valid(m.finished))facts.set(m.id,{start:m.actualStart??m.start??m.finished,end:m.finished});
      const end=m.state==="playing"?playingEnd(m):undefined;
      if(end!==undefined&&m.actualStart!==undefined&&m.court){
        facts.set(m.id,{start:m.actualStart,end});courtEnd.set(m.court,Math.max(end,courtEnd.get(m.court)??0));
      }
    }
    const bookings=knownUpcoming.map(original=>move?.id===original.id?{...original,start:move.start,court:move.court}:original).sort(ordered);
    for(const m of bookings){
      if(!m.court||blocked(m.court))continue;
      const rule=plan.rules.find(r=>r.division===m.division);
      if(rule?.days.length&&!rule.days.includes(date))continue;
      let start=Math.max(now,m.start!,courtEnd.get(m.court)??0,rule?.start??0);
      let unresolved=false;
      for(const n of peers.get(m.id)??[]){
        const seen=facts.get(n.id);
        if(seen){start=Math.max(start,seen.end+Math.max(m.rest,n.rest));continue;}
        if(n.state==="playing"||n.state==="finished"||ordered(n,m)<0){unresolved=true;break;}
      }
      for(const id of m.feeder??[]){
        const prior=facts.get(id);
        if(prior)start=Math.max(start,prior.end+m.rest);
        else{unresolved=true;break;}
      }
      if(unresolved)continue;
      const length=m.minutes!+(move?.id===m.id?TURNOVER:0);
      const blocks=reserved(m.court).sort((a,b)=>a.start-b.start);
      for(const w of windows(m.court).sort((a,b)=>a.start-b.start)){
        let startHere=Math.max(start,w.start);
        for(const r of blocks)if(overlaps(r,{start:startHere,end:startHere+length}))startHere=r.end;
        const end=startHere+length;
        if(end>w.end||end>(rule?.end??1440))continue;
        facts.set(m.id,{start:startHere,end:startHere+m.minutes!});courtEnd.set(m.court,end);break;
      }
    }
    return facts;
  }

  const baseline=project();
  function comparison(kind:"keep"|"same-time"|"early", projected:Map<string,Timing>,move?:{id:string;court:string;start:number}){
    const finish=(projection:Map<string,Timing>)=>projection.size?Math.max(...[...projection.values()].map(t=>t.end)):undefined;
    const moved=day.find(m=>m.id===move?.id);
    let lateBefore=0,lateAfter=0,improved=0,worse=0,unknown=0;
    const impact:Change[]=day.map(m=>{
      const before=baseline.get(m.id)?.start,after=projected.get(m.id)?.start;
      if(m.state==="upcoming"){
        if(before===undefined||after===undefined){unknown++;if(before!==undefined)worse++;}
        else {const b=Math.max(0,before-m.start!),a=Math.max(0,after-m.start!);
          lateBefore+=b;lateAfter+=a;if(after<before)improved++;if(after>before)worse++;}
      }
      return {id:m.id,title:m.title,division:m.divisionName,published:display(m.start),before:display(before),after:display(after),
        beforeCourt:courtName(m.court),afterCourt:courtName(m.id===move?.id?move.court:m.court),state:m.state};
    });
    return {kind,move:moved&&move?{id:moved.id,title:moved.title,published:display(moved.start),start:display(move.start),court:courtName(move.court),courtId:move.court,
      checked:moved.checked,expected:moved.expected}:undefined,lateBefore,lateAfter,improved,worse,unknown,finishBefore:unknown?undefined:display(finish(baseline)),
      finishAfter:unknown?undefined:display(finish(projected)),impact};
  }
  const keep=comparison("keep",baseline);
  const late = knownUpcoming.filter(m=>!m.fixed&&day.some(n=>n.court===m.court&&n.state==="playing"))
    .map(m=>({id:m.id,title:m.title,court:courtName(m.court),booked:display(m.start),
      expected:display(baseline.get(m.id)?.start),minutes:Math.max(0,(baseline.get(m.id)?.start??now+1)-m.start!)}))
    .filter(m=>m.minutes>0&&m.minutes<=180).sort((a,b)=>(a.booked??"").localeCompare(b.booked??""));
  const recovery=late[0];
  return (court:string)=>{
    const venue=plan.courts.find(c=>c.id===court);
    const idle:Gap[]=[];
    if(venue&&!blocked(court)){
      const occupied=[...reserved(court),...day.flatMap(m=>{
        if(m.court!==court||m.state==="finished")return [];
        const estimate=baseline.get(m.id);
        // A delayed booking holds its projected slot, not just its published slot.
        return estimate?[estimate]:valid(m.start)&&m.minutes?[{start:m.start,end:m.start+m.minutes}]:[];
      })].sort((a,b)=>a.start-b.start);
      for(const w of windows(court)){
        let at=Math.max(now,w.start);
        for(const b of occupied){
          if(b.start>=w.end)break;
          if(b.end<=at)continue;
          if(b.start>at)idle.push({start:at,end:b.start});
          at=Math.max(at,b.end);
        }
        if(at<w.end)idle.push({start:at,end:w.end});
      }
    }
    const gaps=idle.filter(g=>g.start<=now+LOOKAHEAD&&g.end-g.start>=TURNOVER+5);
    const result={recovery,court:venue?.name??court,from:timeText(now),window:LOOKAHEAD,keep,sameTime:undefined as ReturnType<typeof comparison>|undefined,
      early:undefined as ReturnType<typeof comparison>|undefined,blockedBy:{checkIn:0,unknown:0},recommendation:"keep" as "keep"|"same-time"|"early"};
    if(!gaps.length)return result;
    const nearby=knownUpcoming.filter(m=>m.start!>=now&&m.start!<=now+LOOKAHEAD&&m.court!==court&&!m.fixed&&(!requested||requested.id===m.id)).sort(ordered);
    for(const m of nearby){
      const identities=m.players.filter(id=>!isSourceMarker(id));
      if(!m.expected||m.checked!==m.expected){result.blockedBy.checkIn++;continue;}
      if(new Set(identities).size!==(m.rosterSize??m.expected)||m.players.includes(unknownImported)||!baseline.has(m.id)||blocked(m.court!)){
        result.blockedBy.unknown++;continue;
      }
      for(const kind of ["same-time","early"] as const){
        if(requested&&requested.kind!==kind)continue;
        const starts=kind==="same-time"?[m.start!]:requested?[requested.start]:gaps.map(g=>Math.max(g.start,now+NOTICE));
        for(const start of starts){
          if(kind==="same-time"&&requested&&requested.start!==start||kind==="early"&&(start<now+NOTICE||start>m.start!-5)||!gaps.some(g=>start>=g.start&&start+m.minutes!+TURNOVER<=g.end))continue;
          // Unresolved lineups inside the rest window mean the player impact cannot be verified.
          if(day.some(n=>{
            if(n.id===m.id||n.state==="finished"||n.expected&&!n.players.includes(unknownImported))return false;
            const when=baseline.get(n.id), rest=Math.max(n.rest,m.rest);
            return n.state==="playing"||when&&overlaps({start,end:start+m.minutes!},{start:when.start-rest,end:when.end+rest})||
              !when&&valid(n.start)&&overlaps({start,end:start+m.minutes!},{start:n.start-rest,end:n.start+(n.minutes??120)+rest});
          })){result.blockedBy.unknown++;continue;}
          if((peers.get(m.id)??[]).some(n=>n.state==="upcoming"&&valid(n.start)&&n.start<m.start!&&n.start>=start))continue;
          if(otherDay.some(n=>{
            if(!participantOverlap(n.players,m.players))return false;
            const finish=n.state==="finished"?n.finished:valid(n.start)&&n.minutes?n.start+n.minutes:undefined;
            if(!valid(n.start)||!valid(finish)||n.state==="playing")return true;
            const rest=Math.max(n.rest,m.rest);
            return overlaps({start:abs(date,start),end:abs(date,start+m.minutes!)},{start:abs(n.day,n.start)-rest,end:abs(n.day,finish)+rest});
          }))continue;
          const move={id:m.id,court,start},projected=project(move);
          if(projected.get(m.id)?.start!==start)continue;
          const option=comparison(kind,projected,move);
          if(option.worse>0||option.finishBefore&&option.finishAfter&&option.finishAfter>option.finishBefore)continue;
          const score=option.lateBefore-option.lateAfter,prior=kind==="early"?result.early:result.sameTime;
          if(!prior||score>prior.lateBefore-prior.lateAfter){if(kind==="early")result.early=option;else result.sameTime=option;}
        }
      }
    }
    const gain=(option?:ReturnType<typeof comparison>)=>option?option.lateBefore-option.lateAfter:0;
    // An unknown projection cannot justify a recommended improvement over keeping the buffer.
    const same=result.sameTime?.unknown===0?gain(result.sameTime):0,early=result.early?.unknown===0?gain(result.early):0;
    result.recommendation=same>0&&same>=early?"same-time":early>0?"early":"keep";
    return result;
  };
}

export function recommendOpenCourt(board:AdvisoryBoard,court:string,requested?:RequestedMove){return prepareOpenCourt(board,requested)(court);}

export function recommendOnTimeline(board:AdvisoryBoard,courts:readonly string[]){
  const evaluate=prepareOpenCourt(board);
  let best:ReturnType<typeof evaluate>|undefined;
  const score=(result:ReturnType<typeof evaluate>)=>{
    const option=result.recommendation==="same-time"?result.sameTime:result.recommendation==="early"?result.early:undefined;
    return option?option.lateBefore-option.lateAfter:0;
  };
  for(const court of courts){
    const result=evaluate(court);
    if(!best||score(result)>score(best)||score(result)===score(best)&&
      (result.recommendation==="same-time"&&best.recommendation==="early"||
        result.recommendation==="keep"&&best.recommendation==="keep"&&!best.blockedBy.checkIn&&!best.blockedBy.unknown&&
          (result.blockedBy.checkIn||result.blockedBy.unknown)))best=result;
  }
  return best;
}

export function venueMinute(instant:string,zone:string){
  if(!Number.isFinite(Date.parse(instant)))return;
  const fmt=new Intl.DateTimeFormat("en-GB",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const parts=Object.fromEntries(fmt.formatToParts(new Date(instant)).map(p=>[p.type,p.value]));
  return {date:parts.year+"-"+parts.month+"-"+parts.day,minute:Number(parts.hour)*60+Number(parts.minute)};
}
