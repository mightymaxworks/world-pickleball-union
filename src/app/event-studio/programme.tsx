
import {PublicCopy,PublicDate,PublicEntryDescription,PublicEventField,PublicDivisionName,PublicCapacity,PublicNav,PublicTimezone} from "@/app/event-studio/public-locale";
import type { ReactNode } from "react";
import Link from "next/link";
import { feeUnit, formatFee, type Registration } from "@/lib/entries/model";
import { kinds, publicProgramme, type PublicEvent } from "@/lib/events/model";

import { canSanctionDivision, tierLabel } from "@/lib/events/sanction";
import { divisionKinds, drawFormats, isSinglesKind, type Division } from "@/lib/events/competition";
import { StartingScoreSummary } from "./starting-score";

export default function PublicProgramme({event, spectator=false, preview=false, registrations=[], resultIds=[], slug, artwork, publicActions,hasMatchDay=false,teamFormatLabel,matchDay,spectatorLayout=false,heroStatus,scheduledDivisionIds=[]}: {event:PublicEvent; spectator?:boolean;preview?:boolean;registrations?:Registration[];resultIds?:string[];slug?:string;artwork?:ReactNode;publicActions?:ReactNode;hasMatchDay?:boolean;teamFormatLabel?:string;matchDay?:ReactNode;spectatorLayout?:boolean;heroStatus?:string;scheduledDivisionIds?:readonly string[]}) {
  const {programme,organiser,tiers}=event;
  const scheduled=publicProgramme(programme);
  const categories=[
    {id:"singles",label:"Singles",divisions:scheduled.divisions.filter(d=>isSinglesKind(d.kind))},
    {id:"doubles",label:"Doubles",divisions:scheduled.divisions.filter(d=>!isSinglesKind(d.kind)&&d.kind!=="team"&&d.kind!=="rotational-doubles")},
    {id:"rotation",label:"Rotational doubles",divisions:scheduled.divisions.filter(d=>d.kind==="rotational-doubles")},
    {id:"teams",label:"Teams",divisions:scheduled.divisions.filter(d=>d.kind==="team")},
  ].filter(group=>group.divisions.length);
  const grouped=scheduled.divisions.length>=4&&categories.length>1;
  function divisionCard(division:Division){
    const registration=registrations.find(r=>r.divisionId===division.id),Title=grouped?"h4":"h3";
    return <section key={division.id} className="es-kind-tournament">
      <p className="es-kicker"><PublicCopy text={divisionKinds[division.kind].label}/></p>
      <Title>{division.name ? <PublicDivisionName name={division.name} id={division.id} copy={programme.displayCopy}/> : <PublicCopy text="Unnamed division"/>}</Title>
      {!spectatorLayout&&<p className="es-public-entry"><PublicEntryDescription division={division}/></p>}
      {!spectatorLayout&&<p className="es-division-sanction">{tiers?.[division.id] ?
        <><PublicCopy text={preview?"On publish · ":"WPU-sanctioned · "}/><PublicCopy text={tierLabel(tiers[division.id])}/></> : <PublicCopy text={"Not WPU-sanctioned"}/>}</p>}
      {division.kind==="team"&&teamFormatLabel?<p><PublicCopy text={teamFormatLabel}/></p>:
        <p><PublicCopy text={spectatorLayout&&division.format==="pools"?"Groups, then knockouts":spectatorLayout&&division.format==="round-robin"?"Everyone plays everyone":drawFormats[division.format]}/>{division.capacity===null?"":<> · {spectatorLayout?<PublicCapacity capacity={division.capacity} unit={divisionKinds[division.kind].units}/>:<>{division.capacity} <PublicCopy text={divisionKinds[division.kind].units}/></>}</>}</p>}
      {division.kind==="doubles" && (!spectatorLayout||!!division.startingScore) && <StartingScoreSummary plan={division.startingScore}/>}
      {!spectatorLayout&&!canSanctionDivision(division) && <p><PublicCopy text={"Participation only · No WPU ranking points"}/></p>}
      {spectatorLayout&&<details className="wpe-entry-details"><summary><PublicCopy text="Entry and ranking details"/></summary><p><PublicEntryDescription division={division}/></p><p>{tiers?.[division.id]?<><PublicCopy text="WPU-sanctioned · "/><PublicCopy text={tierLabel(tiers[division.id])}/></>:<PublicCopy text="Not WPU-sanctioned"/>}</p>{!canSanctionDivision(division)&&<p><PublicCopy text="Participation only · No WPU ranking points"/></p>}</details>}
      {registration&&slug&&<div className="es-entry-card"><p><strong><PublicCopy text={formatFee(registration.fee)}/></strong> · <PublicCopy text={feeUnit(registration.kind)}/></p>
        <Link className={registration.accepting?"es-primary":"es-secondary"} href={"/events/"+slug+"/enter/"+division.id}>
          {registration.accepting?<PublicCopy text={"Enter division"}/>:<PublicCopy text="View entry status"/>}</Link></div>}
      {slug&&spectatorLayout&&scheduledDivisionIds.includes(division.id)&&<Link className="es-secondary" href={"/events/"+slug+"?"+new URLSearchParams({division:division.id})+"#match-day"}><PublicCopy text="Find matches"/></Link>}
      {slug&&resultIds.includes(division.id)&&<Link className="es-secondary" href={"/events/"+slug+"/results/"+division.id}><PublicCopy text={"View verified results"}/></Link>}
    </section>;
  }
  return <article className={"es-public-view"+(spectatorLayout?" wpe-spectator":"")}>
    <div className="es-poster">
      <div className="es-poster-copy"><p className="es-kicker"><PublicCopy text={"Hosted by"}/> {organiser==="World Pickleball Union"?<PublicCopy text={organiser}/>:organiser}</p>
        {heroStatus&&<p className="wpe-event-status"><PublicCopy text={heroStatus}/></p>}
        <h1><PublicEventField draft={programme} field="title" fallback="Untitled event"/></h1>{(programme.description||programme.displayCopy?.en?.description||programme.displayCopy?.["zh-Hans"]?.description)&&<p><PublicEventField draft={programme} field="description"/></p>}
        <div className="es-event-facts"><span><PublicDate value={programme.date}/></span><span><PublicEventField draft={programme} field="venue" fallback="Venue to be added"/></span></div>
        {publicActions??(!preview&&registrations.some(r=>r.accepting)&&<div className="es-event-entry-action"><Link className="es-primary" href="#event-divisions"><PublicCopy text={"Choose a division"}/></Link></div>)}
      </div>
      {artwork??(!spectatorLayout&&<div className="es-poster-art" aria-hidden="true">
        <svg viewBox="0 0 600 310" preserveAspectRatio="xMidYMid slice">
          <rect width="600" height="310" fill="#20342e"/>
          <g transform="rotate(-24 300 155)" fill="none" stroke="#ecf5c1" strokeWidth="2">
            <rect x="-40" y="49" width="680" height="214" fill="#4c6c54"/>
            <path d="M0 67H600V245H0ZM210 67V245M395 67V245M0 156H210m185 0H600"/>
            <path strokeDasharray="6 6" d="M302 46V266"/>
          </g>
          <ellipse cx="419" cy="242" rx="101" ry="21" fill="#12251e" opacity=".48" transform="rotate(-15 419 242)"/>
          <circle cx="422" cy="146" r="92" fill="#dcfb77"/>
          <g fill="#263e32"><ellipse cx="391" cy="96" rx="12" ry="9"/><ellipse cx="445" cy="93" rx="12" ry="9"/><ellipse cx="480" cy="123" rx="12" ry="9"/>
            <ellipse cx="367" cy="143" rx="12" ry="10"/><ellipse cx="422" cy="145" rx="15" ry="13"/><ellipse cx="477" cy="170" rx="12" ry="11"/>
            <ellipse cx="384" cy="184" rx="11" ry="10"/><ellipse cx="435" cy="198" rx="12" ry="10"/></g>
          <path d="M142 111h38m-19-19v38m-12-31 24 24m0-24-24 24" stroke="#dcfb77" strokeWidth="2"/>
        </svg>
      </div>)}
    </div>
    {matchDay}
    {!!scheduled.divisions.length && <div id="event-divisions" className="es-lineup-preview es-public-divisions">
      <div className="es-preview-heading"><div>{!spectatorLayout&&<p className="es-kicker"><PublicCopy text={"Competition"}/></p>}<h2><PublicCopy text={spectatorLayout?"Competitions":"Divisions"}/></h2></div>{!preview&&<span>{registrations.some(r=>r.accepting)?<PublicCopy text={"Registration open"}/>:<PublicCopy text={"Registration not open"}/>}</span>}</div>
      {grouped?<><PublicNav className="es-division-jumps" label="Division categories">
        {categories.map(group=><a className="es-secondary" key={group.id} href={"#event-divisions-"+group.id}><PublicCopy text={group.label}/> · {group.divisions.length}</a>)}
      </PublicNav>{categories.map(group=><section key={group.id} className="es-public-division-group" aria-labelledby={"event-divisions-"+group.id}>
        <h3 id={"event-divisions-"+group.id}><PublicCopy text={group.label}/></h3>
        <div className="es-public-cards">{group.divisions.map(divisionCard)}</div>
      </section>)}</>:<div className="es-public-cards">{scheduled.divisions.map(divisionCard)}</div>}
      {!spectatorLayout&&<p className="es-disclaimer">{preview?<PublicCopy text={"This is a preview. Publishing does not open registration."}/>:<PublicCopy text={"Only the tiers shown as sanctioned are confirmed."}/>}</p>}
    </div>}
    {(!hasMatchDay||!!scheduled.activities.length)&&<div id={programme.community?"event-programme":undefined} className="es-lineup-preview"><div className="es-preview-heading"><div><p className="es-kicker">{spectator ? <PublicCopy text={"Plan your visit"}/> : <PublicCopy text={"One event · Different ways to join"}/>}</p><h2><PublicCopy text={"The lineup"}/></h2></div><span><PublicCopy text={"Local time ·"}/> <PublicTimezone value={programme.timezone}/></span></div>
      {!scheduled.activities.length && !hasMatchDay && <p>{scheduled.divisions.length?<PublicCopy text={"The schedule has not been announced."}/>:<PublicCopy text={"Scheduled activities will appear here."}/>}</p>}
      <div className="es-public-cards">{scheduled.activities.map(activity=><section key={activity.id} className={"es-kind-"+activity.kind}>
        <p className="es-kicker">{activity.time} · <PublicCopy text={kinds[activity.kind].label}/></p>
        <h3>{activity.title}</h3>{activity.location && <p>{activity.location}</p>}{activity.description && <p>{activity.description}</p>}
        {spectator && activity.kind==="tournament" && <p><PublicCopy text={"Check with the organiser for viewing details."}/></p>}
      </section>)}</div>
      <p className="es-disclaimer"><PublicCopy text={"Programme subject to change."}/>{!scheduled.divisions.length?<PublicCopy text={" This programme does not indicate WPU sanctioning."}/>:""}</p>
    </div>}
  </article>;
}


