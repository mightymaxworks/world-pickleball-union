import { allocate, type Schedule, type Slot } from "../rehearsal/schedule.ts";
import type { Draw, Entry, Game } from "../rehearsal/draw.ts";
import type { Settings } from "../rehearsal/fixture.ts";
import { outcomeText, outcomeWinner, parseOutcome, type Outcome } from "../tournaments/round-robin.ts";

export const categories = {
  "any-singles": "Any-Player Singles",
  "men-singles": "Men’s Singles",
  "women-singles": "Women’s Singles",
  "men-doubles": "Men’s Doubles",
  "women-doubles": "Women’s Doubles",
  "any-doubles": "Any-Pair Doubles",
  "mixed-doubles": "Mixed Doubles",
} as const;
type Category = keyof typeof categories;
export type Team = "a" | "b";
export const teams = ["a", "b"] as const;
export const teamName = { a: "Manshi", b: "Hive" };
export type MatchSlot = { id: string; category: Category; minAge: number; bestOf: 1 | 3 };
export type Rules = { slots: MatchSlot[]; minRoster: number; maxRoster: number; maxAppearances: number; rest: number; courtCount: number };
export type Player = { id: number; name: string; age: number; photo?: string; gender: "men" | "women" };
export type FixtureSide = { name: string; players: readonly Player[] };
export type Lineup = Record<string, number[]>;
export type FixtureState = {
  rules: Rules;
  sides: Record<Team, FixtureSide>;
  roster: Record<Team, number[]>;
  submitted: Partial<Record<Team, Lineup>>;
  locked: boolean;
  courts: Record<string, Slot>;
  started: string[];
  finishedAt?: Record<string,string>;
  scores: Record<string, Outcome>;
  verified: boolean;
  log: string[];
};
export const slotName = (s: MatchSlot) => categories[s.category] + (s.minAge ? " · " + s.minAge + "+" : " · All Ages");
export const seats = (s: MatchSlot) => s.category.endsWith("singles") ? 1 : 2;
export const manshiRules = (): Rules => ({
  minRoster: 6, maxRoster: 12, maxAppearances: 2, rest: 15, courtCount: 3,
  slots: [
    { id: "m1", category: "men-doubles", minAge: 35, bestOf: 1 },
    { id: "m2", category: "men-doubles", minAge: 19, bestOf: 1 },
    { id: "m3", category: "women-doubles", minAge: 19, bestOf: 1 },
    { id: "m4", category: "any-doubles", minAge: 19, bestOf: 1 },
    { id: "m5", category: "mixed-doubles", minAge: 35, bestOf: 1 },
  ],
});
const namesByTeam = {
  a: ["Kai Lin", "Ben Zhou", "Leon Wu", "Jay Li", "Aaron Shen", "Leo Gao", "Mei Sun", "Lina Yang", "Wen Yu", "Eva Liu", "An Chen", "June Xu"],
  b: ["Ravi Tan", "Jin Lim", "Oliver Ong", "Ren Goh", "Noah Teo", "Sam Lee", "Priya Ho", "Sofia Koh", "Grace Ng", "Leah Wong", "Ava Chua", "Hana Sim"],
};
export const practicePlayers = Object.fromEntries(teams.map((team, n) => [team, namesByTeam[team].map((name, i): Player => ({
  id: n * 12 + i + 1, name, age: [41, 38, 36, 29, 24, 21][i % 6],
  gender: i < 6 ? "men" : "women",
}))])) as Record<Team, Player[]>;
const defaultSides = { a: {name:teamName.a, players:practicePlayers.a}, b: {name:teamName.b, players:practicePlayers.b} };
export const playerName = (state: FixtureState, team: Team, id: number) => state.sides[team].players.find(p => p.id === id)?.name ?? "Not assigned";
export function newFixture(rules = manshiRules(), sides: Record<Team, FixtureSide> = defaultSides): FixtureState {
  return { rules, sides, roster: { a: sides.a.players.map(p => p.id), b: sides.b.players.map(p => p.id) },
    submitted: {}, locked: false, courts: {}, started: [], scores: {}, verified: false, log: [] };
}
const inRange = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
export function rulesIssue(r: Rules): string | undefined {
  if (r.slots.length < 3 || r.slots.length > 30) return "Use between 3 and 30 match slots.";
  if (new Set(r.slots.map(s => s.id)).size !== r.slots.length || r.slots.some(s => !Object.hasOwn(categories, s.category) || !inRange(s.minAge, 0, 99) || ![1, 3].includes(s.bestOf))) return "Check the match slots and age limits.";
  if (!inRange(r.minRoster, 1, 12) || !inRange(r.maxRoster, r.minRoster, 12)) return "The roster range must be between 1 and 12 for these sample rosters.";
  if (!inRange(r.maxAppearances, 0, 30) || !inRange(r.rest, 0, 60) || !inRange(r.courtCount, 1, 12)) return "Check the appearance limit, court count and rest interval.";
  if (r.maxAppearances && r.slots.reduce((sum, s) => sum + seats(s), 0) > r.maxRoster * r.maxAppearances) return "There aren’t enough roster places for this appearance limit.";
}
const requiredGender = (s: MatchSlot, i: number) =>
  s.category.startsWith("men-") ? "men" : s.category.startsWith("women-") ? "women" : s.category === "mixed-doubles" ? (i === 0 ? "men" : "women") : null;
