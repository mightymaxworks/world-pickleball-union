"use client";
import {useCourtLocale} from "./court-locale";
import {entryText,entryMessage} from "@/lib/waypoint/entry-messages";
export function useEntryLocale(){
 const base=useCourtLocale();
 return {...base,t:(text:string)=>entryText(base.locale,text),message:(text:string)=>entryMessage(base.locale,text)};
}
