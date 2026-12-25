import {competitionLevels,parseCommunityPolicy,type CompetitionLevel,type CommunityPolicy} from "./policy.ts";

// Deliberately simulation-only: callers cannot create real awards with this
// function. Future service must construct facts from a verified result edition,
// authenticate organisation/season membership, exclude protected/test events
// from live award issuance, and reconcile all divisions before granting points.
type PreviewInput = {
  mode:"fictional-preview"; level:CompetitionLevel; policy:CommunityPolicy;
  players: readonly {id:string; attended:boolean; placement?:1|2|3}[];
  matches: readonly {id:string; left:readonly string[]; right:readonly string[];
    result:"left"|"right"|"walkover"|"cancelled"}[];
};
type PreviewRow = {playerId:string;participation:number;wins:number;scoredWins:number;
  winPoints:number;placementPoints:number;seasonPoints:number;walletPoints:number};
type PreviewResult = {status:"preview";rows:PreviewRow[];policyVersion:number;releaseEligible:false} |
  {status:"invalid";reason:string;releaseEligible:false};
const validId=(x:unknown):x is string=>typeof x==="string" && /^[A-Za-z0-9:_-]{1,128}$/.test(x);
const invalid=(reason:string):PreviewResult=>({status:"invalid",reason,releaseEligible:false});
export function previewCommunityCompetition(input:PreviewInput):PreviewResult {
  if (!input || input.mode!=="fictional-preview" || !competitionLevels.includes(input.level))
    return invalid("Use the fictional competition preview.");
  const policy=parseCommunityPolicy(input.policy);
  if (!policy || !Array.isArray(input.players) || input.players.length<2 || input.players.length>300 ||
    !Array.isArray(input.matches) || input.matches.length>10000) return invalid("Invalid rules or field.");
  const players=new Map<string,{attended:boolean;placement?:1|2|3;wins:number;played:number}>();
  for(const player of input.players){
    if (!player || !validId(player.id) || players.has(player.id) || typeof player.attended!=="boolean" ||
      (player.placement!==undefined && ![1,2,3].includes(player.placement))) return invalid("Invalid or duplicate player.");
    players.set(player.id,{attended:player.attended,placement:player.placement,wins:0,played:0});
  }
  const seen=new Set<string>();
  for(const match of input.matches){
    if(!match || !validId(match.id) || seen.has(match.id) || !Array.isArray(match.left) || !Array.isArray(match.right) ||
      ![1,2].includes(match.left.length) || match.left.length!==match.right.length ||
      !["left","right","walkover","cancelled"].includes(match.result)) return invalid("Invalid or duplicate match.");
    seen.add(match.id);
    const ids=[...match.left,...match.right];
    if(new Set(ids).size!==ids.length || ids.some(id=>!players.has(id))) return invalid("Invalid match participants.");
    if(match.result==="walkover"||match.result==="cancelled")continue;
    if(ids.some(id=>!players.get(id)!.attended))return invalid("A completed match contains an unconfirmed attendee.");
    for(const id of ids) players.get(id)!.played++;
    for(const id of match.result==="left"?match.left:match.right)players.get(id)!.wins++;
  }
  const rule=policy.levels[input.level];
  const rows:PreviewRow[]=[];
  for(const [id,p] of players){
    if(p.placement!==undefined && (!p.attended || p.played===0))return invalid("Placement requires verified play.");
    // Attendance alone does not yield a competitive participation award in this
    // preview; the community attendance service has a distinct future rule.
    const participation=p.attended && p.played>0?rule.participation:0;
    const scoredWins=Math.min(p.wins,rule.maxScoredWins??p.wins);
    const winPoints=scoredWins*rule.win;
    const placementPoints=p.placement?rule.placements[p.placement-1]:0;
    const total=participation+winPoints+placementPoints;
    rows.push({playerId:id,participation,wins:p.wins,scoredWins,winPoints,placementPoints,
      seasonPoints:total,walletPoints:total});
  }
  return {status:"preview",rows,policyVersion:policy.version,releaseEligible:false};
}
