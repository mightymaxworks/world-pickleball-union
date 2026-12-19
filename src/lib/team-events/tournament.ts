import { outcomePoints } from "../tournaments/round-robin.ts";
import { leagueStandings, poolPoints, type LeagueScoring } from "../tournaments/league.ts";
import { allSplit, lotOrder, validateBracket } from "../rehearsal/pool-draw.ts";
import { groupPairKey } from "../tournaments/group-edits.ts";
import { hasRecordedRallyPoint } from "../tournaments/rally-score.ts";
import { teamRallyConfig } from "./team-officiating.ts";
import { assignCourts, fixtureResult, lockLineups, manshiRules, newFixture, practicePlayers, simulateFixture, submitLineup,
  suggestLineup, teams, verifyFixture, type FixtureSide, type FixtureState, type Rules, type Team } from "./fixture.ts";

export const teamFormats = {"pools-knockout":"Pools + knockout","round-robin":"Round robin","single-elimination":"Single elimination"} as const;
export type TeamFormat = keyof typeof teamFormats;
export const defaultTeamFormat:TeamFormat="pools-knockout";
export const tournamentFormat=teamFormats[defaultTeamFormat];
export const isTeamFormat=(value:unknown):value is TeamFormat=>typeof value==="string"&&Object.hasOwn(teamFormats,value);
export const formatDetail:Record<TeamFormat,string>={
  "pools-knockout":"Two pools of three. The top two in each pool reach the semifinals.",
  "round-robin":"Every team plays every other team. The final table decides the winner.",
  "single-elimination":"Seeds 1 and 2 start in the semifinals. Other teams play one opening tie.",
};
const pairCount=(n:number)=>n*(n-1)/2;
export type TeamPoolCount=1|2|4;
export const defaultTeamPoolCount=(format:TeamFormat,teams=0):TeamPoolCount=>format==="round-robin"?1:format==="pools-knockout"&&teams>16?4:2;
export const teamPoolSizes=(n:number,count:TeamPoolCount)=>Array.from({length:count},(_,i)=>Math.floor(n/count)+(i<n%count?1:0));
export const teamThirdPlaceAvailable=(format:TeamFormat,n:number)=>format!=="round-robin"&&n>=4;
export const teamFixtureCount=(format:TeamFormat,n=6,count:TeamPoolCount=defaultTeamPoolCount(format,n),thirdPlace=false)=>
  (format==="single-elimination"?n-1:teamPoolSizes(n,count).reduce((sum,size)=>sum+pairCount(size),0)+(format==="pools-knockout"?2*count-1:0))+
  Number(thirdPlace&&teamThirdPlaceAvailable(format,n));
