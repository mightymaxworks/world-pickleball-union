"use client";
import {useRoleLocale} from "./role-locale";
import {rehearsalText,rehearsalMessage} from "@/lib/waypoint/rehearsal-messages";
export function useRehearsalLocale(){
 const base=useRoleLocale();
 return {...base,t:(text:string)=>rehearsalText(base.locale,text),message:(text:string)=>rehearsalMessage(base.locale,text)};
}
