import { isCalendarDate, isSinglesKind, type Division as EventDivision } from "../events/competition.ts";
import { type Division, type Entry, type Format } from "./draw.ts";

export type Court={id:number;name:string;venue:string};
export type CourtWindow={day:number;court:number;start:number;end:number};
export type DivisionWindow={days:number[];preferred?:number;start:number;end:number;minutes:number;rest:number;split:boolean};
export type Block={day:number;court:number;start:number;end:number;name:string;sourceId?:string;previewOnly?:boolean};
export type Settings={courtCount:number;opening:number;closing:number;minutes:number;rest:number;blocks:Block[];windows?:CourtWindow[];divisionWindows?:Record<string,DivisionWindow>;extraMinutes?:Record<string,number>};
export type KeptDraftTime={division:string;seedA:number;seedB:number;day:number;court:number;start:number;minutes:number};
export type Fixture={keptDraftTimes?:KeptDraftTime[];name:string;divisions:Division[];days:string[];courts:Court[];settings:Settings;participants:number;notes:string[];entryMode?:"expected"|"confirmed";playerLabels?:Record<number,string>};
type Spec={id:string;name:string;size:number;format:Format;unit:Division["unit"];poolSize?:number;requiredDay?:number;people:number[]};
const given=["Amira","Ben","Chloe","Diego","Elena","Farah","Grace","Hana","Idris","Jia","Kai","Leah","Maya","Noah","Olive","Priya","Ravi","Sofia","Tashi","Uma","Vik","Wei","Yara","Zara"];
const family=["Ali","Brown","Chen","Diaz","Evans","Fern","Gupta","Hill","Ishii","Jones","Kaur","Lee","Mora","Ng","Ong","Patel","Quinn","Rao","Singh","Tan","Ueda","Vale","Wang","Xu","Yeo","Zhao"];
export const playerName=(p:number)=>given[(p-1)%given.length]+" "+family[Math.floor((p-1)/given.length)%family.length]+" · "+p;
const range=(count:number,offset=0)=>Array.from({length:count},(_,i)=>offset+i+1);
const stripes=(size:number,shift:number,n:number)=>range(size).map(p=>((p-1+shift)%n)+1);
const playersPer=(unit:Division["unit"])=>unit==="singles"?1:unit==="doubles"?2:8;
export function partitionEntries(entries:Entry[],count:number):Entry[][] {
  const result:Entry[][]=Array.from({length:count},()=>[]);
  entries.forEach((e,i)=>{
    const j=i%count;
    result[(Math.floor(i/count)%2)?count-j-1:j].push(e);
  });
  return result;
}

export function rehearsalGroups(entries:Entry[],format:Format,poolSize?:number):Entry[][] {
  if(entries.length<2||format!=="pools"&&format!=="round-robin")return [];
  // Drafts favour balanced groups of about four. Existing sample formats use
  // their chosen maximum pool size, so their established draws do not change.
  const groups=poolSize!==undefined?Math.ceil(entries.length/poolSize):format==="pools"?Math.round(entries.length/4):1;
  return partitionEntries(entries,Math.max(1,Math.min(Math.floor(entries.length/2),groups)));
}

export function division(s:Spec):Division {
  const per=playersPer(s.unit);
  const entries:Entry[]=range(s.size).map((n)=>{
    const players=s.people.slice((n-1)*per,n*per);
    return {id:s.id+"-entry-"+n,name:s.unit==="teams"?"Team "+n:players.map(playerName).join(" / "),players,seed:n};
  });
  return {...s,entries,groups:rehearsalGroups(entries,s.format,s.poolSize)};
}
function dates(start:string,count:number) {
  return range(count).map((_,i)=>new Date(Date.parse(start+"T00:00:00Z")+i*86_400_000).toISOString().slice(0,10));
}
function finish(name:string,spec:Spec[],dayList:string[],courtCount:number,notes:string[]=[]):Fixture {
  const divisions=spec.map(division);
  const courts=range(courtCount).map(id=>({id,name:id===1?"Centre Court":"Court "+id,venue:id<=Math.ceil(courtCount*.67)?"Main venue":"Annex"}));
  const participants=new Set(spec.flatMap(s=>s.people)).size;
  return {name,divisions,days:dayList,courts,participants,notes,settings:{courtCount,opening:480,closing:1260,minutes:20,rest:15,
    blocks:[{day:dayList.length-1,court:1,start:960,end:1020,name:"Open final reservation"},
      ...(courtCount>4&&dayList.length>1?[{day:0,court:4,start:720,end:780,name:"Clinic"},{day:1,court:courtCount,start:480,end:1260,name:"Court closed"}]:[])]}};
}

