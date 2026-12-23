import type {Metadata} from "next";
import {PublicLocaleSurface} from "@/app/public-event-tools/public-locale-surface";
import PlayerUpdates from "./player-updates";
import "../../event-studio/studio.css";
import "./updates.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"My updates",robots:{index:false,follow:false}};
export default function UpdatesPage(){
 return <main className="es"><div className="es-shell"><PublicLocaleSurface><PlayerUpdates/></PublicLocaleSurface></div></main>;
}
