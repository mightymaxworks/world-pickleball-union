// Presentation only. Never infer that a court is available from match state;
// venue hours, reservations, player rest and the planner remain authoritative.
export type CourtMatchState="Upcoming"|"In play"|"Finished"|"Awaiting score";
type CourtActivityItem={state:CourtMatchState;note?:string;deskNote?:string};

export function awaitingVerification(item:CourtActivityItem){
  return item.note==="Score awaiting verification"||item.deskNote==="Score awaiting verification";
}

export function courtMatchStatus(item:CourtActivityItem){
  if(item.state==="In play")return "In play";
  if(awaitingVerification(item))return "Awaiting verification";
  return item.state==="Upcoming"?"Scheduled":item.state;
}

export function courtActivity<T extends CourtActivityItem>(items:readonly T[]){
  const playing=items.filter(item=>item.state==="In play");
  const review=items.filter(awaitingVerification);
  const reviewNotPlaying=review.filter(item=>item.state!=="In play");
  const awaiting=items.filter(item=>item.state==="Awaiting score"&&!awaitingVerification(item));
  const upcoming=items.filter(item=>item.state==="Upcoming"&&!awaitingVerification(item));
  const finished=items.filter(item=>item.state==="Finished"&&!awaitingVerification(item));
  const status=playing.length?"In play":review.length?"Awaiting verification":awaiting.length?"Awaiting score":upcoming.length?"Scheduled":finished.length?"Finished":"No match scheduled";
  // A report can require verification while the match is still recorded in play.
  // Keep both facts visible; the counts are activities, not a total fixture count.
  const summary=[playing.length?`${playing.length} in play`:"",upcoming.length?`${upcoming.length} scheduled`:"",awaiting.length?`${awaiting.length} awaiting score`:"",review.length?`${review.length} awaiting verification`:"",finished.length?`${finished.length} finished`:""].filter(Boolean).join(" · ");
  return {playing,review,reviewNotPlaying,awaiting,upcoming,finished,status,summary};
}
