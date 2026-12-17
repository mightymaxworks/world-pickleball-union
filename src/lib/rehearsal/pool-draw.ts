export type DrawMode="seeded"|"random"|"manual"|"crossover";
export type PoolMethod="snake"|"pots"|"manual";
export type Qualifier={pool:number;place:1|2;points?:number};
export type Seat=string|null;
export type Layout={seats:Seat[];split:boolean;mixed:number;byeLot?:boolean;byePolicy?:"seeded-priority"};
export type DrawCheck={layout?:Layout;reason?:string;uncertain?:boolean};
export const drawModes:Record<DrawMode,string>={seeded:"Seeded + Random",random:"Full Random",manual:"Full Manual",crossover:"Fixed A–D / B–C crossover"};
export const qualifierKey=(q:Qualifier)=>q.pool+":"+q.place;
export const poolLabel=(index:number)=>index<26?String.fromCharCode(65+index):String(index+1);
export const slotLabel=(key:string)=>{const [pool,place]=key.split(":").map(Number);return poolLabel(pool)+place;};
export const bracketSize=(n:number)=>2**Math.ceil(Math.log2(Math.max(1,n)));

export function seedOrder(n:number):number[]{
  return n<=1?[1]:seedOrder(n/2).flatMap(x=>[x,n+1-x]);
}
export function knockoutSeedOrder(n:number):number[]{
  const order=seedOrder(n), quarter=n/4;
  // The base order has quarter anchors 1, 4, 2, 3. Move whole quarters
  // instead of swapping ranks, so their seeded pairings remain intact.
  return n<4?order:[
    ...order.slice(0,quarter),...order.slice(3*quarter),
    ...order.slice(quarter,2*quarter).reverse(),...order.slice(2*quarter,3*quarter).reverse(),
  ];
}
function hash(s:string){
  let n=2166136261;
  for(let i=0;i<s.length;i++)n=Math.imul(n^s.charCodeAt(i),16777619);
  return n>>>0;
}
export function lottery(seed:string){
  let x=hash(seed)||1;
  return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
}
export function shuffle<T>(xs:readonly T[],random:()=>number):T[]{
  const out=[...xs];
  for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
  return out;
}

/** Display pools in seed-route order 1, 3, …, 4, 2 for four pools. */
export function seedPools<T>(ordered:readonly T[],count:number,method:Exclude<PoolMethod,"manual">,seed:string):T[][]{
  if(!Number.isInteger(count)||count<1||count>ordered.length)return [];
  const rng=lottery(seed);
  const ranks=count===1?[1]:[1,...Array.from({length:count-2},(_,i)=>i+3),2];
  const route=Array.from({length:count},(_,i)=>ranks.indexOf(i+1));
  const groups=Array.from({length:count},()=>[] as T[]);
  for(let i=0;i<ordered.length;i+=count){
    const band=ordered.slice(i,i+count), targets=(Math.floor(i/count)%2?[...route].reverse():route).slice(0,band.length);
    // Keep the first band's seed routes protected. Draw only within later bands.
    const draw=method==="pots"&&i>0?shuffle(band,rng):band;
    draw.forEach((entry,j)=>groups[targets[j]].push(entry));
  }
  return groups;
}
export const defaultPoolCount=(n:number)=>Math.max(1,Math.round(n/4));
export const qualification=(sizes:readonly number[],advance:1|2):Qualifier[]=>
  sizes.flatMap((n,pool)=>Array.from({length:Math.min(n,advance)},(_,i)=>({pool,place:(i+1) as 1|2})));

