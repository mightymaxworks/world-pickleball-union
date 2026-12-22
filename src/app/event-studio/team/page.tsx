import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {signedInAccount} from "@/lib/control/http";
import {isEventId} from "@/lib/events/model";
import {privateTeamPilotEnabled} from "@/lib/team-events/private-service";
import {StudioBrand,studioLocaleConfig} from "../studio-brand";
import {StudioLocaleProvider} from "../studio-locale";
import TeamDesk from "./team-desk";
import "../studio.css";
import "../connected.css";
import "../experience-foundation.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"My team · WPU",robots:{index:false,follow:false}};

export default async function TeamPage({searchParams}:{searchParams:Promise<{event?:string|string[]}>}){
  const {event}=await searchParams;
  if(!isEventId(event)||!privateTeamPilotEnabled(event))notFound();
  const account=await signedInAccount().catch(()=>null);
  return <><StudioBrand/><main className="es es-role-desk" data-waypoint-experience="2.1"><div className="es-shell"><StudioLocaleProvider config={studioLocaleConfig()}><TeamDesk key={event} event={event} signedIn={!!account}/></StudioLocaleProvider></div></main></>;
}


