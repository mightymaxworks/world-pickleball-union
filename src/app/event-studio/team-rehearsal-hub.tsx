import { useState } from "react";
import type { View } from "@/lib/events/workspace";
import TeamRehearsal from "./team-rehearsal";
import TeamTournamentRehearsal from "./team-tournament-rehearsal";

export default function TeamRehearsalHub(props:{view:View;onView:(v:View)=>void;onExit:()=>void}) {
  const [mode,setMode]=useState<"fixture"|"tournament">("fixture");
  return <>
    <div className="es-reg-actions es-team-format" role="group" aria-label="Team rehearsal format">
      <button type="button" className={mode==="fixture"?"es-primary":"es-secondary"} aria-pressed={mode==="fixture"} onClick={()=>{
        if(mode!=="fixture"){setMode("fixture");props.onView("home");}
      }}>Single fixture</button>
      <button type="button" className={mode==="tournament"?"es-primary":"es-secondary"} aria-pressed={mode==="tournament"} onClick={()=>{
        if(mode!=="tournament"){setMode("tournament");props.onView("home");}
      }}>Pools + knockout</button>
    </div>
    <div hidden={mode!=="fixture"}><TeamRehearsal {...props}/></div>
    <div hidden={mode!=="tournament"}><TeamTournamentRehearsal {...props}/></div>
  </>;
}
