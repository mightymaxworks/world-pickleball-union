// Private, deterministic fixture generation only. No persistence or ranking side effects.
export type RotationMatch = { court: number; sideA: [string,string]; sideB: [string,string] };
export type RotationRound = { number: number; matches: RotationMatch[]; resting: string[] };
export type RotationInput = { players: readonly string[]; courts: number; rounds: number; seed?: number };
export type RotationResult = { status: "ready"; rounds: RotationRound[]; appearances: Record<string,number>; appearanceSpread: number; opponentRepeats: number; maxOpponentMeetings: number } |
  { status: "invalid"|"infeasible"|"search-exhausted"; reason: string };
type Pair = [number,number];
type InternalMatch = {court:number; a:Pair; b:Pair};
type InternalRound = {matches:InternalMatch[]; resting:number[]};
const key=(a:number,b:number)=>a<b?a*100+b:b*100+a;
function random(seed:number){
  let x=seed>>>0;
  return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};
}
function shuffled<T>(items:readonly T[],rng:()=>number){
  const values=[...items];
  for(let i=values.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[values[i],values[j]]=[values[j],values[i]];}
  return values;
}
function opponentCost(a:Pair,b:Pair,opponents:Map<number,number>){
  // Squared-frequency increment strongly discourages third/fourth meetings.
  return a.reduce((cost,x)=>cost+b.reduce((sum,y)=>{const n=opponents.get(key(x,y))??0;return sum+(n>0?10000:0)+2*n+1;},0),0);
}
function matchPairs(pairs:Pair[],opponents:Map<number,number>,rng:()=>number){
  let best:{pairs:[Pair,Pair][];cost:number}|undefined;
  for(let attempt=0;attempt<16;attempt++){
    const available=shuffled(pairs,rng),matches:[Pair,Pair][]=[];
    let cost=0;
    while(available.length){
      const a=available.pop()!;
      let index=0;
      for(let i=1;i<available.length;i++)if(opponentCost(a,available[i],opponents)<opponentCost(a,available[index],opponents))index=i;
      const b=available.splice(index,1)[0];
      cost+=opponentCost(a,b,opponents);
      matches.push([a,b]);
    }
    if(!best||cost<best.cost)best={pairs:matches,cost};
  }
  return best!.pairs;
}
// A one-factorisation gives all possible unique partnerships for even full fields.
function factors(order:number[]){
  const circle=[...order],rounds:Pair[][]=[];
  for(let round=0;round<circle.length-1;round++){
    rounds.push(Array.from({length:circle.length/2},(_,i)=>[circle[i],circle[circle.length-1-i]] as Pair));
    circle.splice(1,0,circle.pop()!);
  }
  return rounds;
}
function build(n:number,courts:number,roundCount:number,seed:number,availableCourts:number){
  const rng=random(seed),players=Array.from({length:n},(_,i)=>i);
  const used=new Set<number>(),opponents=new Map<number,number>(),counts=players.map(()=>0),last=players.map(()=>-2);
  const courtCounts=players.map(()=>Array<number>(availableCourts).fill(0));
  const full=courts*4===n;
  const allFactors=full?factors(shuffled(players,rng)):undefined;
  const schedule:InternalRound[]=[];
  for(let r=0;r<roundCount;r++){
    let pairs:Pair[]=[];
    if(allFactors)pairs=allFactors[r];
    else {
      const available=new Set(players);
      // Low participation and a previous bye have priority; random order breaks ties.
      const order=shuffled(players,rng).sort((a,b)=>counts[a]-counts[b]||last[a]-last[b]);
      while(pairs.length<courts*2){
        let next:Pair|undefined;
        for(const a of order){
          if(!available.has(a))continue;
          const b=order.find(b=>b!==a&&available.has(b)&&!used.has(key(a,b)));
          if(b!==undefined){next=[a,b];break;}
        }
        if(!next)return undefined; // bounded search, never allow duplicate partnerships
        pairs.push(next);next.forEach(p=>available.delete(p));
      }
    }
    for(const [a,b] of pairs){if(used.has(key(a,b)))return undefined;used.add(key(a,b));counts[a]++;counts[b]++;last[a]=r;last[b]=r;}
    const playing=new Set(pairs.flat()),matches=matchPairs(pairs,opponents,rng),remaining=new Set(Array.from({length:availableCourts},(_,i)=>i));
    const placed:InternalMatch[]=[];
    for(const [a,b] of matches){
      const ids=[...a,...b];let court=-1,best=Infinity;
      for(const c of remaining){const cost=ids.reduce((sum,p)=>sum+courtCounts[p][c],0);if(cost<best){best=cost;court=c;}}
      remaining.delete(court);ids.forEach(p=>courtCounts[p][court]++);
      placed.push({court:court+1,a,b});
      for(const x of a)for(const y of b){const k=key(x,y);opponents.set(k,(opponents.get(k)??0)+1);}
    }
    schedule.push({matches:placed.sort((a,b)=>a.court-b.court),resting:players.filter(p=>!playing.has(p))});
  }
  const spread=Math.max(...counts)-Math.min(...counts);
  const worst=Math.max(0,...opponents.values());
  const repeats=[...opponents.values()].reduce((sum,n)=>sum+Math.max(0,n-1),0);
  const cost=[spread,repeats,worst,[...opponents.values()].reduce((sum,x)=>sum+x*x,0)];
  return {schedule,counts,worst,repeats,cost};
}
export function generateRotationalDoubles(input:RotationInput):RotationResult{
  const {players,rounds,seed=1}=input,n=players.length;
  if(n<4||n>48||new Set(players).size!==n||players.some(p=>typeof p!=="string"||!p.trim())||
    !Number.isInteger(input.courts)||input.courts<1||input.courts>12||!Number.isInteger(rounds)||rounds<1||rounds>64||
    !Number.isInteger(seed))return {status:"invalid",reason:"Choose 4–48 unique players, 1–12 courts and 1–64 rounds."};
  const courts=Math.min(input.courts,Math.floor(n/4));
  if(rounds*courts*2>n*(n-1)/2 || (courts*4===n&&rounds>n-1))
    return {status:"infeasible",reason:"There are not enough unique partnerships for this many rounds. Reduce the rounds or courts."};
  let best:ReturnType<typeof build>;
  for(let attempt=0;attempt<64;attempt++){
    const candidate=build(n,courts,rounds,seed+attempt*7919,input.courts);
    if(!candidate)continue;
    if(!best||candidate.cost.some((v,i)=>v<best!.cost[i]&&candidate.cost.slice(0,i).every((x,j)=>x===best!.cost[j])))best=candidate;
  }
  if(!best)return {status:"search-exhausted",reason:"A valid fixture was not found within the search limit. Try fewer rounds or a different seed; no partnerships were repeated."};
  const selected=best;
  const result:Extract<RotationResult,{status:"ready"}>={status:"ready",rounds:selected.schedule.map((r,i)=>({number:i+1,resting:r.resting.map(p=>players[p]),matches:r.matches.map(m=>({court:m.court,sideA:m.a.map(p=>players[p]) as [string,string],sideB:m.b.map(p=>players[p]) as [string,string]}))})),
    appearances:Object.fromEntries(players.map((p,i)=>[p,selected.counts[i]])),appearanceSpread:selected.cost[0],opponentRepeats:selected.repeats,maxOpponentMeetings:selected.worst};
  const issue=rotationScheduleIssue(players,input.courts,result.rounds);
  return issue?{status:"search-exhausted",reason:"Fixture validation failed: "+issue}:result;
}

