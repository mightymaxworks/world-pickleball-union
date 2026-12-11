import { outcomePoints } from "../tournaments/round-robin.ts";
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
export const teamFixtureCount=(format:TeamFormat)=>format==="round-robin"?15:format==="single-elimination"?5:9;
export const pointsPerPoolWin=3;
export const poolNames=["A","B"] as const;
export type Pool = typeof poolNames[number];
export type Stage = "pool" | "opening" | "semi" | "final";
const extraNames=["Summit","River","Metro","Horizon"] as const;
const given=["Alex","Dylan","Evan","Jin","Max","Sam","Amara","Lina","Maya","Nina","Sofia","Tara"];
const field: readonly FixtureSide[]=[newFixture().sides.a,newFixture().sides.b,...extraNames.map((name,index)=>({name,players:practicePlayers.a.map((player,i)=>({
  ...player,id:(index+2)*12+i+1,name:given[i]+" "+["Chen","Tan","Park","Lim"][index],
}))}))];
export const pools: Readonly<Record<Pool,readonly FixtureSide[]>>={A:[field[0],field[2],field[3]],B:[field[1],field[4],field[5]]};

export type TournamentFixture = { id:string; stage:Stage; label:string; pool?:Pool; practiceWinner:Team; state:FixtureState };
export type Tournament = { rules?:Rules; format?:TeamFormat; groups:Readonly<Record<Pool,readonly FixtureSide[]>>; fixtures:TournamentFixture[] };
function fixture(id:string,stage:Stage,label:string,a:FixtureSide,b:FixtureSide,practiceWinner:Team="a",pool?:Pool,rules?:Rules):TournamentFixture{
  return {id,stage,label,pool,practiceWinner,state:newFixture(rules,{a,b})};
}
const seeded=(groups:Tournament["groups"])=>[groups.A[0],groups.B[0],groups.B[1],groups.A[1],groups.A[2],groups.B[2]];
export const competitionPools=(format:TeamFormat):readonly Pool[]=>format==="round-robin"?["A"]:format==="pools-knockout"?poolNames:[];
export function newTournament(groups=pools,rules=manshiRules(),format:TeamFormat=defaultTeamFormat):Tournament {
  const seed=seeded(groups);
  if(format==="single-elimination")return {rules,format,groups,fixtures:[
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
  return {rules,format,groups,fixtures:poolNames.flatMap(pool=>{
    const [a,b,c]=groups[pool];
    return [fixture(pool+"1","pool","Pool "+pool+" · Round 1",a,b,"a",pool,rules),
      fixture(pool+"2","pool","Pool "+pool+" · Round 2",b,c,"a",pool,rules),
      fixture(pool+"3","pool","Pool "+pool+" · Round 3",a,c,"a",pool,rules)];
  })};
}
export function currentStage(t:Tournament):Stage {
  return t.fixtures.some(f=>f.stage==="final")?"final":t.fixtures.some(f=>f.stage==="semi")?"semi":t.format==="single-elimination"?"opening":"pool";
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
  const rows=(t.format==="round-robin"?pool==="A"?seeded(t.groups):[]:t.groups[pool]).map((team,index)=>({team,seed:index+1,played:0,wins:0,points:0,matchDiff:0,pointDiff:0}));
  for(const {state} of t.fixtures.filter(f=>f.pool===pool)){
    const winner=fixtureWinner(state);
    if(!winner)continue;
    const a=rows.find(row=>row.team.name===state.sides.a.name)!,b=rows.find(row=>row.team.name===state.sides.b.name)!;
    const wins=fixtureResult(state).wins;
    a.played++;b.played++;
    const row=winner.name===a.team.name?a:b;
    row.wins++;row.points+=pointsPerPoolWin;
    a.matchDiff+=wins.a-wins.b;b.matchDiff+=wins.b-wins.a;
    const margin=Object.values(state.scores).reduce((sum,score)=>{const [x,y]=outcomePoints(score);return sum+x-y;},0);
    a.pointDiff+=margin;b.pointDiff-=margin;
  }
  return rows.sort((a,b)=>b.points-a.points||b.matchDiff-a.matchDiff||b.pointDiff-a.pointDiff||a.seed-b.seed);
}

export function stageReady(t:Tournament,stage:Stage) {
  const fixtures=t.fixtures.filter(f=>f.stage===stage);
  return fixtures.length===(stage==="pool"?t.format==="round-robin"?15:6:stage==="semi"||stage==="opening"?2:1)&&fixtures.every(f=>!!fixtureWinner(f.state));
}
export function advanceTournament(t:Tournament):Tournament {
  const stage=currentStage(t);
  if(t.format==="round-robin"||stage==="final"||!stageReady(t,stage)) return t;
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
  return {...t,fixtures:[...t.fixtures,fixture("F1","final","Final",a,b,"a",undefined,t.rules)]};
}

export function tournamentWinner(t:Tournament):FixtureSide|undefined{
  if(t.format==="round-robin")return stageReady(t,"pool")?standings(t,"A")[0]?.team:undefined;
  const final=t.fixtures.find(f=>f.stage==="final");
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
  const sources:Node[]=[
    ...(elimination?[opening("Q1",1,3,4),opening("Q2",2,2,5)]:[]),
    {id:"S1",label:"Semifinal 1",round:"Semifinals",fixture:first,origins:elimination?[{label:"Seed 1 · Bye",winner:seed[0]},fromOpening("Q1",1)]:[{label:"Pool A #1"},{label:"Pool B #2"}]},
    {id:"S2",label:"Semifinal 2",round:"Semifinals",fixture:second,origins:elimination?[{label:"Seed 2 · Bye",winner:seed[1]},fromOpening("Q2",2)]:[{label:"Pool B #1"},{label:"Pool A #2"}]},
    {id:"F1",label:"Final",round:"Final",fixture:match("F1"),origins:[
      {label:"Winner of Semifinal 1",from:"S1",winner:first&&fixtureWinner(first.state)},
      {label:"Winner of Semifinal 2",from:"S2",winner:second&&fixtureWinner(second.state)}]},
  ];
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
