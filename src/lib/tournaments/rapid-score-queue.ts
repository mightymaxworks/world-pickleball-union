// A queue is a suggestion, not permission to score. Each match desk loads
// its own latest revision and retains the usual start, score and receipt guards.
export type ScoreBooking={
  id:string; day:string; court?:string; courtId?:string; time?:string;
  title:string; division:string; divisionName:string; state:string;
  scoreQueueReady?:boolean;
};

function sameCourt(a:ScoreBooking,b:ScoreBooking){
  return !!a.court&&!!b.court&&(a.courtId&&b.courtId?a.courtId===b.courtId:a.court===b.court);
}

export function nextScoreBooking<T extends ScoreBooking>(current:T,bookings:readonly T[]):T|undefined{
  if(!current.court||!current.time)return;
  const time=current.time;
  const pending=bookings.filter(b=>b.id!==current.id&&b.day===current.day&&sameCourt(current,b)&&
    b.state!=="Finished"&&!!b.time&&b.time>=time).sort((a,b)=>a.time!.localeCompare(b.time!));
  const next=pending[0];
  // Do not skip unresolved, referee-owned or ambiguous overlapping bookings.
  if(!next||next.time===time||pending[1]?.time===next.time||!next.scoreQueueReady)return;
  return next;
}

export function confirmedNextScoreBooking<T extends ScoreBooking>(source:T,proposed:T,bookings:readonly T[]):T|undefined{
  const current=bookings.find(b=>b.id===source.id);
  if(!current||current.state!=="Finished"||current.day!==source.day||current.time!==source.time||!sameCourt(current,source))return;
  const next=nextScoreBooking(current,bookings);
  return next&&next.id===proposed.id&&next.title===proposed.title&&next.division===proposed.division&&
    next.day===proposed.day&&next.time===proposed.time&&sameCourt(next,proposed)?next:undefined;
}
