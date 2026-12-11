import { outcomePoints } from "../tournaments/round-robin.ts";
import { assignCourts, fixtureResult, lockLineups, manshiRules, newFixture, practicePlayers, simulateFixture, submitLineup,
  suggestLineup, teams, verifyFixture, type FixtureSide, type FixtureState, type Rules, type Team } from "./fixture.ts";

export const tournamentFormat = "Pools + knockout";
export const pointsPerPoolWin=3;
export const poolNames=["A","B"] as const;
export type Pool = typeof poolNames[number];
export type Stage = "pool" | "semi" | "final";
const extraNames=["Summit","River","Metro","Horizon"] as const;
const given=["Alex","Dylan","Evan","Jin","Max","Sam","Amara","Lina","Maya","Nina","Sofia","Tara"];
const field: readonly FixtureSide[]=[newFixture().sides.a,newFixture().sides.b,...extraNames.map((name,index)=>({name,players:practicePlayers.a.map((player,i)=>({
  ...player,id:(index+2)*12+i+1,name:given[i]+" "+["Chen","Tan","Park","Lim"][index],
}))}))];
export const pools: Readonly<Record<Pool,readonly FixtureSide[]>>={A:[field[0],field[2],field[3]],B:[field[1],field[4],field[5]]};

export type TournamentFixture = { id:string; stage:Stage; label:string; pool?:Pool; practiceWinner:Team; state:FixtureState };
export type Tournament = { rules?:Rules; groups:Readonly<Record<Pool,readonly FixtureSide[]>>; fixtures:TournamentFixture[] };
function fixture(id:string,stage:Stage,label:string,a:FixtureSide,b:FixtureSide,practiceWinner:Team="a",pool?:Pool,rules?:Rules):TournamentFixture{
  return {id,stage,label,pool,practiceWinner,state:newFixture(rules,{a,b})};
}
export function newTournament(groups=pools,rules=manshiRules()):Tournament {
  return {rules,groups,fixtures:poolNames.flatMap(pool=>{
    const [a,b,c]=groups[pool];
    return [fixture(pool+"1","pool","Pool "+pool+" · Round 1",a,b,"a",pool,rules),
      fixture(pool+"2","pool","Pool "+pool+" · Round 2",b,c,"a",pool,rules),
      fixture(pool+"3","pool","Pool "+pool+" · Round 3",a,c,"a",pool,rules)];
  })};
}
export function currentStage(t:Tournament):Stage {
  return t.fixtures.some(f=>f.stage==="final")?"final":t.fixtures.some(f=>f.stage==="semi")?"semi":"pool";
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
  const rows=t.groups[pool].map((team,index)=>({team,seed:index+1,played:0,wins:0,points:0,matchDiff:0,pointDiff:0}));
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
  return fixtures.length===(stage==="pool"?6:stage==="semi"?2:1)&&fixtures.every(f=>!!fixtureWinner(f.state));
}
export function advanceTournament(t:Tournament):Tournament {
  const stage=currentStage(t);
  if(stage==="final"||!stageReady(t,stage)) return t;
  if(stage==="pool"){
    const [a1,a2]=standings(t,"A"),[b1,b2]=standings(t,"B");
    return {...t,fixtures:[...t.fixtures,fixture("S1","semi","Semifinal 1",a1.team,b2.team,"a",undefined,t.rules),
      fixture("S2","semi","Semifinal 2",b1.team,a2.team,"a",undefined,t.rules)]};
  }
  const [a,b]=t.fixtures.filter(f=>f.stage==="semi").map(f=>fixtureWinner(f.state)!);
  return {...t,fixtures:[...t.fixtures,fixture("F1","final","Final",a,b,"a",undefined,t.rules)]};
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
  const match=(id:string)=>event.fixtures.find(f=>f.id===id);
  const first=match("S1"),second=match("S2");
  const sources=[
    {id:"S1",label:"Semifinal 1",round:"Semifinals",fixture:first,origins:[{label:"Pool A #1"},{label:"Pool B #2"}]},
    {id:"S2",label:"Semifinal 2",round:"Semifinals",fixture:second,origins:[{label:"Pool B #1"},{label:"Pool A #2"}]},
    {id:"F1",label:"Final",round:"Final",fixture:match("F1"),origins:[
      {label:"Winner of Semifinal 1",from:"S1",winner:first&&fixtureWinner(first.state)},
      {label:"Winner of Semifinal 2",from:"S2",winner:second&&fixtureWinner(second.state)}]},
  ] satisfies {id:string;label:string;round:string;fixture?:TournamentFixture;origins:{label:string;from?:string;winner?:FixtureSide}[]}[];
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
