// Use the actual absolute deadline. Never guess a venue zone or silently show ambiguous local time.
function inZone(date:Date,zone:string):string|undefined{
  try{return new Intl.DateTimeFormat("en-GB",{timeZone:zone,day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date);}catch{return undefined;}
}
const zoneLabel=(zone:string)=>zone.replaceAll("_"," ");
export function lineupDeadlineText(iso:string,venueZone?:string,deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone):string{
  const date=new Date(iso);
  if(!Number.isFinite(date.getTime()))return "Deadline unavailable";
  const device=inZone(date,deviceZone)?deviceZone:"UTC",local=inZone(date,device)!;
  const venue=venueZone?inZone(date,venueZone):undefined;
  if(venue&&venueZone===device)return local+" · Your time / venue time ("+zoneLabel(device)+")";
  return local+" · Your time ("+zoneLabel(device)+")"+(venue&&venueZone?" · "+venue+" venue time ("+zoneLabel(venueZone)+")":"");
}