export function teamFormatDetail(format:TeamFormat,n:number,count:TeamPoolCount=defaultTeamPoolCount(format,n)){
  return format==="pools-knockout"?count+" pools of "+teamPoolSizes(n,count).join(", ")+". The top two in each pool reach the "+(count===4?"quarterfinals.":"semifinals."):
    format==="single-elimination"?n===2?"The two teams meet in the final.":(2**Math.ceil(Math.log2(n))===n?"Every team plays in the opening round.":(2**Math.ceil(Math.log2(n))-n)+" highest seeds advance without playing in the opening round."):
    count>1?count+" pools of "+teamPoolSizes(n,count).join(", ")+". Each pool has its own standings.":formatDetail[format];
}
export const pointsPerPoolWin=3;
export const poolNames=["A","B"] as const;
const fourPoolNames=["A","B","C","D"] as const;
export type Pool = typeof fourPoolNames[number];
export type Stage = "pool" | "round-of-32" | "round-of-16" | "quarter" | "opening" | "semi" | "final";
export const MAX_TEAM_FIELD=32;
export const teamFieldLimit=(format:TeamFormat)=>format==="round-robin"?16:MAX_TEAM_FIELD;
export const teamMaxGroupSize=(teams:number)=>teams>16?8:16;
export const defaultTeamNames=["Manshi","Hive","Metro","Summit","River","Horizon"] as const;
export function teamFieldIssue(names:readonly unknown[],format:TeamFormat):string|undefined{
  const min=format==="pools-knockout"?4:2,max=teamFieldLimit(format);
  if(names.length<min||names.length>max)return "Choose "+min+" to "+max+" teams for "+teamFormats[format]+".";
  if(names.some(name=>typeof name!=="string"||!name.trim()||name.trim().length>32||/[\p{Cc}\p{Cf}]/u.test(name)))return "Give every team a name of 1 to 32 characters.";
  if(new Set((names as string[]).map(name=>name.trim().normalize("NFKC").toLowerCase())).size!==names.length)return "Use a different name for each team.";
}
export const stageLabels:Record<Stage,string>={pool:"Pool stage","round-of-32":"Round of 32","round-of-16":"Round of 16",quarter:"Quarterfinals",opening:"Opening round",semi:"Semifinals",final:"Final"};
const extraNames=["Summit","River","Metro","Horizon"] as const;
const given=["Alex","Dylan","Evan","Jin","Max","Sam","Amara","Lina","Maya","Nina","Sofia","Tara"];
const field: readonly FixtureSide[]=[newFixture().sides.a,newFixture().sides.b,...extraNames.map((name,index)=>({name,players:practicePlayers.a.map((player,i)=>({
  ...player,id:(index+2)*12+i+1,name:given[i]+" "+["Chen","Tan","Park","Lim"][index],
}))}))];
export const pools: Readonly<Record<typeof poolNames[number],readonly FixtureSide[]>>={A:[field[0],field[2],field[3]],B:[field[1],field[4],field[5]]};

export type TournamentFixture = { id:string; stage:Stage; label:string; pool?:Pool; placement?:"third-place"; practiceWinner:Team; state:FixtureState };
type BracketOrigin={seed?:number;from?:string;qualifier?:{pool:Pool;place:1|2}};
type BracketNode={id:string;label:string;stage:Stage;origins:[BracketOrigin,BracketOrigin]};
export type Tournament = { thirdPlace?:true; seedOrder?:readonly FixtureSide[]; groupedRoundRobin?:true; plan?:BracketNode[]; rules?:Rules; scoring?:LeagueScoring; format?:TeamFormat; groups:Readonly<Record<"A"|"B",readonly FixtureSide[]>&Partial<Record<"C"|"D",readonly FixtureSide[]>>>; fixtures:TournamentFixture[] };
function fixture(id:string,stage:Stage,label:string,a:FixtureSide,b:FixtureSide,practiceWinner:Team="a",pool?:Pool,rules?:Rules):TournamentFixture{
  return {id,stage,label,pool,practiceWinner,state:newFixture(rules,{a,b})};
}
const seeded=(groups:Tournament["groups"])=>[groups.A[0],groups.B[0],groups.B[1],groups.A[1],groups.A[2],groups.B[2]];
export const competitionPools=(format:TeamFormat,t?:Pick<Tournament,"groups"|"groupedRoundRobin">):readonly Pool[]=>
  format==="round-robin"&&!t?.groupedRoundRobin?["A"]:format==="single-elimination"?[]:t?.groups.C&&t.groups.D?fourPoolNames:poolNames;
