
import {useRehearsalLocale} from "./rehearsal-locale";
import { useState } from "react";
import type { View } from "@/lib/events/workspace";
import type { Rules } from "@/lib/team-events/fixture";
import {defaultTeamFormat,teamFormats,type TeamFormat,type TeamPoolCount} from "@/lib/team-events/tournament";
import TeamRehearsal from "./team-rehearsal";
import TeamTournamentRehearsal from "./team-tournament-rehearsal";

export default function TeamRehearsalHub(props:{rules?:Rules;format?:TeamFormat;names?:string[];poolCount?:TeamPoolCount;thirdPlace?:boolean;scoring?:import("@/lib/tournaments/league").LeagueScoring;view:View;onView:(v:View)=>void;onExit:()=>void}) {
  const {t}=useRehearsalLocale();
  const [mode,setMode]=useState<"fixture"|"tournament">(props.rules?"tournament":"fixture");
  return <>
    <div className="es-reg-actions es-team-format" role="group" aria-label={t("Team rehearsal format")}>
      <button type="button" className={mode==="fixture"?"es-primary":"es-secondary"} aria-pressed={mode==="fixture"} onClick={()=>{
        if(mode!=="fixture"){setMode("fixture");props.onView("home");}
      }}>{t("Single fixture")}</button>
      <button type="button" className={mode==="tournament"?"es-primary":"es-secondary"} aria-pressed={mode==="tournament"} onClick={()=>{
        if(mode!=="tournament"){setMode("tournament");props.onView("home");}
      }}>{t(teamFormats[props.format??defaultTeamFormat])}</button>
    </div>
    <div hidden={mode!=="fixture"}><TeamRehearsal {...props}/></div>
    <div hidden={mode!=="tournament"}><TeamTournamentRehearsal {...props}/></div>
  </>;
}

