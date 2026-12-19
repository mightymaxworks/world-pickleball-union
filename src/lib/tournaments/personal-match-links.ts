import { getPublicEvent } from "../events/service";
import { publicHostSchedule } from "../events/host-onboarding";
import { matchDay } from "./match-day";
import type { CardMatch } from "./next-match-card";
import { publishedMatchHref } from "./published-match-link";

export async function personalMatchLinks(bookings:readonly CardMatch[]){
  const links=new Map<string,string>();
  // One read of the same published schedule per event, even for several
  // entries/roles. Failure only removes the shortcut, not the private card.
  const groups=new Map<string,CardMatch[]>();
  for(const booking of bookings){
    if(!booking.matchCode)continue;
    const group=groups.get(booking.slug)??[];
    group.push(booking);groups.set(booking.slug,group);
  }
  await Promise.all([...groups].map(async([slug,group])=>{
    try{
      const [event,host]=await Promise.all([getPublicEvent(slug),publicHostSchedule(slug).catch(()=>false)]);
      if(!event||event.programme.community||(!event.testEvent&&!host))return;
      const schedule=await matchDay({slug,host,hasTeam:event.programme.divisions.some(d=>d.kind==="team")});
      if(!schedule)return;
      for(const booking of group){
        const href=publishedMatchHref(slug,booking,schedule.rows);
        if(href)links.set(booking.key,href);
      }
    }catch{/* Keep the personal assignment usable when its public view cannot be verified. */}
  }));
  return links;
}
