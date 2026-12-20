import type { Metadata } from "next";
import Link from "next/link";
import Form from "next/form";
import { displayDate } from "@/lib/events/model";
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
  const location=single(q.location).trim().slice(0,100);
  const type=eventTypes.find(t=>t===q.type)??"";
  const source=q.source==="wpu"||q.source==="community"?q.source:"";
  const open=q.open==="yes";
  const [loaded,account]=await Promise.all([calendar(after,before).catch(()=>null),signedInAccount().catch(()=>null)]);
  const events=(loaded??[]).filter(e=>(!isMonth||e.date.startsWith(month))&&(!location||e.venue.toLowerCase().includes(location.toLowerCase()))&&(!source||e.source===source)&&(!type||e.kind===type)&&(!open||e.open));
  function url(view:string, target?:string){
    const args=new URLSearchParams();
    for(const field of ["location","type","source","open","from","to"]) if(single(q[field]))args.set(field,single(q[field]));
    args.set("view",view);
    if(target)args.set("month",target);
    return "/events?"+args;
  }
  return <PublicShell>
    <section className="wpe-lead"><p className="wpe-kicker">World Pickleball Union</p><h1>Find your next event</h1>
    <p>Browse WPU competitions and pickleball events listed by independent organisers.</p></section>
    <section className="wpe-card-grid wpe-host-options" aria-label="Organise or list an event">
      <article className="wpe-panel wpe-stack" id="host-a-tournament">
        <p className="wpe-kicker">Run your event with WPU</p>
        <h2>Host a tournament</h2>
        <p>Use WPU’s free tournament management tools for registration, draws, scheduling and results.</p>
        <div className="wpe-actions"><Link className="wpe-button wpe-primary" href="/workspaces/organiser-application">Become a tournament organiser</Link>
          <Link className="wpe-button" href={account?"/event-studio":studioRegistration}>
          {account?"Open Event Studio":"Create a free WPU account"}</Link>
          {!account&&<Link className="wpe-inline" href="/join?mode=login&from=event-studio">Already have an account? Sign in</Link>}</div>
        <p className="wpe-muted">Apply once for organiser access. Already approved? Open Event Studio to create a tournament.</p>
      </article>
      <article className="wpe-panel wpe-stack">
        <p className="wpe-kicker">Already running your event?</p>
        <h2>List a community event</h2>
        <p>Put your event on the WPU calendar. You keep registration on your own site.</p>
        <div><Link className="wpe-button" href="/events/submit">Submit a community event</Link></div>
      </article>
    </section>
    <div className="wpe-calendar-toolbar"><nav className="wpe-actions" aria-label="Calendar layout"><Link className="wpe-button" aria-current={!isMonth?"page":undefined} href={url("list")}>List</Link><Link className="wpe-button" aria-current={isMonth?"page":undefined} href={url("month",month)}>Calendar</Link></nav><Link className="wpe-inline wpe-my-entries" href="/passport/entries">My entries</Link></div>
    <details className="wpe-filter-box" open={location||type||source||open||single(q.from)||single(q.to)?true:undefined}>
      <summary>Filter events</summary>
    <Form action="/events" className="wpe-panel wpe-form wpe-filters" aria-label="Filter events">
      {isMonth&&<><input type="hidden" name="view" value="month"/><input type="hidden" name="month" value={month}/></>}
      <label>Location<input name="location" defaultValue={location} placeholder="City or venue" maxLength={100}/></label>
      <label>Type<select name="type" defaultValue={type}><option value="">Any type</option>{eventTypes.map(t=><option key={t} value={t}>{t[0].toUpperCase()+t.slice(1)}</option>)}</select></label>
      <label>Listed by<select name="source" defaultValue={source}><option value="">Everyone</option><option value="wpu">WPU</option><option value="community">Community</option></select></label>
      <label>From<input type="date" name="from" defaultValue={single(q.from)}/></label>
      <label>To<input type="date" name="to" defaultValue={single(q.to)}/></label>
      <label className="wpe-check"><input type="checkbox" name="open" value="yes" defaultChecked={open}/> Registration open</label>
      <div className="wpe-actions"><button className="wpe-button wpe-primary">Filter</button><Link className="wpe-inline" href="/events">Clear</Link></div>
    </Form></details>
    <div className="wpe-stack">
    {isMonth&&<section className="wpe-panel wpe-stack" aria-label="Month grid"><div className="wpe-actions">
      {year>1900&&<Link className="wpe-button" href={url("month",new Date(Date.UTC(year,num-2,1)).toISOString().slice(0,7))}>Previous month</Link>}
      <h2>{new Intl.DateTimeFormat("en",{month:"long",year:"numeric",timeZone:"UTC"}).format(first)}</h2>
      {year<9998&&<Link className="wpe-button" href={url("month",new Date(Date.UTC(year,num,1)).toISOString().slice(0,7))}>Next month</Link>}</div>
      <div className="wpe-month">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(x=><strong className="wpe-month-label" key={x}>{x}</strong>)}
      {Array.from({length:first.getUTCDay()},(_,i)=><div key={"pad"+i}/>)}
      {Array.from({length:end},(_,i)=>{const day=key(i+1),matches=events.filter(e=>e.date===day);
        return <div className="wpe-day" key={day}><strong>{i+1}</strong>{matches.length>0&&<><a aria-label={matches.length+" events on "+displayDate(day)} className="wpe-day-summary" href={"#day-"+day}>{matches.length} {matches.length===1?"event":"events"}</a>
        {matches.map(e=><Link key={e.source+e.id} className="wpe-day-title" href={e.link}>{e.title}</Link>)}</>}</div>;
      })}</div></section>}
    <h2>{isMonth?"Events this month":q.from?"Matching events":"Upcoming events"}</h2>
    {!loaded?<p role="alert">The calendar couldn’t load. Please try again.</p>:events.length===0?<p>No events match these filters.</p>:<div className="wpe-card-grid wpe-event-grid">{events.map((e,i,all)=><article id={i===0||all[i-1].date!==e.date?"day-"+e.date:undefined} key={e.source+e.id} className="wpe-event">
      <Link className="wpe-card-image" href={e.link} aria-label={e.title}><EventImage src={e.image}/></Link>
      <div className="wpe-card-body"><span className="wpe-tag">{e.source==="community"?"Community listing · independent organiser":"WPU event page"}</span>
      <h3>{e.title}</h3><p>{displayDate(e.date)} · {e.venue}</p>
      <p>{e.source==="community"?"Check the organiser’s site for entries. A listing does not imply WPU sanctioning.":e.open?"WPU registration open":e.compete?"WPU registration not open":"See the event programme."}{e.source==="community"&&e.open?" The organiser reported entries open.":""}</p>
      <div><Link className="wpe-inline" href={e.link}>{e.source==="community"?"Visit organiser’s website":"View event"}</Link></div>
    </div></article>)}</div>}</div>
  </PublicShell>;
}
