"use client";
import {useLiveLocale} from "./live-locale";
import {teamText,teamMessage} from "@/lib/waypoint/team-messages";
export function useTeamLocale(){
 const base=useLiveLocale();
 const t=(text:string)=>teamText(base.locale,text);
 return {...base,t,message:(text:string)=>teamMessage(base.locale,text)};
}
