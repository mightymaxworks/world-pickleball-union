import type { Metadata } from "next";
import Link from "next/link";
import {PublicCopy,PublicEventField,PublicDate} from "../event-studio/public-locale";
import {CalendarRegion,CalendarFilters,CalendarMonth,CalendarDayCount,CalendarSearch} from "./calendar-locale";
import {studioInstanceManifest} from "../event-studio/studio-brand";
import {WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";
import { signedInAccount } from "@/lib/control/http";
import { studioRegistration } from "@/lib/public-paths";
import { calendar } from "@/lib/public-events/service";
import { dateKey,eventTypes } from "@/lib/public-events/model";
import { PublicShell } from "../public-event-tools/public-shell";
import { EventImage } from "../public-event-tools/event-image";
import "../public-event-tools/public-events.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Pickleball events calendar"};
type Search=Record<string,string|string[]|undefined>;
const single=(value:unknown)=>typeof value==="string"?value:"";
export default async function EventsCalendar({searchParams}:{searchParams:Promise<Search>}){
  const q=await searchParams;
  const manifest=studioInstanceManifest();
  const partner=manifest&&manifest.instanceId!==WPU_INSTANCE.instanceId?manifest:undefined;
  const today=new Date().toISOString().slice(0,10);
  const monthKey=single(q.month);
  const from=dateKey(single(q.from)),to=dateKey(single(q.to));
  // Keep a filtered date in view when switching from List to Calendar.
  // An explicit month remains authoritative when using the month arrows.
  const month=dateKey(monthKey+"-01")?.slice(0,7)??(from??to??today).slice(0,7);
  const [year,num]=month.split("-").map(Number);
  const isMonth=q.view==="month";
  const first=new Date(month+"-01T00:00:00Z");
  const end=new Date(Date.UTC(year,num,0)).getUTCDate();
  const key=(d:number)=>month+"-"+String(d).padStart(2,"0");
  const after=from??(isMonth?key(1):today);
  const before=to??(isMonth?key(end):"9999-12-31");
  const name=single(q.name).trim().slice(0,100);
  const location=single(q.location).trim().slice(0,100);
  const type=eventTypes.find(t=>t===q.type)??"";
  const source=q.source==="wpu"||q.source==="community"?q.source:"";
  const open=q.open==="yes";
  const [loaded,account]=await Promise.all([calendar(after,before).catch(()=>null),signedInAccount().catch(()=>null)]);
  const events=(loaded??[]).filter(e=>(!isMonth||e.date.startsWith(month))&&(!name||[e.title,e.displayCopy?.en?.title,e.displayCopy?.["zh-Hans"]?.title].some(v=>v?.normalize("NFKC").toLowerCase().includes(name.normalize("NFKC").toLowerCase())))&&(!location||[e.venue,e.displayCopy?.en?.venue,e.displayCopy?.["zh-Hans"]?.venue].some(v=>v?.toLowerCase().includes(location.toLowerCase())))&&(!source||e.source===source)&&(!type||e.kind===type)&&(!open||e.open));
  const past=before<today;
  const yesterday=new Date(Date.parse(today+"T00:00:00Z")-86400000).toISOString().slice(0,10);
  const pastStart=new Date(Date.parse(today+"T00:00:00Z")-365*86400000).toISOString().slice(0,10);
  if(past&&!isMonth)events.sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title));
  function url(view:string, target?:string){
    const args=new URLSearchParams();
    for(const field of ["name","location","type","source","open","from","to"]) if(single(q[field]))args.set(field,single(q[field]));
    args.set("view",view);
    if(target)args.set("month",target);
    return "/events?"+args;
  }
  function periodUrl(previous:boolean){
    const args=new URLSearchParams();
    for(const field of ["name","location","type","source"])if(single(q[field]))args.set(field,single(q[field]));
    if(previous){args.set("from",pastStart);args.set("to",yesterday);}
    return "/events?"+args;
  }
  return <PublicShell localized>
    <section className="wpe-lead"><p className="wpe-kicker">{partner?partner.displayName:<PublicCopy text="World Pickleball Union"/>}</p><h1><PublicCopy text="Find your next event"/></h1>
    <p><PublicCopy text={partner?"Browse competitions and pickleball events listed by independent organisers.":"Browse WPU competitions and pickleball events listed by independent organisers."}/></p><a className="wpe-inline" href="#host-a-tournament"><PublicCopy text="Organise an event"/></a></section>
    <div className="wpe-calendar-toolbar"><CalendarRegion as="nav" className="wpe-actions" label="Calendar layout"><Link className="wpe-button" aria-current={!isMonth?"page":undefined} href={url("list")}><PublicCopy text="List"/></Link><Link className="wpe-button" aria-current={isMonth?"page":undefined} href={url("month",month)}><PublicCopy text="Calendar"/></Link></CalendarRegion><Link className="wpe-inline wpe-my-entries" href="/passport/entries"><PublicCopy text="My entries"/></Link></div>
    <CalendarRegion as="nav" label="Event date range" className="wpe-actions wpe-calendar-period"><Link className="wpe-button" aria-current={!past?"page":undefined} href={periodUrl(false)}><PublicCopy text="Upcoming events"/></Link><Link className="wpe-button" aria-current={past?"page":undefined} href={periodUrl(true)}><PublicCopy text="Past events"/></Link></CalendarRegion>
    <CalendarSearch key={JSON.stringify(q)} name={name} filters={Object.fromEntries(["view","month","location","type","source","open","from","to"].map(key=>[key,single(q[key])]))}/>
    <CalendarFilters key={JSON.stringify([isMonth,month,location,name,type,source,open,single(q.from),single(q.to)])} isMonth={isMonth} month={month} location={location} name={name} type={type} source={source} open={open} from={single(q.from)} to={single(q.to)}/>
    <div className="wpe-stack">
    {isMonth&&<CalendarRegion className="wpe-panel wpe-stack" label="Month grid"><div className="wpe-actions">
      {year>1900&&<Link className="wpe-button" href={url("month",new Date(Date.UTC(year,num-2,1)).toISOString().slice(0,7))}><PublicCopy text="Previous month"/></Link>}
      <CalendarMonth month={month}/>
      {year<9998&&<Link className="wpe-button" href={url("month",new Date(Date.UTC(year,num,1)).toISOString().slice(0,7))}><PublicCopy text="Next month"/></Link>}</div>
      <div className="wpe-month">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(x=><strong className="wpe-month-label" key={x}><PublicCopy text={x}/></strong>)}
      {Array.from({length:first.getUTCDay()},(_,i)=><div key={"pad"+i}/>)}
      {Array.from({length:end},(_,i)=>{const day=key(i+1),matches=events.filter(e=>e.date===day);
        return <div className="wpe-day" key={day}><strong>{i+1}</strong>{matches.length>0&&<><CalendarDayCount count={matches.length} day={day}/>
        {matches.map(e=><Link key={e.source+e.id} className="wpe-day-title" href={e.link}><PublicEventField draft={{...e,description:""}} field="title"/></Link>)}</>}</div>;
      })}</div></CalendarRegion>}
    <h2><PublicCopy text={isMonth?"Events this month":past?"Past events":q.from||name?"Matching events":"Upcoming events"}/></h2>
    {!loaded?<p role="alert"><PublicCopy text="The calendar couldn’t load. Please try again."/></p>:events.length===0?<p><PublicCopy text="No events match these filters."/></p>:<div className="wpe-card-grid wpe-event-grid">{events.map((e,i,all)=><article id={i===0||all[i-1].date!==e.date?"day-"+e.date:undefined} key={e.source+e.id} className="wpe-event">
      <Link className="wpe-card-image" href={e.link} aria-label={e.title}><EventImage src={e.image}/></Link>
      <div className="wpe-card-body"><span className="wpe-tag"><PublicCopy text={e.source==="community"?"Community listing · independent organiser":partner?"Event page":"WPU event page"}/></span>
      <h3><PublicEventField draft={{...e,description:""}} field="title"/></h3><p><PublicDate value={e.date}/> · <PublicEventField draft={{...e,description:""}} field="venue"/></p>
      <p><PublicCopy text={e.source==="community"?"Check the organiser’s site for entries. A listing does not imply WPU sanctioning.":e.open?(partner?"Registration open":"WPU registration open"):e.compete?(partner?"Registration not open":"WPU registration not open"):"See the event programme."}/>{e.source==="community"&&e.open&&<PublicCopy text=" The organiser reported entries open."/>}</p>
      <div><Link className="wpe-inline" href={e.link}><PublicCopy text={e.source==="community"?"Visit organiser’s website":"View event"}/></Link></div>
    </div></article>)}</div>}</div>
    <CalendarRegion className="wpe-card-grid wpe-host-options" label="Organise or list an event">
      <article className="wpe-panel wpe-stack" id="host-a-tournament">
        <p className="wpe-kicker"><PublicCopy text={partner?"Run your event":"Run your event with WPU"}/></p>
        <h2><PublicCopy text="Host a tournament"/></h2>
        <p><PublicCopy text={partner?"Manage registration, draws, scheduling and results.":"Use WPU’s free tournament management tools for registration, draws, scheduling and results."}/></p>
        <div className="wpe-actions"><Link className="wpe-button wpe-primary" href="/workspaces/organiser-application"><PublicCopy text="Become a tournament organiser"/></Link>
          <Link className="wpe-button" href={account?"/event-studio":studioRegistration}>
          <PublicCopy text={account?"Open Event Studio":"Create a free WPU account"}/></Link>
          {!account&&<Link className="wpe-inline" href="/join?mode=login&from=event-studio"><PublicCopy text="Already have an account? Sign in"/></Link>}</div>
        <p className="wpe-muted"><PublicCopy text="Apply once for organiser access. Already approved? Open Event Studio to create a tournament."/></p>
      </article>
      <article className="wpe-panel wpe-stack">
        <p className="wpe-kicker"><PublicCopy text="Already running your event?"/></p>
        <h2><PublicCopy text="List a community event"/></h2>
        <p><PublicCopy text={partner?"List your event here. You keep registration on your own site.":"Put your event on the WPU calendar. You keep registration on your own site."}/></p>
        <div><Link className="wpe-button" href="/events/submit"><PublicCopy text="Submit a community event"/></Link></div>
      </article>
    </CalendarRegion>
  </PublicShell>;
}
