
import {RoleCopy} from "../role-locale";
import type {Metadata} from "next";
import Link from "next/link";
import {signedInAccount} from "@/lib/control/http";
import {StudioBrand,studioLocaleConfig} from "../studio-brand";
import {StudioLocaleProvider} from "../studio-locale";
import OfficialDesk from "./official-desk";
import "../studio.css";
import "../connected.css";
import "../experience-foundation.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"WPU Match Officials",robots:{index:false,follow:false}};
export default async function OfficialPage(){
  const account=await signedInAccount().catch(()=>null);
  return <><StudioBrand/><main className="es es-role-desk" data-waypoint-experience="2.1"><div className="es-shell"><StudioLocaleProvider config={studioLocaleConfig()}><section className="es-gate">
    <h1><RoleCopy text="My matches"/></h1><p><RoleCopy text="Report completed game scores and court updates. The tournament desk verifies results."/></p>
    {account?<OfficialDesk account={account}/>:<Link className="es-primary" href="/join?mode=login&from=match-official"><RoleCopy text="Sign in with WPU Passport"/></Link>}
  </section></StudioLocaleProvider></div></main></>;
}