const eligible = (p: Player, s: MatchSlot, i: number) => p.age >= s.minAge && (!requiredGender(s, i) || p.gender === requiredGender(s, i));
export function lineupCandidates(state: FixtureState, team: Team, slot: MatchSlot, position: number): Player[] {
  return state.sides[team].players.filter(p => state.roster[team].includes(p.id) && eligible(p, slot, position));
}

export function lineupIssues(state: FixtureState, team: Team, lineup: Lineup): string[] {
  const roster = state.sides[team].players.filter(p => state.roster[team].includes(p.id));
  const errors: string[] = [];
  const {rules} = state;
  if (!inRange(roster.length, rules.minRoster, rules.maxRoster)) errors.push("Select "+rules.minRoster+"–"+rules.maxRoster+" players on this roster.");
  const count = new Map<number, number>();
  for (const slot of rules.slots) {
    const ids = lineup[slot.id] ?? [], label = slotName(slot);
    if (ids.length !== seats(slot) || ids.some(id => !id)) { errors.push("Fill every player position in "+label+"."); continue; }
    if (new Set(ids).size !== ids.length) errors.push("Choose two different players for "+label+".");
    ids.forEach((id, index) => {
      const p = roster.find(player => player.id === id);
      if (!p || !eligible(p, slot, index)) errors.push((p?.name ?? "This player")+" isn’t eligible for position "+(index+1)+" in "+label+".");
      count.set(id, (count.get(id) ?? 0)+1);
    });
  }
  if (rules.maxAppearances) for (const [id, n] of count) if (n > rules.maxAppearances)
    errors.push(playerName(state, team, id)+" exceeds the "+rules.maxAppearances+"-match appearance limit.");
  return errors;
}

export function suggestLineup(state: FixtureState, team: Team): Lineup | undefined {
  const positions = state.rules.slots.flatMap(slot => Array.from({length: seats(slot)}, (_, index) => ({
    id: slot.id, index, candidates: lineupCandidates(state, team, slot, index),
  }))).sort((a, b) => a.candidates.length - b.candidates.length);
  const assigned: Lineup = Object.fromEntries(state.rules.slots.map(s => [s.id, Array(seats(s)).fill(0)]));
  const used = new Map<number, number>();
  const cap = state.rules.maxAppearances || state.rules.slots.length;
  let attempts = 0;
  function fill(index: number): boolean {
    if (index === positions.length) return true;
    if (++attempts > 16000) return false;
    const {id, index: seat, candidates} = positions[index];
    for (const {id: player} of [...candidates].sort((a,b) => (used.get(a.id) ?? 0)-(used.get(b.id) ?? 0))) {
      const count = used.get(player) ?? 0;
      if (count >= cap || assigned[id].includes(player)) continue;
      assigned[id][seat] = player;
      used.set(player, count+1);
      if (fill(index+1)) return true;
      used.set(player, count);
      assigned[id][seat] = 0;
    }
    return false;
  }
  return fill(0) && !lineupIssues(state,team,assigned).length ? assigned : undefined;
}