/** Shared invariant for generated and organiser-adjusted rounds. Persistence must
 * invoke it against all locked and proposed rounds inside its revision guard. */
export function rotationScheduleIssue(players:readonly string[],courts:number,rounds:readonly RotationRound[]):string|null {
  const roster=new Set(players),partners=new Set<string>(),roundNumbers=new Set<number>();
  if(roster.size!==players.length||!Number.isInteger(courts)||courts<1)return "Invalid roster or court count.";
  for(const round of rounds){
    if(!Number.isInteger(round.number)||round.number<1||roundNumbers.has(round.number))return "Invalid or duplicate round number.";
    roundNumbers.add(round.number);
    const playing=new Set<string>(),courtIds=new Set<number>();
    for(const match of round.matches){
      if(!Number.isInteger(match.court)||match.court<1||match.court>courts||courtIds.has(match.court))return "A court is unavailable or assigned twice in a round.";
      courtIds.add(match.court);
      for(const side of [match.sideA,match.sideB]){
        if(side.length!==2)return "Each side must have two players.";
        for(const id of side){
          if(!roster.has(id)||playing.has(id))return "A player is unknown or appears twice in a round.";
          playing.add(id);
        }
        const pair=JSON.stringify([...side].sort());
        if(partners.has(pair))return "A partnership appears more than once.";
        partners.add(pair);
      }
    }
    const resting=new Set(round.resting);
    if(resting.size!==round.resting.length||resting.size+playing.size!==roster.size||
      round.resting.some(id=>!roster.has(id)||playing.has(id)))return "Resting players do not match the round roster.";
  }
  return null;
}

