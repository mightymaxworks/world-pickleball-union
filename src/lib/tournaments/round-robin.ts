export const MIN_PAIRS=3, MAX_PAIRS=16;
export const standingsRule="Match wins, then point difference from played games. Equal records share a place. Walkovers count as wins or losses but add no points.";
export type Pair={id:string;label:string};
export type Outcome={kind:"score";a:number;b:number}|{kind:"walkover";winner:"a"|"b"};
export type Match={id:string;round:number;a:number;b:number;court?:string;time?:string;outcome?:Outcome};
export type RunState={checkedIn:string[];pairs:Pair[];matches:Match[]};
export const emptyRun=():RunState=>({checkedIn:[],pairs:[],matches:[]});

export function circleDraw(count:number):Match[] {
  if(!Number.isInteger(count)||count<MIN_PAIRS||count>MAX_PAIRS)return [];
  let ring=Array.from({length:count+count%2},(_,i)=>i);
  const matches:Match[]=[];
  for(let round=1;round<ring.length;round++){
    for(let i=0;i<ring.length/2;i++){
      const a=ring[i],b=ring[ring.length-1-i];
      if(a<count&&b<count)matches.push({id:round+"-"+(i+1),round,a,b});
    }
    ring=[ring[0],ring[ring.length-1],...ring.slice(1,-1)];
  }
  return matches;
}

export function assignCourts(matches:Match[],start:unknown,minutes:unknown,courts:unknown):Match[]|null {
  if(!matches.length||matches.some(m=>m.outcome)||typeof start!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||
    typeof minutes!=="number"||!Number.isInteger(minutes)||minutes<5||minutes>120||!Array.isArray(courts)||!courts.length||courts.length>8)return null;
  const labels=courts.map(x=>typeof x==="string"?x.trim():"");
  if(labels.some(x=>!x||x.length>30)||new Set(labels.map(x=>x.toLowerCase())).size!==labels.length)return null;
  let clock=Number(start.slice(0,2))*60+Number(start.slice(3)), lastRound=matches[0].round, court=0;
  const scheduled:Match[]=[];
  for(const m of matches){
    if(m.round!==lastRound||court===labels.length){clock+=minutes;court=0;lastRound=m.round;}
    if(clock+minutes>1440)return null;
    const time=String(Math.floor(clock/60)).padStart(2,"0")+":"+String(clock%60).padStart(2,"0");
    scheduled.push({...m,time,court:labels[court++]});
  }
  return scheduled;
}

export function parseOutcome(value:unknown):Outcome|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  if(v.kind==="walkover"&&(v.winner==="a"||v.winner==="b"))return {kind:"walkover",winner:v.winner};
  if(v.kind!=="score"||typeof v.a!=="number"||typeof v.b!=="number"||![v.a,v.b].every(n=>Number.isInteger(n)&&n>=0&&n<=99))return null;
  const hi=Math.max(v.a,v.b),lo=Math.min(v.a,v.b);
  return hi===11&&lo<=9||hi>11&&hi-lo===2?{kind:"score",a:v.a,b:v.b}:null;
}

export type Standing={pair:number;place:number;wins:number;losses:number;difference:number};
export function standings(pairCount:number,matches:Match[]):Standing[] {
  const rows=Array.from({length:pairCount},(_,pair)=>({pair,place:0,wins:0,losses:0,difference:0}));
  for(const {a,b,outcome:o} of matches){
    if(!o)continue;
    const aWins=o.kind==="score"?o.a>o.b:o.winner==="a";
    rows[aWins?a:b].wins++;
    rows[aWins?b:a].losses++;
    if(o.kind==="score"){rows[a].difference+=o.a-o.b;rows[b].difference+=o.b-o.a;}
  }
  rows.sort((a,b)=>b.wins-a.wins||b.difference-a.difference||a.pair-b.pair);
  rows.forEach((row,i)=>{const prev=rows[i-1];row.place=prev&&prev.wins===row.wins&&prev.difference===row.difference?prev.place:i+1;});
  return rows;
}

export function publicRun(state:RunState) {
  return {pairs:state.pairs.map(p=>p.label),matches:state.matches,standings:standings(state.pairs.length,state.matches)};
}
export type PublicRun=ReturnType<typeof publicRun>;
