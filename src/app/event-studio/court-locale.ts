"use client";
import {useCreatorLocale} from "./creator-locale";
import {courtMessage,courtText} from "@/lib/waypoint/court-messages";
export function useCourtLocale(){
 const base=useCreatorLocale();
 return {...base,t:(text:string)=>courtText(base.locale,text),message:(text:string)=>courtMessage(base.locale,text)};
}