export function seededRanks(qualifiers:readonly Qualifier[],seed:string):Map<string,number>{
  // Break points ties with the recorded draw seed, never with pool order.
  const ranked=[1,2].flatMap(place=>shuffle(qualifiers.filter(q=>q.place===place),lottery(seed+(place===1?":seed-ties":":runner-ties")))
    .sort((a,b)=>(b.points??0)-(a.points??0)));
  return new Map(ranked.map((q,i)=>[qualifierKey(q),i+1]));
}
function seedPriority(qs:readonly Qualifier[],seed:string){
  const ranks=seededRanks(qs,seed), size=bracketSize(qs.length);
  const winners=new Map(qs.filter(q=>q.place===1).map(q=>[ranks.get(qualifierKey(q)),qualifierKey(q)]));
  const fixed=new Map(knockoutSeedOrder(size).flatMap((rank,seat)=>winners.has(rank)?[[seat,winners.get(rank)!] as const]:[]));
  const byes=new Set([...ranks].filter(([,rank])=>rank<=size-qs.length).map(([key])=>key));
  return {fixed,byes};
}
export function protectedSeats(qualifiers:readonly Qualifier[],seed:string):Map<number,string>{
  return seedPriority(qualifiers,seed).fixed;
}
const otherPair=(i:number)=>[(i>>2)*4+((i&2)^2),(i>>2)*4+((i&2)^2)+1];
export function firstOpponents(seats:readonly Seat[],key:string):string[]{
  const i=seats.indexOf(key);
  if(i<0)return [];
  if(seats[i^1])return [seats[i^1]!];
  return otherPair(i).flatMap(j=>seats[j]?[seats[j]!]:[]);
}

export function validateBracket(qs:readonly Qualifier[],seats:readonly Seat[],protectedSlots:ReadonlyMap<number,string>=new Map()):string[]{
  const errors:string[]=[], keys=new Map(qs.map(q=>[qualifierKey(q),q])), actual=seats.filter((s):s is string=>s!==null);
  if(qs.length<2||seats.length!==bracketSize(qs.length)||actual.length!==keys.size||
    new Set(actual).size!==keys.size||actual.some(s=>!keys.has(s)))return ["Every qualifier must appear once and the bracket must have the correct number of byes."];
  if(seats.some((x,i)=>x===null&&seats[i^1]===null))errors.push("Two byes cannot occupy the same opening match.");
  if([...protectedSlots].some(([i,k])=>seats[i]!==k))errors.push("A protected seed moved from its assigned position.");
  const winnerByes=seats.filter((s,i)=>s!==null&&seats[i^1]===null&&keys.get(s)?.place===1).length;
  if(winnerByes!==Math.min(seats.length-qs.length,qs.filter(q=>q.place===1).length))errors.push("Give pool winners priority for byes.");
  if(actual.some(k=>firstOpponents(seats,k).some(other=>keys.get(k)?.pool===keys.get(other)?.pool)))errors.push("Two entries from one pool could meet in their first played knockout match.");
  return errors;
}
export function allSplit(qs:readonly Qualifier[],seats:readonly Seat[]){
  const halves=new Map<number,number>();
  return qs.every(q=>{
    const side=Number(seats.indexOf(qualifierKey(q))>=seats.length/2), previous=halves.get(q.pool);
    halves.set(q.pool,side);
    return previous===undefined||previous!==side;
  });
}