export function sample(kind:"small"|"championship",crowded=false):Fixture {
  if(kind==="small")return finish("Learn with a club tournament",[
    {id:"senior",name:"Seniors Doubles",size:8,unit:"doubles",format:"pools",poolSize:4,requiredDay:0,people:range(16)},
    {id:"open",name:"Open Singles",size:8,unit:"singles",format:"double-elimination",people:range(8)},
    {id:"teams",name:"Club Teams",size:4,unit:"teams",format:"round-robin",poolSize:4,people:range(32)},
  ],dates("2027-05-08",2),crowded?1:6);
  const main:Spec[]=range(12).map(n=>({id:"flight-"+n,name:"Singles · Flight "+n,unit:"singles",size:125,
    format:n%4===0?"double-elimination":n%4===1?"pools":"single-elimination",poolSize:5,people:range(125,(n-1)*125)}));
  const world=finish("Championship rehearsal",[
    {id:"senior",name:"Seniors Doubles",size:96,unit:"doubles",format:"pools",poolSize:4,requiredDay:1,people:range(192,1308)},
    {id:"open",name:"Open Doubles",size:96,unit:"doubles",format:"double-elimination",people:stripes(192,420,1500)},
    {id:"mixed",name:"Mixed Doubles",size:80,unit:"doubles",format:"single-elimination",people:stripes(160,470,1500)},
    {id:"roundrobin",name:"Club Doubles",size:36,unit:"doubles",format:"round-robin",poolSize:6,people:stripes(72,1240,1500)},
    {id:"teams",name:"Federation Teams",size:16,unit:"teams",format:"pools",poolSize:4,people:stripes(128,520,1500)},
    ...main,
  ],dates("2027-05-07",4),48);
  return crowded?{...world,settings:{...world.settings,courtCount:4}}:world;
}

export function customSample(divisions:readonly EventDivision[],date:string,courtCount:number,reusePlayers:boolean,choosePools=false,days=4):Fixture {
  const notes:string[]=[];
  let people=0;
  const spec:Spec[]=divisions.map((d,index)=>{
    const unit=d.kind==="team"?"teams":isSinglesKind(d.kind)?"singles":"doubles";
    const size=Math.max(2,Math.min(256,d.capacity??16)), count=size*playersPer(unit);
    if(d.capacity!==null&&d.capacity!==size)notes.push(d.name+" has "+d.capacity+" configured entries. This practice uses "+size+".");
    const ids=range(count,reusePlayers?(index%3)*4:people);people+=count;
    return {id:d.id,name:d.name,unit,size,format:choosePools&&d.format==="round-robin"?"pools":d.format,people:ids,
      poolSize:d.format==="round-robin"?5:undefined};
  });
  const fixture=finish("Rehearsal from your divisions",spec,dates(isCalendarDate(date)?date:"2027-05-07",days),courtCount,notes);
  return {...fixture,settings:{...fixture.settings,blocks:[]}};
}

export function courtHours(settings:Settings,day:number,court:number) {
  if(court>settings.courtCount)return undefined;
  return settings.windows?settings.windows.find(w=>w.day===day&&w.court===court):{start:settings.opening,end:settings.closing};
}


export const playerLabel=(fixture:Fixture,id:number)=>fixture.playerLabels?.[id]??playerName(id);
