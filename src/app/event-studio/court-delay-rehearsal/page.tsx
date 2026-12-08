import type {Metadata} from "next";
import Image from "next/image";
import Link from "next/link";
import CourtDelayDrill from "./drill";
import "../studio.css";
import "../connected.css";

export const metadata:Metadata={title:"Rehearse a court delay | WPU Event Studio",robots:{index:false,follow:false}};
export default function CourtDelayRehearsalPage(){
  return <main className="es">
    <header className="es-header"><Link href="/" aria-label="World Pickleball Union home"><Image width={126} height={42} alt="World Pickleball Union" src="/brand/wpu-logo-approved.png" unoptimized/></Link><strong>Event Studio</strong></header>
    <div className="es-shell"><CourtDelayDrill/></div>
    <footer className="es-footer">Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.</footer>
  </main>;
}
