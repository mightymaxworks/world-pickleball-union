"use client";
import {useEntryLocale} from "./entry-locale";
import {scoringRosterText} from "@/lib/waypoint/scoring-roster-messages";
export function useScoringRosterLocale(){
 const base=useEntryLocale();
 const t=(text:string)=>scoringRosterText(base.locale,text);
 return {...base,t,message:(text:string)=>t(text)};
}
