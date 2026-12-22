import type {ReservedRotationDesk} from "./rotation-score-desk.ts";

// Explicit, name-only final sporting projection shared by both publication
// paths. Never spread private roster data, recovery state or lease records.
export function verifiedRotationSnapshot(division:string,desk:ReservedRotationDesk){
 if(desk.totalMatches<1||desk.scoredMatches!==desk.totalMatches||desk.rounds.some(r=>r.matches.some(m=>m.status!=="complete"||!m.games?.length)))return;
 return {division,runRevision:desk.runRevision,allocationRevision:desk.allocationRevision,totalMatches:desk.totalMatches,
   scoring:desk.scoring,tieBreaks:desk.tieBreaks,
   standings:desk.standings.map(p=>({name:p.name,rank:p.rank,played:p.played,wins:p.wins,losses:p.losses,pointsFor:p.pointsFor,pointsAgainst:p.pointsAgainst,pointDifference:p.pointDifference})),
   rounds:desk.rounds.map(r=>({number:r.number,matches:r.matches.map(m=>({id:m.id,sideA:m.sideA,sideB:m.sideB,games:m.games!,court:m.court,date:m.date,start:m.start}))}))};
}
export type VerifiedRotationResult=NonNullable<ReturnType<typeof verifiedRotationSnapshot>>;
