// Use the actual absolute deadline. Never guess a venue zone or silently show ambiguous local time.
function inZone(date:Date,zone:string,locale="en-GB"):string|undefined{
  try{return new Intl.DateTimeFormat(locale,{timeZone:zone,day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date);}catch{return undefined;}
}
const zoneLabel=(zone:string)=>zone.replaceAll("_"," ");
export function lineupDeadlineText(iso:string,venueZone?:string,deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone,locale:"en"|"zh-Hans"="en"):string{
  const date=new Date(iso);
  const zh=locale==="zh-Hans",language=zh?"zh-CN":"en-GB";
  if(!Number.isFinite(date.getTime()))return zh?"截止时间不可用":"Deadline unavailable";
  const device=inZone(date,deviceZone,language)?deviceZone:"UTC",local=inZone(date,device,language)!;
  const venue=venueZone?inZone(date,venueZone,language):undefined;
  if(zh){
    if(venue&&venueZone===device)return local+" · 您的时间 / 场馆当地时间（"+zoneLabel(device)+"）";
    return local+" · 您的时间（"+zoneLabel(device)+"）"+(venue&&venueZone?" · "+venue+" 场馆当地时间（"+zoneLabel(venueZone)+"）":"");
  }
  if(venue&&venueZone===device)return local+" · Your time / venue time ("+zoneLabel(device)+")";
  return local+" · Your time ("+zoneLabel(device)+")"+(venue&&venueZone?" · "+venue+" venue time ("+zoneLabel(venueZone)+")":"");
}