export const nextTeamRound=(stage:Stage,poolCount:TeamPoolCount=2)=>stage==="semi"?"final":stage==="round-of-32"?"round of 16":stage==="round-of-16"||stage==="pool"&&poolCount===4?"quarterfinals":"semifinals";
export function teamGroupCounts(format:TeamFormat,teams:number):TeamPoolCount[]{
  return ([1,2,4] as const).filter(n=>format!=="single-elimination"&&(format==="round-robin"||n!==1)&&teams>=n*2&&(teams<=16||n===4));
}
export function teamGroupScoresLocked(t:Tournament){
  return t.fixtures.some(f=>f.stage!=="pool"||Object.keys(f.state.scores).length>0||f.state.decider||f.state.rules.slots.some(slot=>{
    const line=f.state.officiating?.[slot.id];
    return !!(line?.report||line?.returned)||hasRecordedRallyPoint(teamRallyConfig(slot),line?.rally);
  }));
}
export function newTournament(groups=pools,rules=manshiRules(),format:TeamFormat=defaultTeamFormat,thirdPlace=false):Tournament {
  const seed=seeded(groups);
  if(thirdPlace&&!teamThirdPlaceAvailable(format,seed.length))throw Error("A third-place playoff needs a knockout draw with at least four teams.");
  const placement=thirdPlace?{thirdPlace:true as const}:{};
  if(format==="single-elimination")return {rules,format,groups,...placement,fixtures:[
    fixture("Q1","opening","Opening tie 1",seed[3],seed[4],"a",undefined,rules),
    fixture("Q2","opening","Opening tie 2",seed[2],seed[5],"a",undefined,rules),
  ]};
  if(format==="round-robin"){
    const rotation=[...seed],fixtures:TournamentFixture[]=[];
    for(let round=0;round<5;round++){
      for(let i=0;i<3;i++)fixtures.push(fixture("R"+(round*3+i+1),"pool","Round "+(round+1),rotation[i],rotation[5-i],"a","A",rules));
      rotation.splice(1,0,rotation.pop()!);
    }
    return {rules,format,groups,fixtures};
  }
  return {rules,format,groups,...placement,fixtures:poolNames.flatMap(pool=>{
    const [a,b,c]=groups[pool];
    return [fixture(pool+"1","pool","Pool "+pool+" · Round 1",a,b,"a",pool,rules),
      fixture(pool+"2","pool","Pool "+pool+" · Round 2",b,c,"a",pool,rules),
      fixture(pool+"3","pool","Pool "+pool+" · Round 3",a,c,"a",pool,rules)];
  })};
}
function roundRobin(entries:readonly FixtureSide[],pool:Pool,prefix:string,poolLabel:string,rules:Rules){
  const rotation:(FixtureSide|undefined)[]=[...entries], fixtures:TournamentFixture[]=[];
  if(rotation.length%2)rotation.push(undefined);
  for(let round=1;round<rotation.length;round++){
    for(let i=0;i<rotation.length/2;i++){
      const a=rotation[i],b=rotation[rotation.length-1-i];
      if(a&&b)fixtures.push(fixture(prefix+(fixtures.length+1),"pool",poolLabel+"Round "+round,a,b,"a",pool,rules));
    }
    rotation.splice(1,0,rotation.pop());
  }
  return fixtures;
}
function makeBracket(n:number):BracketNode[]{
  const size=2**Math.ceil(Math.log2(n));
  let order=[1,2];
  for(let width=4;width<=size;width*=2)order=order.flatMap(seed=>[seed,width+1-seed]);
  let sources:(BracketOrigin|undefined)[]=order.map(seed=>seed<=n?{seed}:undefined);
  const plan:BracketNode[]=[];
  for(let width=size;width>=2;width/=2){
    const stage:Stage=width===2?"final":width===4?"semi":width===8?"quarter":width===16?"round-of-16":"round-of-32";
    const prefix=width===2?"F":width===4?"S":width===8?"Q":width===16?"K":"R32-",next:BracketOrigin[]=[];
    let count=0;
    for(let i=0;i<sources.length;i+=2){
      const a=sources[i],b=sources[i+1];
      if(!a||!b){next.push((a??b)!);continue;}
      const number=++count,id=prefix+number;
      const label=stage==="final"?"Final":stage==="semi"?"Semifinal "+number:stage==="quarter"?"Quarterfinal "+number:stage==="round-of-32"?"Round of 32 · Tie "+number:"Round of 16 · Tie "+number;
      plan.push({id,label,stage,origins:[a,b]});
      next.push({from:id});
    }
    sources=next;
  }
  return plan;
}
function bracketSide(t:Tournament,origin:BracketOrigin){
  if(origin.seed!==undefined)return t.seedOrder?.[origin.seed-1];
  if(origin.qualifier)return stageReady(t,"pool")?standings(t,origin.qualifier.pool)[origin.qualifier.place-1]?.team:undefined;
  const source=t.fixtures.find(f=>f.id===origin.from);
  return source&&fixtureWinner(source.state);
}
function addBracketStage(t:Tournament,nodes:BracketNode[]):Tournament{
  const fixtures=nodes.map(node=>{
    const a=bracketSide(t,node.origins[0]),b=bracketSide(t,node.origins[1]);
    return a&&b?fixture(node.id,node.stage,node.label,a,b,"a",undefined,t.rules):null;
  });
  if(fixtures.some(f=>!f))return t;
  return {...t,fixtures:[...t.fixtures,...fixtures.filter(f=>f!==null)]};
}
export function teamOpeningPositions(t:Tournament){
  const start=t.plan?.[0]?.stage;
  const nodes=t.plan?.filter(node=>node.stage===start)??[];
  if(t.format!=="pools-knockout"||nodes.length!==4||nodes.some(node=>node.origins.some(origin=>!origin.qualifier)))return [];
  return nodes.flatMap(node=>node.origins.map((origin,side)=>({
    id:node.id+":"+side, label:node.label, qualifier:origin.qualifier!,
    name:bracketSide(t,origin)?.name,
  })));
}

