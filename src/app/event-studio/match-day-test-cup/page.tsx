import type {Metadata} from "next";
import Image from "next/image";
import Link from "next/link";
import ChampionshipWorkspace from "../championship-rehearsal/workspace";
import "../studio.css";
import "../connected.css";
import "../championship-rehearsal/workspace.css";

export const metadata:Metadata={title:"Match Day Test Cup | WPU Event Studio",robots:{index:false,follow:false}};
export default function MatchDayTestCupPage(){
  return <main className="es">
    <header className="es-header"><Link href="/" aria-label="World Pickleball Union home"><Image width={126} height={42} src="/brand/wpu-logo-approved.png" alt="WPU" unoptimized/></Link><strong>Practice only</strong></header>
    <div className="es-shell"><ChampionshipWorkspace drill="match-day"/></div>
    <footer className="es-footer">Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.</footer>
  </main>;
}
