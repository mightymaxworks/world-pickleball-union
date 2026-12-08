import type {Metadata} from "next";
import Image from "next/image";
import Link from "next/link";
import ChampionshipWorkspace from "./workspace";
import "../studio.css";
import "../connected.css";
import "./workspace.css";

export const metadata:Metadata={title:"Championship rehearsal | WPU Event Studio",robots:{index:false,follow:false}};
export default function ChampionshipRehearsalPage(){
  return <main className="es">
    <header className="es-header"><Link href="/" aria-label="World Pickleball Union home"><Image width={126} height={42} alt="World Pickleball Union" src="/brand/wpu-logo-approved.png" unoptimized/></Link><strong>Event Studio</strong></header>
    <div className="es-shell"><ChampionshipWorkspace/></div>
    <footer className="es-footer">Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.</footer>
  </main>;
}
