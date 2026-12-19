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


/** A linked organiser entry and a Passport entry share the same person key. */
export function externalBookingPlayerKeys(key:string,person?:string){
  return person?[key,person,passportSource]:[key,unknownImported];
}
export function bookingParticipantOverlap(a:{division:string;players:readonly string[]},b:{division:string;players:readonly string[]}){
  // The locked team roster has its own unique member IDs/person keys. Do not
  // infer that two distinct team members are the same from a source marker.
  if(a.division==="teams"&&b.division==="teams")
    return a.players.some(id=>!isSourceMarker(id)&&b.players.includes(id));
  return participantOverlap(a.players,b.players);
}