type Force={a:string;b:string};
type Options={split:boolean;mixed:number;force?:Force;byeKeys?:ReadonlySet<string>;budget:{left:number;exhausted:boolean}};
function solve(qs:readonly Qualifier[],seed:string,fixed:ReadonlyMap<number,string>,o:Options):Seat[]|undefined{
  const length=bracketSize(qs.length), byes=length-qs.length;
  const keys=new Map(qs.map(q=>[qualifierKey(q),q])), w=[...keys.values()].filter(q=>q.place===1).length;
  const targetWinnerByes=Math.min(w,byes);
  const rng=lottery(seed), candidates=shuffle([...keys.keys()],rng);
  const seats=Array<Seat|undefined>(length).fill(undefined), positions=new Map<string,number>(), order=shuffle(Array.from({length},(_,i)=>i),rng);
  let usedByes=0;
  function relation(a:number,b:number){
    if(a===(b^1))return seats[a]!==null&&seats[b]!==null;
    return otherPair(a).includes(b)&&seats[a^1]==null;
  }
  function possible(i:number,k:Seat){
    const adjacent=seats[i^1];
    if(k===null)return usedByes<byes&&adjacent!=null&&(!o.byeKeys||o.byeKeys.has(adjacent));
    if(positions.has(k))return false;
    if(o.byeKeys&&adjacent!==undefined&&(adjacent===null)!==o.byeKeys.has(k))return false;
    const key=keys.get(k)!;
    if(adjacent&&keys.get(adjacent)?.pool===key.pool)return false;
    if(o.split){
      const counterpart=positions.get(key.pool+":"+(key.place===1?2:1));
      if(counterpart!==undefined&&(counterpart<length/2)===(i<length/2))return false;
    }
    // One side has a bye. Its first played match can be against either
    // survivor of the adjacent first-round pairing.
    if(adjacent===null&&otherPair(i).some(j=>{const s=seats[j];return s&&keys.get(s)?.pool===key.pool;}))return false;
    if(otherPair(i).some(j=>{const s=seats[j];return seats[j^1]===null&&s&&keys.get(s)?.pool===key.pool;}))return false;
    if(o.force&&(k===o.force.a||k===o.force.b)){
      const other=positions.get(k===o.force.a?o.force.b:o.force.a);
      if(other!==undefined&&!relation(k===o.force.a?i:other,k===o.force.a?other:i))return false;
    }
    return true;
  }
  function set(i:number,s:Seat){
    seats[i]=s;
    if(s===null)usedByes++;else positions.set(s,i);
  }
  function unset(i:number,s:Seat){
    seats[i]=undefined;
    if(s===null)usedByes--;else positions.delete(s);
  }
  for(const [i,k] of fixed){if(!possible(i,k))return;set(i,k);}
  function search():boolean{
    if(--o.budget.left<0){o.budget.exhausted=true;return false;}
    let mixed=0,wBye=0,rBye=0,wSame=0,rSame=0;
    let unfinished=0;
    for(let i=0;i<length;i+=2){
      const a=seats[i],b=seats[i+1];
      if(a===undefined||b===undefined){unfinished++;continue;}
      if(a===null&&b===null)return false;
      if(o.byeKeys&&(a===null||b===null)!==Boolean(o.byeKeys.has(a!)||o.byeKeys.has(b!)))return false;
      if(a===null||b===null){
        if(keys.get((a??b)!)?.place===1)wBye++;else rBye++;
      }else {
        const ap=keys.get(a)!.place,bp=keys.get(b)!.place;
        if(ap!==bp)mixed++;
        else if(ap===1)wSame++;else rSame++;
      }
    }
    if(wBye>targetWinnerByes||rBye>byes-targetWinnerByes||wBye+unfinished<targetWinnerByes||
      mixed+unfinished<o.mixed||2*wSame>w-targetWinnerByes-o.mixed||2*rSame>qs.length-w-(byes-targetWinnerByes)-o.mixed)return false;
    if(o.force){const a=positions.get(o.force.a),b=positions.get(o.force.b);if(a!==undefined&&b!==undefined&&!relation(a,b))return false;}
    if(!unfinished){
      const done=seats as Seat[];
      return (!o.force||firstOpponents(done,o.force.a).includes(o.force.b))&&validateBracket(qs,done,fixed).length===0;
    }
    const i=order.find(i=>seats[i]===undefined&&seats[i^1]!==undefined)??order.find(i=>seats[i]===undefined)!;
    const mate=seats[i^1], matePlace=mate?keys.get(mate)!.place:undefined;
    const roleLeft=(place:1|2)=>place===1?(w-targetWinnerByes-o.mixed)/2-wSame:
      (qs.length-w-(byes-targetWinnerByes)-o.mixed)/2-rSame;
    const avail:Seat[]=candidates.filter(k=>{
      if(!matePlace)return true;
      return keys.get(k)!.place===matePlace?roleLeft(matePlace)>=1:mixed<o.mixed;
    });
    if(matePlace&&(matePlace===1?wBye<targetWinnerByes:rBye<byes-targetWinnerByes)){
      // Place bye-heavy draws without searching permutations of invalid
      // complete pairs. The candidate order is deterministic from the draw.
      if((byes-usedByes)*2>=unfinished)avail.unshift(null);
      else avail.splice(i%(avail.length+1),0,null);
    }
    if(o.split&&!matePlace){
      avail.sort((a,b)=>{
        const prior=(k:Seat)=>k!==null&&positions.has(keys.get(k)!.pool+":"+(keys.get(k)!.place===1?2:1))?0:1;
        return prior(a)-prior(b);
      });
    }
    for(const k of avail){
      if(!possible(i,k))continue;
      set(i,k);
      if(search())return true;
      unset(i,k);
      if(o.budget.exhausted)return false;
    }
    return false;
  }
  return search()?[...seats] as Seat[]:undefined;
}

