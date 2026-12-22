"use client";
import {useScoringRosterLocale} from "./scoring-roster-locale";
import {liveText} from "@/lib/waypoint/live-messages";
export function useLiveLocale(){
 const base=useScoringRosterLocale();
 const t=(text:string)=>liveText(base.locale,text);
 return {...base,t,message:(text:string)=>t(text)};
}
