export type LadderTime = { value:string; label:string };
export type LadderTiming = { proposed?:LadderTime; actual?:LadderTime; court?:string };

const formats=new Map<string,Intl.DateTimeFormat>();
function format(timeZone:string){
  const previous=formats.get(timeZone);
  if(previous)return previous;
  const next=new Intl.DateTimeFormat("en-GB",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone});
  formats.set(timeZone,next);
  return next;
}

export function ladderTiming({date,time,startedAt,court}:{date:string;time?:string;startedAt?:string;court?:string},timezone:string):LadderTiming {
  // Court bookings already use the venue's calendar and wall clock. Only the
  // recorded start is an instant that should be converted to the venue zone.
  const scheduled=time?date+"T"+time:undefined;
  const actual=startedAt?new Date(startedAt):undefined;
  return {
    court:court||undefined,
    proposed:scheduled&&Number.isFinite(Date.parse(scheduled+"Z"))?{value:scheduled,label:format("UTC").format(new Date(scheduled+"Z"))}:undefined,
    actual:startedAt&&actual&&Number.isFinite(actual.getTime())?{value:startedAt,label:format(timezone).format(actual)}:undefined,
  };
}