/** Complete brackets with exactly two qualifiers per pool admit a direct draw.
 * This avoids searching factorially many symmetric layouts at championship size.
 */
function completePairField(qs:readonly Qualifier[]){
  const pools=new Map<number,number>();
  for(const q of qs)pools.set(q.pool,(pools.get(q.pool)??0)+q.place);
  return qs.length>=4&&bracketSize(qs.length)===qs.length&&pools.size*2===qs.length&&[...pools.values()].every(n=>n===3);
}
function drawComplete(qs:readonly Qualifier[],fixed:ReadonlyMap<number,string>,seed:string):Seat[]{
  const filled:Seat[]=Array(qs.length).fill(null), half=qs.length/2, rng=lottery(seed+":full");
  const keys=new Map(qs.map(q=>[qualifierKey(q),q]));
  for(const [i,k] of fixed)filled[i]=k;
  if(fixed.size===0){
    const winners=shuffle(qs.filter(q=>q.place===1).map(qualifierKey),rng);
    winners.forEach((k,i)=>{filled[2*i+Math.floor(rng()*2)]=k;});
  }
  const top=new Set(filled.slice(0,half).filter((k):k is string=>k!==null).map(k=>keys.get(k)!.pool));
  for(const side of [0,1]){
    const runners=shuffle(qs.filter(q=>q.place===2&&(side===1)===top.has(q.pool)).map(qualifierKey),rng);
    for(let i=side*half,j=0;i<(side+1)*half;i++)if(filled[i]===null)filled[i]=runners[j++];
  }
  return filled;
}
function drawSeparatedByes(qs:readonly Qualifier[],fixed:ReadonlyMap<number,string>,seed:string,required?:ReadonlySet<string>):Layout|undefined{
  // With at most one protected anchor per opening pair, distribute actual
  // entrants by half first. Place required seeded byes, or draw byes by lot
  // in each feasible half, then fill the runner-up slots.
  const size=bracketSize(qs.length), half=size/2, count=half/2, byes=size-qs.length;
  const winners=qs.filter(q=>q.place===1), runners=qs.filter(q=>q.place===2);
  if(!byes||size<8||winners.length>size/2||runners.some(r=>!winners.some(w=>w.pool===r.pool)))return;
  if([...fixed.keys()].some(i=>fixed.has(i^1)))return;
  const rng=lottery(seed+":separated-byes"), winnerByes=Math.min(winners.length,byes);
  for(let attempt=0;attempt<(fixed.size?1:16);attempt++){
    const seats:Seat[]=Array(size).fill(null), shuffled=shuffle(winners,rng);
    if(fixed.size)for(const [i,key] of fixed)seats[i]=key;
    else{
      const minTop=Math.max(0,winners.length-count), maxTop=Math.min(count,winners.length);
      const topCount=minTop+Math.floor(rng()*(maxTop-minTop+1));
      for(const side of [0,1]){
        const sideW=side===0?shuffled.slice(0,topCount):shuffled.slice(topCount);
        const free=shuffle(Array.from({length:count},(_,i)=>side*half+2*i),rng);
        sideW.forEach((q,i)=>{seats[free[i]+Math.floor(rng()*2)]=qualifierKey(q);});
      }
    }
    const top=new Set(seats.slice(0,half).filter((k):k is string=>k!==null).map(k=>Number(k.split(":")[0])));
    const sides=[0,1].map(side=>{
      const anchors=Array.from({length:half},(_,i)=>side*half+i).filter(i=>seats[i]!==null);
      const runnerKeys=shuffle(runners.filter(q=>(side===1)===top.has(q.pool)).map(qualifierKey),rng);
      const vacancies=half-anchors.length-runnerKeys.length, plain=count-anchors.length;
      return {anchors,runnerKeys,vacancies,min:Math.max(0,vacancies-plain),max:Math.min(anchors.length,vacancies)};
    });
    const minFirst=Math.max(sides[0].min,winnerByes-sides[1].max),maxFirst=Math.min(sides[0].max,winnerByes-sides[1].min);
    if(minFirst>maxFirst)continue;
    const first=minFirst+Math.floor(rng()*(maxFirst-minFirst+1));
    let fits=true;
    for(const [side,{anchors,runnerKeys,vacancies}] of sides.entries()){
      const bw=side===0?first:winnerByes-first;
      const hasBye=new Set(required?anchors.filter(i=>required.has(seats[i]!)):shuffle(anchors,rng).slice(0,bw));
      const extraByes=vacancies-hasBye.size, plain=count-anchors.length;
      const runnerByes=required?runnerKeys.filter(k=>required.has(k)):[];
      if(hasBye.size>vacancies||extraByes<0||extraByes>plain||required&&runnerByes.length!==extraByes){fits=false;break;}
      const opponents=required?runnerKeys.filter(k=>!required.has(k)):runnerKeys;
      for(const i of anchors)if(!hasBye.has(i))seats[i^1]=opponents.pop()!;
      const free=shuffle(Array.from({length:count},(_,i)=>side*half+2*i)
        .filter(i=>seats[i]===null&&seats[i+1]===null),rng);
      free.forEach((i,j)=>{
        const offset=Math.floor(rng()*2);
        seats[i+offset]=required&&j<extraByes?runnerByes.pop()!:opponents.pop()!;
        if(j>=extraByes)seats[i+(offset^1)]=opponents.pop()!;
      });
    }
    if(fits&&seats.every(k=>k!==undefined)&&!validateBracket(qs,seats,fixed).length&&allSplit(qs,seats))
      return {seats,split:true,mixed:winners.length-winnerByes,...(required?{byePolicy:"seeded-priority" as const}:{byeLot:true})};
  }
}
function neutralByes(qs:readonly Qualifier[],n:number,w:number,seed:string){
  const rng=lottery(seed);
  return new Set([...shuffle(qs.filter(q=>q.place===1).map(qualifierKey),rng).slice(0,Math.min(n,w)),
    ...shuffle(qs.filter(q=>q.place===2).map(qualifierKey),rng).slice(0,Math.max(0,n-w))]);
}