export function submitLineup(state: FixtureState, team: Team, lineup: Lineup): FixtureState | undefined {
  if (state.locked || rulesIssue(state.rules) || lineupIssues(state,team,lineup).length) return;
  const saved = Object.fromEntries(state.rules.slots.map(s => [s.id,[...lineup[s.id]]]));
  return {...state, submitted: {...state.submitted, [team]:saved}};
}
export function lockLineups(state: FixtureState): FixtureState | undefined {
  if (state.locked || teams.some(t => !state.submitted[t] || lineupIssues(state,t,state.submitted[t]!).length)) return;
  return {...state, locked:true, log:[...state.log,"Both lineups locked and revealed."]};
}

export function assignCourts(state: FixtureState, preserve = true) {
  const games: Game[] = [];
  const entries = new Map<string, Entry>();
  state.rules.slots.forEach((s,i) => {
    const side = (t: Team) => {
      const id = s.id+"-"+t;
      entries.set(id,{id,name:state.sides[t].name,players:state.submitted[t]?.[s.id]??[],seed:t==="a"?1:2});
      return {type:"entry" as const,id};
    };
    games.push({id:s.id,number:i+1,division:"team",stage:"Fixture",round:1,a:side("a"),b:side("b"),team:false,bestOf:s.bestOf});
  });
  const draw: Draw = {divisions:[{id:"team",name:"Team fixture",format:"round-robin",unit:"doubles",entries:[],groups:[]}],
    games, groups:[],byId:new Map(games.map(game=>[game.id,game])),groupById:new Map(),entries};
  const settings: Settings = {courtCount:state.rules.courtCount, opening:9*60, closing:20*60, minutes:20, rest:state.rules.rest,
    blocks:[],extraMinutes:Object.fromEntries(state.rules.slots.filter(s=>s.bestOf===3).map(s=>[s.id+".0",20]))};
  const prior: Schedule = {slots:new Map(Object.values(state.courts).filter(s => preserve && state.started.includes(s.game)).map(s=>[s.id,{...s,pinned:true}])),unplaced:[]};
  const schedule = allocate({name:"Team fixture",divisions:draw.divisions,days:["2027-01-01"],courts:[],participants:24,notes:[],settings},draw,new Map(),settings,prior);
  return {courts:Object.fromEntries([...schedule.slots.values()].map(slot=>[slot.game,slot])), unplaced:schedule.unplaced};
}

export function substitute(state: FixtureState, team: Team, slotId: string, lineup: Lineup, reason: string): FixtureState | undefined {
  const previous=state.submitted[team];
  if (!state.locked || !previous || !reason.trim() || state.started.includes(slotId) || !state.rules.slots.some(s => s.id===slotId) ||
    !lineup[slotId] || state.rules.slots.some(s=>s.id!==slotId && (lineup[s.id]??[]).join()!==previous[s.id].join()) ||
    lineup[slotId].join()===previous[slotId].join() || lineupIssues(state,team,lineup).length) return;
  const slot=state.rules.slots.find(s=>s.id===slotId)!;
  const revised={...state,submitted:{...state.submitted,[team]:{...previous,[slotId]:[...lineup[slotId]]}},
    log:[...state.log,state.sides[team].name+" substitution · "+slotName(slot)+" · "+previous[slotId].map(p=>playerName(state, team,p)).join(" / ")+" → "+
      lineup[slotId].map(p=>playerName(state, team,p)).join(" / ")+" · "+reason.trim()]};
  if (!Object.keys(state.courts).length) return revised;
  const {courts,unplaced}=assignCourts(revised);
  // Existing starts keep their assignments. A substitution clears or moves future assignments where needed.
  if (unplaced.some(issue=>state.started.includes(issue.game))) return;
  return {...revised,courts};
}

