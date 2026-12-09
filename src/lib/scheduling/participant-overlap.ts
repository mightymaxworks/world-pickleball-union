// Reserved scheduling markers, never identities. A match with an unidentified
// organiser entrant cannot overlap a Passport match. Two Passport matches or
// two organiser matches still compare real participant keys as before.
export const passportSource="@passport-entry";
export const unknownImported="@unlinked-organiser-entry";
export const isSourceMarker=(id:string)=>id===passportSource||id===unknownImported;

export function unresolvedCrossEntry(a:readonly string[],b:readonly string[]){
  return a.includes(passportSource)&&b.includes(unknownImported)||b.includes(passportSource)&&a.includes(unknownImported);
}
export function participantOverlap(a:readonly string[],b:readonly string[]){
  return unresolvedCrossEntry(a,b)||a.some(id=>!isSourceMarker(id)&&b.includes(id));
}
