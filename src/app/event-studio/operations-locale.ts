"use client";
import {useLiveLocale} from "./live-locale";
import {operationText,operationError,operationCourt,operationPool,scoredCount,operationRankLabel} from "@/lib/waypoint/operations-messages";
export function useOperationsLocale(){
 const base=useLiveLocale(),locale=base.locale;
 return {...base,t:(text:string)=>operationText(locale,text),message:(text:string)=>operationError(locale,text),
  court:(name:string)=>operationCourt(locale,name),pool:(name:string)=>operationPool(locale,name),
  scored:(played:number,total:number)=>scoredCount(locale,played,total),rank:(label:string)=>operationRankLabel(locale,label)};
}
