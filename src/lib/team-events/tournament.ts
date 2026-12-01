import { outcomePoints } from "../tournaments/round-robin.ts";
import { assignCourts, fixtureResult, lockLineups, newFixture, practicePlayers, simulateFixture, submitLineup,
  suggestLineup, teams, verifyFixture, type FixtureSide, type FixtureState, type Team } from "./fixture.ts";

export const tournamentFormat = "Pools + knockout";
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
export type Tournament = { fixtures:TournamentFixture[] };
function fixture(id:string,stage:Stage,label:string,a:FixtureSide,b:FixtureSide,practiceWinner:Team="a",pool?:Pool):TournamentFixture{
  return {id,stage,label,pool,practiceWinner,state:newFixture(undefined,{a,b})};
}
export function newTournament():Tournament {
  return {fixtures:poolNames.flatMap(pool=>{
    const [a,b,c]=pools[pool];
    return [fixture(pool+"1","pool","Pool "+pool+" · Round 1",a,b,"a",pool),
      fixture(pool+"2","pool","Pool "+pool+" · Round 2",b,c,"a",pool),
      fixture(pool+"3","pool","Pool "+pool+" · Round 3",a,c,"a",pool)];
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
  if(!match||fixtureLocked(t,match)||match.state.sides!==state.sides)return t;
  return {fixtures:t.fixtures.map(f=>f===match?{...f,state}:f)};
}
export function fixtureWinner(state:FixtureState):FixtureSide|undefined {
  const {clinched}=fixtureResult(state);
  return state.verified&&clinched?state.sides[clinched]:undefined;
}

export function standings(t:Tournament,pool:Pool) {
  const rows=pools[pool].map((team,index)=>({team,seed:index+1,played:0,wins:0,matchDiff:0,pointDiff:0}));
  for(const {state} of t.fixtures.filter(f=>f.pool===pool)){
    const winner=fixtureWinner(state);
    if(!winner)continue;
    const a=rows.find(row=>row.team===state.sides.a)!,b=rows.find(row=>row.team===state.sides.b)!;
    const wins=fixtureResult(state).wins;
    a.played++;b.played++;
    a.wins+=Number(winner===a.team);b.wins+=Number(winner===b.team);
    a.matchDiff+=wins.a-wins.b;b.matchDiff+=wins.b-wins.a;
    const margin=Object.values(state.scores).reduce((sum,score)=>{const [x,y]=outcomePoints(score);return sum+x-y;},0);
    a.pointDiff+=margin;b.pointDiff-=margin;
  }
  return rows.sort((a,b)=>b.wins-a.wins||b.matchDiff-a.matchDiff||b.pointDiff-a.pointDiff||a.seed-b.seed);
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
    return {fixtures:[...t.fixtures,fixture("S1","semi","Semifinal 1",a1.team,b2.team),
      fixture("S2","semi","Semifinal 2",b1.team,a2.team)]};
  }
  const [a,b]=t.fixtures.filter(f=>f.stage==="semi").map(f=>fixtureWinner(f.state)!);
  return {fixtures:[...t.fixtures,fixture("F1","final","Final",a,b)]};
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
  return {fixtures:t.fixtures.map(f=>f.stage===stage&&!fixtureWinner(f.state)?{...f,state:playSample(f.state,f.practiceWinner)}:f)};
}