export function canSwapTeamOpening(t:Tournament){
  const ids=new Set(teamOpeningPositions(t).map(position=>position.id.split(":")[0]));
  return !!ids.size&&t.fixtures.every(f=>f.stage==="pool"||ids.has(f.id)&&!f.state.locked&&!f.state.started.length&&
    !f.state.verified&&!f.state.decider&&[f.state.submitted,f.state.courts,f.state.scores,f.state.officiating??{}].every(record=>!Object.keys(record).length));
}

export function swapTeamOpening(t:Tournament,first:string,second:string):Tournament|undefined{
  const positions=teamOpeningPositions(t);
  const a=positions.findIndex(position=>position.id===first),b=positions.findIndex(position=>position.id===second);
  if(a<0||b<0||a===b||!canSwapTeamOpening(t)||positions[a].qualifier.place!==positions[b].qualifier.place)return;
  const qualifiers=positions.map(({qualifier})=>({pool:fourPoolNames.indexOf(qualifier.pool),place:qualifier.place}));
  const seats=qualifiers.map(q=>q.pool+":"+q.place);
  [seats[a],seats[b]]=[seats[b],seats[a]];
  if(validateBracket(qualifiers,seats).length||!allSplit(qualifiers,seats))return;
  const replacement=new Map(positions.map((position,i)=>[position.id,positions[i===a?b:i===b?a:i].qualifier]));
  const plan=t.plan!.map((node):BracketNode=>({...node,origins:node.origins.map((origin,side)=>{
    const qualifier=replacement.get(node.id+":"+side);
    return qualifier?{qualifier}:origin;
  }) as BracketNode["origins"]}));
  const existing=new Set(t.fixtures.filter(f=>f.stage!=="pool").map(f=>f.id));
  const next={...t,plan,fixtures:t.fixtures.filter(f=>f.stage==="pool")};
  return existing.size?addBracketStage(next,plan.filter(node=>existing.has(node.id))):next;
}

