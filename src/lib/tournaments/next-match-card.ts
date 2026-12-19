export type CardMatchTime={date:string;time:string;court:string};
export type CardMatch=CardMatchTime&{
  key:string;slug:string;event:string;division:string;timezone:string;active:boolean;
  detail?:string;previous?:CardMatchTime;matchCode?:string;
};

// Compare venue-local starts as instants, not the clock strings from two venues.
// When a wall time repeats at the end of daylight saving, use its first occurrence.
function startTime({date,time,timezone}:CardMatch){
  const wall=Date.parse(date+"T"+time+":00Z");
  if(!Number.isFinite(wall))return Number.POSITIVE_INFINITY;
  const format=new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const asWall=(n:number)=>{
    const p=Object.fromEntries(format.formatToParts(n).map(x=>[x.type,x.value]));
    return Date.parse(p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute+":00Z");
  };
  const probes=[wall-86400000,wall,wall+86400000];
  const matches=probes.map(p=>wall-(asWall(p)-p)).filter(p=>asWall(p)===wall);
  return Math.min(...matches);
}
export function myNextMatch(matches:readonly CardMatch[],now:number):CardMatch|undefined{
  return matches.flatMap(m=>{
    try{
      const start=startTime(m);
      const today=new Intl.DateTimeFormat("en-CA",{timeZone:m.timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
      return Number.isFinite(start)&&(m.active||m.date>=today)?[{m,start}]:[];
    }catch{return [];}
  }).sort((a,b)=>Number(b.m.active)-Number(a.m.active)||a.start-b.start||a.m.key.localeCompare(b.m.key))[0]?.m;
}
export function previousTimeFor(current:CardMatchTime,changes:readonly {before:CardMatchTime;after:CardMatchTime}[]){
  return changes.find(({before,after})=>after.date===current.date&&after.time===current.time&&after.court===current.court&&
    (before.date!==after.date||before.time!==after.time||before.court!==after.court))?.before;
}
