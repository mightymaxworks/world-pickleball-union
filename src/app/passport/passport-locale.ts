"use client";
import {useStudioLocale} from "../event-studio/studio-locale";
import {passportText,passportMessage} from "@/lib/waypoint/passport-messages";
export function usePassportLocale(){
 const base=useStudioLocale();
 return {...base,t:(text:string)=>passportText(base.locale,text),message:(text:string)=>passportMessage(base.locale,text)};
}
