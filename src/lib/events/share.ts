// Share only the published snapshot, never unsaved changes.
export function publicEventUrl(origin:string,slug:string) {
  const base=new URL(origin);
  if(base.hostname==="www.worldpickleball.world")base.hostname="worldpickleball.world";
  return new URL("/events/"+encodeURIComponent(slug),base).href;
}
export function eventAnnouncement(event:{title:string;date:string;venue:string},openDivisions:readonly string[],url:string) {
  const details=[event.date,event.venue].filter(Boolean).join(" · ");
  const registration=openDivisions.length?"Registration is open for "+openDivisions.join(", ")+".":"Registration is not open.";
  return [event.title,details,"",registration,url].filter((line,index)=>line||index===2&&details).join("\n");
}