// Used by the rehearsal and the saved pilot. The saved service additionally
// validates other fixtures, other divisions and the venue plan.
export function shiftFixtureCourts(state:FixtureState,match:string,delay:number){
  const anchor=state.courts[match];
  const locked=(id:string)=>state.started.includes(id)||!!state.scores[id];
  const fail=(status:number,error:string)=>({ok:false as const,status,error});
  if(!anchor||locked(match))return fail(409,"Choose the first upcoming match to delay.");
  if(!Number.isInteger(delay)||delay<1||delay>180)return fail(422,"Choose a delay between 1 and 180 minutes.");
  const courts={...state.courts},changes:string[]=[];
  for(const [id,s] of Object.entries(courts).sort(([,a],[,b])=>a.start-b.start)){
    if(s.court!==anchor.court||s.day!==anchor.day||s.start<anchor.start)continue;
    if(locked(id))return fail(409,"A later match on this court is already locked.");
    if(s.start+delay+s.minutes>1200)return fail(422,"The delayed matches would finish outside team tournament hours.");
    courts[id]={...s,start:s.start+delay};changes.push(id);
  }
  const players=(id:string)=>teams.flatMap(side=>state.submitted[side]?.[id]??[]);
  for(const id of changes)for(const [other,b] of Object.entries(courts)){
    if(id===other)continue;
    const a=courts[id],as=a.day*1440+a.start,bs=b.day*1440+b.start;
    const overlap=(rest:number)=>as<bs+b.minutes+rest&&bs<as+a.minutes+rest;
    if(a.court===b.court&&overlap(0)||players(id).some(p=>players(other).includes(p))&&overlap(state.rules.rest))
      return fail(409,"Court or player conflict across fixture windows.");
  }
  return {ok:true as const,courts,changes};
}

export function startMatch(state: FixtureState, id: string): FixtureState | undefined {
  if (!state.locked || !state.courts[id] || state.started.includes(id)) return;
  const players = (slot:string) => teams.flatMap(team=>state.submitted[team]?.[slot]??[]);
  if (state.started.some(active=>!state.scores[active] && (state.courts[active].court===state.courts[id].court ||
    players(active).some(p=>players(id).includes(p))))) return;
  return {...state,started:[...state.started,id]};
}
export function saveScore(state: FixtureState, id:string, outcome:Outcome, reason=""): FixtureState | undefined {
  const slot=state.rules.slots.find(s=>s.id===id), before=state.scores[id];
  if (!slot || !state.started.includes(id) || before && !reason.trim()) return;
  const score=parseOutcome(outcome,slot.bestOf);
  if (!score) return;
  return {...state,scores:{...state.scores,[id]:score},verified:false,
    log:before?[...state.log,"Score corrected · "+slotName(slot)+" · "+outcomeText(before)+" → "+outcomeText(score)+" · "+reason.trim()]:state.log};
}
export function fixtureResult(state: FixtureState) {
  const wins={a:0,b:0};
  for (const score of Object.values(state.scores)) wins[outcomeWinner(score)]++;
  const played=wins.a+wins.b, total=state.rules.slots.length;
  const clinched:Team|undefined=wins.a>total/2?"a":wins.b>total/2?"b":undefined;
  return {wins,played,total,clinched,complete:played===total};
}
export function winningPlayers(state:FixtureState,id:string):Player[]{
  const outcome=state.scores[id];
  if(!outcome||outcome.kind==="walkover")return [];
  const team=outcomeWinner(outcome);
  const roster=state.sides[team].players;
  return (state.submitted[team]?.[id]??[]).flatMap(id=>{
    const player=roster.find(p=>p.id===id);
    return player?[player]:[];
  });
}
export function verifyFixture(state:FixtureState):FixtureState|undefined {
  const result=fixtureResult(state);
  if (!result.complete || !result.clinched || state.verified) return;
  return {...state,verified:true,log:[...state.log,"Rehearsal result verified · "+state.sides[result.clinched].name+" · "+result.wins.a+"–"+result.wins.b]};
}

/** Simulate only assigned, unfinished matches via the same start and score rules as manual play. */
export function simulateFixture(state: FixtureState, preferred: Team = "a"): FixtureState {
  let next=state;
  const ordered=[...state.rules.slots].sort((a,b)=>Number(state.started.includes(b.id))-Number(state.started.includes(a.id))||
    (state.courts[a.id]?.start??Infinity)-(state.courts[b.id]?.start??Infinity));
  for(const slot of ordered){
    if(next.scores[slot.id]||!next.courts[slot.id]) continue;
    if(!next.started.includes(slot.id)) next=startMatch(next,slot.id)??next;
    const winner=state.rules.slots.indexOf(slot)%2===0?preferred:preferred==="a"?"b":"a";
    const game:[number,number]=winner==="a"?[11,7]:[7,11];
    const outcome:Outcome=slot.bestOf===1?{kind:"score",a:game[0],b:game[1]}:{kind:"series",games:[game,game]};
    next=saveScore(next,slot.id,outcome)??next;
  }
  return next;
}
