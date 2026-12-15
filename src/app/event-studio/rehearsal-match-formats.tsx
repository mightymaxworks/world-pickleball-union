"use client";

import type {MatchFormats} from "@/lib/tournaments/round-robin";
import MatchFormatSettings,{type MatchStage} from "./match-format-settings";

export default function RehearsalMatchFormats({current,stages,onSave}:{current:MatchFormats;stages:readonly MatchStage[];onSave:(formats:MatchFormats)=>void}){
  return <div className="es-fields">
    <p>These rules apply to this private rehearsal. Save the competition rules in Prepare or Draw.</p>
    <MatchFormatSettings current={current} stages={stages} onSave={onSave} label="Save rehearsal format"/>
  </div>;
}