export function newSeededTournament(seedOrder:readonly FixtureSide[],rules:Rules,format:TeamFormat,count:TeamPoolCount=defaultTeamPoolCount(format,seedOrder.length),scoring?:LeagueScoring,thirdPlace=false):Tournament{
  if(thirdPlace&&!teamThirdPlaceAvailable(format,seedOrder.length))throw Error("A third-place playoff needs a knockout draw with at least four teams.");
  const placement=thirdPlace?{thirdPlace:true as const}:{};
  const issue=teamFieldIssue(seedOrder.map(team=>team.name),format);
  if(issue)throw Error(issue);
  if(format==="pools-knockout"&&seedOrder.length>16&&count!==4)throw Error("Choose four pools for 17 to 32 teams.");
  if(format!=="single-elimination"&&count===4){
    if(seedOrder.length<8)throw Error("Four pools need at least eight teams.");
    const route=["A","C","D","B"] as const;
    const groups:{[P in Pool]:FixtureSide[]}={A:[],B:[],C:[],D:[]};
    seedOrder.forEach((team,i)=>groups[route[Math.floor(i/4)%2===0?i%4:3-i%4]].push(team));
    const qualifiers=[["A","B"],["D","C"],["B","A"],["C","D"]] as const;
    const plan=makeBracket(8).map((node,i):BracketNode=>{
      if(node.stage!=="quarter")return node;
      const [winner,runnerUp]=qualifiers[i];
      return {...node,origins:[{qualifier:{pool:winner,place:1}},{qualifier:{pool:runnerUp,place:2}}]};
    });
    return {seedOrder,rules,format,groups,...placement,...(scoring?{scoring}:{}),...(format==="round-robin"?{groupedRoundRobin:true}:{plan}),
      fixtures:fourPoolNames.flatMap(pool=>roundRobin(groups[pool],pool,pool,"Pool "+pool+" · ",rules))};
  }
  const groups={A:seedOrder.filter((_,i)=>i%4===0||i%4===3),B:seedOrder.filter((_,i)=>i%4===1||i%4===2)};
  if(format==="round-robin"&&count===2){
    if(seedOrder.length<4)throw Error("Two pools need at least four teams.");
    return {seedOrder,rules,format,groups,groupedRoundRobin:true,...(scoring?{scoring}:{}),fixtures:poolNames.flatMap(pool=>roundRobin(groups[pool],pool,pool,"Pool "+pool+" · ",rules))};
  }
  // Preserve match IDs, order and correction semantics for the original pilot preset.
  if(seedOrder.length===6&&seedOrder.every((team,i)=>team.name===defaultTeamNames[i])){
    const preset={A:[seedOrder[0],seedOrder[3],seedOrder[4]],B:[seedOrder[1],seedOrder[2],seedOrder[5]]};
    return {...newTournament(preset,rules,format,thirdPlace),...(scoring?{scoring}:{})};
  }
  const t:Tournament={seedOrder,groups,rules,format,...placement,...(scoring?{scoring}:{}),fixtures:[]};
  if(format==="single-elimination"){
    t.plan=makeBracket(seedOrder.length);
    return addBracketStage(t,t.plan.filter(n=>n.stage===t.plan![0].stage));
  }
  t.fixtures=format==="round-robin"?roundRobin(seedOrder,"A","R","",rules):
    poolNames.flatMap(pool=>roundRobin(groups[pool],pool,pool,"Pool "+pool+" · ",rules));
  return t;
}
export function reviseTeamGroups(t:Tournament,groups:FixtureSide[][],seeds:FixtureSide[],rules:Rules,count:TeamPoolCount,revision:number){
  const format=t.format??defaultTeamFormat;
  if(groups.some(group=>group.length>teamMaxGroupSize(seeds.length)))return null;
  const next=newSeededTournament(seeds,rules,format,count,t.scoring,!!t.thirdPlace);
  const names=fourPoolNames.slice(0,count);
  next.groups={A:groups[0],B:groups[1]??[],...(count===4?{C:groups[2],D:groups[3]}:{})};
  const key=(fixture:TournamentFixture)=>groupPairKey(fixture.state.sides.a.name,fixture.state.sides.b.name);
  const previous=new Map(t.fixtures.map(fixture=>[key(fixture),fixture]));
  next.fixtures=names.flatMap((name,i)=>roundRobin(groups[i],name,name,"Pool "+name+" · ",rules)).map((fixture,i)=>{
    const prior=previous.get(key(fixture));
    return prior?{...prior,pool:fixture.pool,label:fixture.label}:{...fixture,id:"regroup-"+revision+"-"+i};
  });
  const kept=new Set(next.fixtures.map(fixture=>fixture.id));
  if(t.fixtures.some(fixture=>fixture.state.started.length>0&&!kept.has(fixture.id)))return null;
  return {tournament:next,kept};
}
export function practiceSeedOrder(names:readonly string[],rules:Rules):FixtureSide[]{
  return names.map((name,index)=>{
    const sample=field[index%field.length],size=Math.min(rules.maxRoster,Math.max(rules.minRoster,sample.players.length,rules.slots.length*2));
    const oldest=Math.max(...rules.slots.map(slot=>slot.minAge));
    return {name,players:Array.from({length:size},(_,i)=>{
      const prototype=sample.players[i%sample.players.length];
      return {...prototype,id:index*100+i+1,name:prototype.name+(i>=sample.players.length?" "+(i+1):""),age:Math.max(prototype.age,oldest)};
    })};
  });
}
export function currentStage(t:Tournament):Stage {
  return t.fixtures.at(-1)?.stage??"pool";
}
export function fixtureLocked(t:Tournament,f:TournamentFixture):boolean {
  return f.stage!==currentStage(t);
}
export function replaceFixture(t:Tournament,id:string,state:FixtureState):Tournament {
  const match=t.fixtures.find(f=>f.id===id);
  if(!match||fixtureLocked(t,match)||teams.some(side=>match.state.sides[side].name!==state.sides[side].name))return t;
  return {...t,fixtures:t.fixtures.map(f=>f===match?{...f,state}:f)};
}
export function fixtureWinner(state:FixtureState):FixtureSide|undefined {
  const {clinched}=fixtureResult(state);
  return state.verified&&clinched?state.sides[clinched]:undefined;
}

