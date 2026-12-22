
import {PublicCopy,PublicDate,PublicDeadline,PublicDivisionName} from "@/app/event-studio/public-locale";
import {PublicLocaleSurface} from "@/app/public-event-tools/public-locale-surface";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { signedInAccount } from "@/lib/control/http";
import { isEventId, isEventSlug } from "@/lib/events/model";
import { isSinglesKind } from "@/lib/events/competition";
import { feeUnit, formatFee, isInvite } from "@/lib/entries/model";
import {getPublicEvent} from "@/lib/events/service";
import { entriesReady, registrationFor } from "@/lib/entries/service";
import { publicResultIds } from "@/lib/tournaments/service";
import EntryForm from "./form";
import "../../../../event-studio/studio.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Tournament entry",robots:{index:false,follow:false},referrer:"no-referrer"};

export default async function EntryPage({params,searchParams}:{
  params:Promise<{slug:string;division:string}>;searchParams:Promise<{invite?:string;checkout?:string}>;
}) {
  const {slug,division}=await params, q=await searchParams;
  if(!isEventSlug(slug)||!isEventId(division)||q.invite!==undefined&&!isInvite(q.invite)||!await entriesReady())notFound();
  const plan=await registrationFor(slug,division);
  if(!plan||q.invite&&isSinglesKind(plan.kind))notFound();
  const [account,resultIds,event]=await Promise.all([signedInAccount().catch(()=>null),publicResultIds(slug).catch(():string[]=>[]),getPublicEvent(slug).catch(()=>null)]);
  const query=new URLSearchParams({mode:"login",from:"event-entry",event:slug,division,...(q.invite?{invite:q.invite}:{})});
  return <main className="es"><div className="es-shell"><PublicLocaleSurface><section className="es-gate es-entry-loop">
    <nav className="es-entry-nav" aria-label="Tournament entry navigation">
      <Link href={"/events/"+slug}><PublicCopy text={"Event page"}/></Link><Link href="/passport/entries"><PublicCopy text={"My entries"}/></Link>
      {resultIds.includes(division)&&<Link href={"/events/"+slug+"/results/"+division}><PublicCopy text={"View verified results"}/></Link>}
    </nav>
    <p className="es-kicker"><PublicCopy text={"Tournament entry"}/></p><h1><PublicDivisionName name={plan.name} id={division} copy={event?.programme.displayCopy}/></h1>
    <p><strong><PublicCopy text={formatFee(plan.fee)}/></strong> · <PublicCopy text={feeUnit(plan.kind)}/> · {plan.accepting?<PublicDeadline seconds={plan.closesAt} timezone={plan.timeZone}/>:<PublicCopy text={"Registration closed"}/>}</p>
    {plan.ranked&&<p><PublicCopy text={"Test ranking eligibility uses the saved cutoff snapshot."}/> {isSinglesKind(plan.kind)?<PublicCopy text={"Your Passport must meet"}/>:<PublicCopy text={"Both partners must independently meet"}/>} <PublicCopy text={"the published minimum."}/></p>}
    {plan.minimumAge&&<p>{isSinglesKind(plan.kind)?<PublicCopy text={"Players"}/>:<PublicCopy text={"Both partners"}/>} <PublicCopy text={"must be"}/> {plan.minimumAge} <PublicCopy text={"or older on"}/> <PublicDate value={plan.eventDate}/>.</p>}

    {!account?<><p><PublicCopy text={"Sign in or create your WPU Passport to"}/> {q.invite?<PublicCopy text={"accept a doubles invitation"}/>:<PublicCopy text={"enter or check an entry"}/>}.</p>
      <Link href={"/join?"+query} className="es-primary"><PublicCopy text={"Continue with WPU Passport"}/></Link></>:
      <EntryForm event={slug} division={division} invite={q.invite} plan={plan} returned={q.checkout==="returned"}/>}
    {plan.terms&&<details className="es-entry-notice"><summary><PublicCopy text={"Cancellation and refund terms"}/></summary><p>{plan.terms}</p></details>}
    <p><PublicCopy text={"Questions or changes to a paid entry?"}/> <a href={"mailto:"+plan.contact}><PublicCopy text={"Contact the organiser"}/></a>.</p>
  </section></PublicLocaleSurface></div></main>;
}

