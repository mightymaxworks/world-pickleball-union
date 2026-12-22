"use client";
import {useStudioLocale} from "./studio-locale";
import {publicText,publicDate,publicCount} from "@/lib/waypoint/public-messages";
import {useCreatorLocale} from "./creator-locale";
import type {Division} from "@/lib/events/competition";
import {displayDate} from "@/lib/events/model";
export function usePublicLocale(){
 const {locale}=useStudioLocale();
 return {locale,t:(text:string)=>publicText(locale,text),date:(value:string)=>publicDate(locale,value,displayDate(value)),count:(n:number,kind:"later"|"finished"|"matching")=>publicCount(locale,n,kind)};
}
export function PublicCopy({text}:{text:string}){return usePublicLocale().t(text);}
export function PublicDate({value}:{value:string}){return usePublicLocale().date(value);}

export function PublicEntryDescription({division}:{division:Division}){return useCreatorLocale().entry(division);}
export function PublicDeadline({seconds,timezone}:{seconds:number;timezone:string}){
 const {locale,t}=usePublicLocale();
 const closing=new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":"en-SG",{dateStyle:"medium",timeStyle:"short",timeZone:timezone}).format(new Date(seconds*1000));
 return <>{t("Entries close ")}{closing} · {timezone}</>;
}

// One text node preserves the live score as a coherent phrase for screen readers and initial HTML.
export function PublicLiveScore({score}:{score:string}){
 const {t}=usePublicLocale();
 return t("Live score")+" "+score+" · "+t("Not a result");
}