export function standings(t:Tournament,pool:Pool) {
  const rows=(t.format==="round-robin"&&!t.groupedRoundRobin?pool==="A"?t.seedOrder??seeded(t.groups):[]:t.groups[pool]??[]).map((team,index)=>({team,seed:t.seedOrder?t.seedOrder.findIndex(candidate=>candidate.name===team.name)+1:index+1,played:0,wins:0,points:0,matchDiff:0,pointDiff:0}));
  const fixtures=t.fixtures.filter(f=>f.pool===pool);
  const matches=[];
  for(const {state} of fixtures){
    const winner=fixtureWinner(state);
    if(!winner)continue;
    const a=rows.find(row=>row.team.name===state.sides.a.name)!,b=rows.find(row=>row.team.name===state.sides.b.name)!;
    const wins=fixtureResult(state).wins;
    a.played++;b.played++;
    const row=winner.name===a.team.name?a:b;
    row.wins++;
    a.matchDiff+=wins.a-wins.b;b.matchDiff+=wins.b-wins.a;
    const scores=Object.values(state.scores);
    if(t.scoring?.countback&&state.decider)scores.push(state.decider);
    const [pointsA,pointsB]=scores.reduce(([x,y],score)=>{const [a,b]=outcomePoints(score);return [x+a,y+b];},[0,0]);
    const margin=pointsA-pointsB;
    a.pointDiff+=margin;b.pointDiff-=margin;
    matches.push({a:a.team.name,b:b.team.name,winner:winner.name,pointsA,pointsB});
  }
  for(const row of rows)row.points=t.scoring?poolPoints({...row,losses:row.played-row.wins},t.scoring):row.wins*pointsPerPoolWin;
  if(t.scoring?.countback){
    const entries=rows.map(row=>({...row,id:row.team.name}));
    const seed=JSON.stringify((t.seedOrder??seeded(t.groups)).map(team=>team?.name));
    return leagueStandings(entries,matches,{scoring:t.scoring,complete:fixtures.length>0&&matches.length===fixtures.length,
      lot:lotOrder(entries.map(e=>e.id),seed+":"+pool)}).map(({entry,place,reason})=>({...entry,place,reason}));
  }
  return rows.sort((a,b)=>b.points-a.points||b.matchDiff-a.matchDiff||b.pointDiff-a.pointDiff||a.seed-b.seed);
}