export function buildBracket(qs:readonly Qualifier[],mode:Exclude<DrawMode,"manual">,seed:string):DrawCheck{
  if(qs.length<2)return {reason:"At least two eligible qualifiers are needed for a knockout."};
  if(mode==="crossover"){
    const seats=["0:1","3:2","1:1","2:2","2:1","1:2","3:1","0:2"];
    const invalid=qs.length!==8||validateBracket(qs,seats).length>0;
    return invalid?{reason:"This crossover needs four pools with two qualifiers each."}:{layout:{seats,split:true,mixed:4}};
  }
  const priority=mode==="seeded"?seedPriority(qs,seed):undefined, fixed=priority?.fixed??new Map<number,string>();
  if(completePairField(qs)){
    const seats=drawComplete(qs,fixed,seed);
    if(!validateBracket(qs,seats,fixed).length)return {layout:{seats,split:true,mixed:qs.length/2}};
  }
  const separated=drawSeparatedByes(qs,fixed,seed,priority?.byes);
  if(separated)return {layout:separated};
  const byes=bracketSize(qs.length)-qs.length,w=qs.filter(q=>q.place===1).length;
  const maxMixed=Math.min(w-Math.min(w,byes),qs.length-w-Math.max(0,byes-w));
  if(priority){
    let uncertain=false;
    for(const split of [true,false]){
      const budget={left:120000,exhausted:false};
      for(let mixed=maxMixed;mixed>=0&&!budget.exhausted;mixed--){
        const seats=solve(qs,seed,fixed,{split,mixed,byeKeys:priority.byes,budget});
        if(seats)return {layout:{seats,split,mixed,byePolicy:"seeded-priority"}};
      }
      uncertain||=budget.exhausted;
    }
    return {uncertain,reason:uncertain?"Couldn’t verify a draw with the required seeded byes. Try a different pool or qualification setup. No lower seed was substituted.":
      "Seeded bye priority and the no-rematch rule leave no legal bracket. Change the pool or qualification setup before locking."};
  }
  const budget={left:120000,exhausted:false};
  for(const split of [true,false]){
    for(let mixed=maxMixed;mixed>=0;mixed--){
      const seats=solve(qs,seed,fixed,{split,mixed,budget});
      if(seats){
        if(!byes)return {layout:{seats,split,mixed}};
        // Draw who gets byes independently of slot iteration. Retry only
        // infeasible combinations, never because the realised matchup is disliked.
        const lotBudget={left:22000,exhausted:false};
        for(let j=0;j<12&&!lotBudget.exhausted;j++){
          const byeKeys=neutralByes(qs,byes,w,seed+":bye:"+j);
          const neutral=solve(qs,seed,fixed,{split,mixed,byeKeys,budget:lotBudget});
          if(neutral)return {layout:{seats:neutral,split,mixed,byeLot:true}};
        }
        return {layout:{seats,split,mixed,byeLot:false}};
      }
      if(budget.exhausted)return {uncertain:true,reason:"Couldn’t verify this draw within rehearsal limits. Try a different pool count, draw mode or manual layout."};
    }
  }
  return {reason:"The qualifiers, bye priority and first-match rematch rule leave no legal bracket. Try a different number of qualifiers or pools."};
}

