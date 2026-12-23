import Link from "next/link";
import {PublicCopy} from "@/app/event-studio/public-locale";
// Answers are derived from public navigation and verified publication state.
// No model calls, private roster data or speculative sporting advice.
export default function EventHelp({slug,accepting,hasSchedule,hasResults}:{slug:string;accepting:boolean;hasSchedule:boolean;hasResults:boolean}){
 return <section id="event-help" className="wpe-event-help" aria-labelledby="event-help-heading">
  <h2 id="event-help-heading"><PublicCopy text="Event help"/></h2>
  <details><summary><PublicCopy text="How can I enter the event?"/></summary>
   <p><PublicCopy text={accepting?"Choose a competition with registration open.":"Check the competitions for the latest entry status."}/></p>
   <a className="wpe-inline" href="#event-divisions"><PublicCopy text="Competitions"/></a>
  </details>
  <details><summary><PublicCopy text="Where can I see my next match?"/></summary>
   <p><PublicCopy text="Sign in to see your own confirmed entries and assigned matches."/></p>
   <Link className="wpe-inline" href={"/passport/entries?event="+encodeURIComponent(slug)}><PublicCopy text="My entries for this event"/></Link>
  </details>
  <details><summary><PublicCopy text="Where can I see match times and scores?"/></summary>
   <p><PublicCopy text={hasSchedule?"The match schedule shows published times, courts and available live scores. Live scores are not verified results.":"A public match schedule is not available here. Check the event page for published updates."}/></p>
   {hasSchedule&&<a className="wpe-inline" href="#match-day"><PublicCopy text="Match-day schedule"/></a>}
  </details>
  <details><summary><PublicCopy text="Where can I see the verified results?"/></summary>
   <p><PublicCopy text={hasResults?"The organiser has published verified results for one or more competitions.":"Verified results will appear after the organiser publishes them."}/></p>
   {hasResults&&<a className="wpe-inline" href="#event-results"><PublicCopy text="Verified results"/></a>}
  </details>
 </section>;
}
