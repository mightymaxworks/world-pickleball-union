import {rotationScheduleIssue,type RotationRound,type RotationMatch} from "./rotational-doubles.ts";

type Side=readonly [string,string];
export type RotationScore={round:number;sideA:Side;sideB:Side;games:readonly (readonly [number,number])[]};
export type RotationTieBreak="wins"|"win-rate"|"point-difference"|"point-difference-per-match"|"points-for"|"points-for-per-match";
export type RotationStanding={player:string;rank:number|null;played:number;wins:number;losses:number;gamesFor:number;gamesAgainst:number;pointsFor:number;pointsAgainst:number;pointDifference:number};
export type RotationStandingsResult={status:"ready";standings:RotationStanding[];scoredMatches:number;totalMatches:number}|{status:"invalid";reason:string};
export const defaultRotationTieBreaks:readonly RotationTieBreak[]=["win-rate","point-difference-per-match","points-for-per-match"];
const supported=new Set<RotationTieBreak>(["wins","win-rate","point-difference","point-difference-per-match","points-for","points-for-per-match"]);
// Ignore court and player order within a side: reassignment must not change
// scores. Ordered sides are intentional because games are oriented A/B.
// Persistence must bind these identities to immutable fixture IDs and revisions.
function fixtureKey(round:number,match:{sideA:Side;sideB:Side}){
  return JSON.stringify([round,[...match.sideA].sort(),[...match.sideB].sort()]);
}
const invalid=(reason:string):RotationStandingsResult=>({status:"invalid",reason});
function compare(a:RotationStanding,b:RotationStanding,tie:RotationTieBreak){
  const ratio=(x:number,y:number)=>y*a.played-x*b.played;
  switch(tie){
    case "wins":return b.wins-a.wins;
    case "win-rate":return ratio(a.wins,b.wins);
    case "point-difference":return b.pointDifference-a.pointDifference;
    case "point-difference-per-match":return ratio(a.pointDifference,b.pointDifference);
    case "points-for":return b.pointsFor-a.pointsFor;
    case "points-for-per-match":return ratio(a.pointsFor,b.pointsFor);
  }
}
/** Derive personal league standings from current confirmed fixture scores.
 * Does not publish results, award official ranking points, mutate a schedule,
 * or assume a scoring target. Match-score format validation belongs to the
 * score entry service. Here each completed game and match must be decisive.
 */
export function calculateRotationStandings(
  players:readonly string[],courts:number,rounds:readonly RotationRound[],
  scores:readonly RotationScore[],tieBreaks:readonly RotationTieBreak[]=defaultRotationTieBreaks
):RotationStandingsResult {
  const issue=rotationScheduleIssue(players,courts,rounds);
  if(issue)return invalid(issue);
  if(!tieBreaks.length||new Set(tieBreaks).size!==tieBreaks.length||tieBreaks.some(t=>!supported.has(t)))return invalid("Choose valid, distinct standings rules.");
  const fixtures=new Map<string,RotationMatch>();
  for(const round of rounds)for(const match of round.matches)fixtures.set(fixtureKey(round.number,match),match);
  const rows=new Map<string,RotationStanding>(players.map(player=>[player,{player,rank:null,played:0,wins:0,losses:0,gamesFor:0,gamesAgainst:0,pointsFor:0,pointsAgainst:0,pointDifference:0}]));
  const recorded=new Set<string>();
  for(const score of scores){
    const key=fixtureKey(score.round,score),match=fixtures.get(key);
    if(!match||recorded.has(key))return invalid("A score does not match a unique scheduled fixture.");
    recorded.add(key);
    if(!score.games.length||score.games.length>9||score.games.some(g=>g.length!==2||g.some(n=>!Number.isSafeInteger(n)||n<0||n>999)||g[0]===g[1]))return invalid("Enter decisive, valid game scores.");
    const aGames=score.games.filter(g=>g[0]>g[1]).length,bGames=score.games.length-aGames;
    if(aGames===bGames)return invalid("The match must have a winner.");
    const aPoints=score.games.reduce((sum,g)=>sum+g[0],0),bPoints=score.games.reduce((sum,g)=>sum+g[1],0);
    for(const [side,scored,conceded,gamesFor,gamesAgainst] of [[match.sideA,aPoints,bPoints,aGames,bGames],[match.sideB,bPoints,aPoints,bGames,aGames]] as const){
      for(const player of side){
        const row=rows.get(player)!;row.played++;row.wins+=Number(gamesFor>gamesAgainst);row.losses+=Number(gamesFor<gamesAgainst);
        row.gamesFor+=gamesFor;row.gamesAgainst+=gamesAgainst;row.pointsFor+=scored;row.pointsAgainst+=conceded;row.pointDifference+=scored-conceded;
      }
    }
  }
  function sportingCompare(a:RotationStanding,b:RotationStanding){
    // Unplayed participants appear below participants with results, regardless
    // of rule order; they do not receive a competitive rank.
    if(Boolean(a.played)!==Boolean(b.played))return a.played?-1:1;
    for(const tie of tieBreaks){const order=compare(a,b,tie);if(order)return order;}
    return 0;
  }
  const standings=[...rows.values()].sort((a,b)=>sportingCompare(a,b)||(a.player<b.player?-1:a.player>b.player?1:0));
  for(let i=0;i<standings.length;i++){
    const row=standings[i];
    if(row.played)row.rank=i&&sportingCompare(standings[i-1],row)===0?standings[i-1].rank:i+1;
  }
  return {status:"ready",standings,scoredMatches:recorded.size,totalMatches:fixtures.size};
}