function fixtureLoser(state:FixtureState):FixtureSide|undefined {
  const {clinched}=fixtureResult(state);
  return state.verified&&clinched?state.sides[clinched==="a"?"b":"a"]:undefined;
}
function addThirdPlace(t:Tournament):Tournament{
  if(!t.thirdPlace||t.fixtures.some(f=>f.placement==="third-place"))return t;
  const semis=t.fixtures.filter(f=>f.stage==="semi"),a=semis[0]&&fixtureLoser(semis[0].state),b=semis[1]&&fixtureLoser(semis[1].state);
  if(semis.length!==2||!a||!b||a.name===b.name)return t;
  return {...t,fixtures:[...t.fixtures,{...fixture("BRONZE","final","Third-place playoff",a,b,"a",undefined,t.rules),placement:"third-place"}]};
}
export function stageReady(t:Tournament,stage:Stage) {
  const fixtures=t.fixtures.filter(f=>f.stage===stage);
  return fixtures.length>0&&fixtures.every(f=>!!fixtureWinner(f.state));
}
export function advanceTournament(t:Tournament):Tournament {
  const stage=currentStage(t);
  if(t.format==="round-robin"||stage==="final"||!stageReady(t,stage)) return t;
  if(t.plan){
    const next=t.plan.find(n=>!t.fixtures.some(f=>f.id===n.id));
    const advanced=next?addBracketStage(t,t.plan.filter(n=>n.stage===next.stage)):t;
    return next?.stage==="final"&&advanced!==t?addThirdPlace(advanced):advanced;
  }
  if(stage==="opening"){
    const seed=seeded(t.groups);
    const [a,b]=t.fixtures.filter(f=>f.stage==="opening").map(f=>fixtureWinner(f.state)!);
    return {...t,fixtures:[...t.fixtures,fixture("S1","semi","Semifinal 1",seed[0],a,"a",undefined,t.rules),
      fixture("S2","semi","Semifinal 2",seed[1],b,"a",undefined,t.rules)]};
  }
  if(stage==="pool"){
    const [a1,a2]=standings(t,"A"),[b1,b2]=standings(t,"B");
    return {...t,fixtures:[...t.fixtures,fixture("S1","semi","Semifinal 1",a1.team,b2.team,"a",undefined,t.rules),
      fixture("S2","semi","Semifinal 2",b1.team,a2.team,"a",undefined,t.rules)]};
  }
  const [a,b]=t.fixtures.filter(f=>f.stage==="semi").map(f=>fixtureWinner(f.state)!);
  return addThirdPlace({...t,fixtures:[...t.fixtures,fixture("F1","final","Final",a,b,"a",undefined,t.rules)]});
}

export function tournamentWinner(t:Tournament):FixtureSide|undefined{
  if(t.format==="round-robin")return !t.groupedRoundRobin&&stageReady(t,"pool")?standings(t,"A")[0]?.team:undefined;
  const final=t.fixtures.find(f=>f.stage==="final"&&!f.placement);
  if(t.thirdPlace&&!t.fixtures.some(f=>f.placement==="third-place"&&fixtureWinner(f.state)))return undefined;
  return final&&fixtureWinner(final.state);
}

function playSample(state:FixtureState,winner:Team):FixtureState {
  let next=state;
  if(!next.locked){
    for(const team of teams){
      const lineup=next.submitted[team]??suggestLineup(next,team);
      if(!lineup)return state;
      next=submitLineup(next,team,lineup)??next;
    }
    const locked=lockLineups(next);
    if(!locked)return state;
    next=locked;
  }
  const plan=assignCourts(next);
  if(plan.unplaced.length)return state;
  next=simulateFixture({...next,courts:plan.courts},winner);
  return verifyFixture(next)??next;
}