export function opponentOptions(qs:readonly Qualifier[],mode:Exclude<DrawMode,"manual">,seed:string,layout:Layout,key:string){
  const winners=new Set(mode==="seeded"?qs.filter(q=>q.place===1).map(qualifierKey):[]);
  // Honour the actual positions even for a draw locked under an earlier layout.
  const fixed=new Map(layout.seats.flatMap((key,i)=>key&&winners.has(key)?[[i,key] as const]:[]));
  const byeKeys=layout.byePolicy==="seeded-priority"?new Set(openingByes(layout.seats).map(b=>b.qualifier)):undefined;
  const source=qs.find(q=>qualifierKey(q)===key);
  if(!source)return {options:[],exact:true};
  if(completePairField(qs)){
    const halfOf=(pool:number)=>[...fixed].find(([,k])=>k===pool+":1")?.[0];
    const options=qs.filter(q=>q.pool!==source.pool&&q.place!==source.place&&
      (mode==="random"||(halfOf(source.pool)!<layout.seats.length/2)!==(halfOf(q.pool)!<layout.seats.length/2))).map(qualifierKey);
    return {options,exact:true};
  }
  const found=new Set(firstOpponents(layout.seats,key));
  const budget={left:180000,exhausted:false};
  for(const q of qs){
    const other=qualifierKey(q);
    if(q.pool===source.pool||found.has(other))continue;
    if(solve(qs,seed,fixed,{split:layout.split,mixed:layout.mixed,force:{a:key,b:other},byeKeys,budget}))found.add(other);
    if(budget.exhausted)break;
  }
  return {options:[...found].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})),exact:!budget.exhausted};
}

export function swapBracket(seats:readonly Seat[],a:number,b:number):Seat[]{
  if(a===b||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=seats.length||b>=seats.length)return [...seats];
  const out=[...seats];[out[a],out[b]]=[out[b],out[a]];
  return out;
}

export function lotOrder(ids:readonly string[],seed:string){
  return [...ids].sort((a,b)=>hash(seed+":"+a)-hash(seed+":"+b)||a.localeCompare(b));
}

export function earliestPoolRematch(seats:readonly Seat[]):string|undefined {
  const positions=new Map<string,number>();
  for(let i=0;i<seats.length;i++)if(seats[i])positions.set(seats[i]!,i);
  let distance=0;
  for(const [key,i] of positions){
    const [pool,place]=key.split(":");
    if(place!=="1")continue;
    const j=positions.get(pool+":2");
    if(j!==undefined)distance=Math.max(distance,seats.length/(2**Math.ceil(Math.log2((i^j)+1))/2));
  }
  return distance===0?undefined:distance===2?"Final":distance===4?"Semifinals":distance===8?"Quarterfinals":"Round of "+distance;
}

// Byes are display positions, never playable fixtures.
export function openingByes(seats:readonly Seat[]):{index:number;qualifier:string}[]{
  const byes:{index:number;qualifier:string}[]=[];
  for(let i=0;i+1<seats.length;i+=2){
    const [a,b]=[seats[i],seats[i+1]];
    if(a&&!b||b&&!a)byes.push({index:i/2,qualifier:(a??b)!});
  }
  return byes;
}
