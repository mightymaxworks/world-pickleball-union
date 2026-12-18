import type {Metadata} from "next";
import Link from "next/link";
import {signedInAccount} from "@/lib/control/http";
import OfficialDesk from "./official-desk";
import "../studio.css";
import "../connected.css";
import "../experience-foundation.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"WPU Match Officials",robots:{index:false,follow:false}};
export default async function OfficialPage(){
  const account=await signedInAccount().catch(()=>null);
  return <main className="es es-role-desk" data-waypoint-experience="2.1"><div className="es-shell"><section className="es-gate">
    <h1>My matches</h1><p>Report completed game scores and court updates. The tournament desk verifies results.</p>
    {account?<OfficialDesk account={account}/>:<Link className="es-primary" href="/join?mode=login&from=match-official">Sign in with WPU Passport</Link>}
  </section></div></main>;
}