/** Operator shortcut for fictional entries. Never changes recorded scores; fixtures are rehearsed one at a time. */
export function simulateStage(t:Tournament) {
  const stage=currentStage(t);
  return {...t,fixtures:t.fixtures.map(f=>f.stage===stage&&!fixtureWinner(f.state)?{...f,state:playSample(f.state,f.practiceWinner)}:f)};
}

export function knockoutBracket(event:Tournament) {
  if(event.format==="round-robin")return [];
  const elimination=event.format==="single-elimination";
  const match=(id:string)=>event.fixtures.find(f=>f.id===id);
  const first=match("S1"),second=match("S2");
  type Node={id:string;label:string;round:string;fixture?:TournamentFixture;origins:{label:string;from?:string;winner?:FixtureSide}[]};
  const seed=seeded(event.groups);
  const opening=(id:string,n:number,x:number,y:number):Node=>({id,label:"Opening tie "+n,round:"Opening round",fixture:match(id),
    origins:[{label:"Seed "+(x+1),winner:seed[x]},{label:"Seed "+(y+1),winner:seed[y]}]});
  const fromOpening=(id:string,n:number)=>{const row=match(id);return {label:"Winner of Opening tie "+n,from:id,winner:row&&fixtureWinner(row.state)};};
  const sources:Node[]=event.plan?event.plan.map(node=>({
    id:node.id,label:node.label,round:stageLabels[node.stage],fixture:match(node.id),
    origins:node.origins.map(origin=>{
      const feeder=event.plan!.find(n=>n.id===origin.from);
      const firstStage=event.plan![0].stage;
      return {from:origin.from,winner:bracketSide(event,origin),
        label:origin.qualifier?"Pool "+origin.qualifier.pool+" #"+origin.qualifier.place:
          origin.seed!==undefined?"Seed "+origin.seed+(node.stage!==firstStage?" · Bye":""):"Winner of "+feeder?.label};
    }),
  })):[

    ...(elimination?[opening("Q1",1,3,4),opening("Q2",2,2,5)]:[]),
    {id:"S1",label:"Semifinal 1",round:"Semifinals",fixture:first,origins:elimination?[{label:"Seed 1 · Bye",winner:seed[0]},fromOpening("Q1",1)]:[{label:"Pool A #1"},{label:"Pool B #2"}]},
    {id:"S2",label:"Semifinal 2",round:"Semifinals",fixture:second,origins:elimination?[{label:"Seed 2 · Bye",winner:seed[1]},fromOpening("Q2",2)]:[{label:"Pool B #1"},{label:"Pool A #2"}]},
    {id:"F1",label:"Final",round:"Final",fixture:match("F1"),origins:[
      {label:"Winner of Semifinal 1",from:"S1",winner:first&&fixtureWinner(first.state)},
      {label:"Winner of Semifinal 2",from:"S2",winner:second&&fixtureWinner(second.state)}]},
  ];
  if(event.thirdPlace)sources.push({id:"BRONZE",label:"Third-place playoff",round:"Third place",fixture:match("BRONZE"),origins:[
    {label:"Loser of Semifinal 1",from:"S1",winner:first&&fixtureLoser(first.state)},
    {label:"Loser of Semifinal 2",from:"S2",winner:second&&fixtureLoser(second.state)},
  ]});
  return sources.map(({fixture,origins,...node})=>{
    const result=fixture&&fixtureResult(fixture.state), state=fixture?.state;
    const sides=teams.map((side,index)=>{
      const origin:{label:string;from?:string;winner?:FixtureSide}=origins[index];
      const name=state?.sides[side].name??origin.winner?.name;
      return {name:name??origin.label,source:name||origin.from?origin.label:undefined,from:origin.from,
        score:result?.played?result.wins[side]:undefined,won:!!state?.verified&&result?.clinched===side};
    });
    return {...node,fixture,sides:[sides[0],sides[1]] as [typeof sides[number],typeof sides[number]],
      status:state?.verified?"Verified":result?.complete?"Awaiting verification":result?.played?"In progress":state?"Ready":"Awaiting teams"};
  });
}
