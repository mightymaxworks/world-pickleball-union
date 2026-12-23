"use client";
import {localizedDivisionName,localizedEventField,type EventDisplayCopy} from "@/lib/events/display-copy";
import type {EventDraft} from "@/lib/events/model";
import type {ReactNode} from "react";
import {useStudioLocale} from "./studio-locale";
import {publicText,publicDate,publicCount,publicTimeZone,publicCourtName,publicMatchDetail} from "@/lib/waypoint/public-messages";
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

export function PublicDivisionName({name,copy,id}:{name:string;copy?:EventDisplayCopy;id?:string}){
 return localizedDivisionName(name,usePublicLocale().locale,copy,id);
}
export function PublicEventField({draft,field,fallback}:{draft:Pick<EventDraft,"title"|"venue"|"description"|"displayCopy">;field:"title"|"venue"|"description";fallback?:string}){
 const {locale,t}=usePublicLocale();return localizedEventField(draft,field,locale)||(fallback?t(fallback):"");
}
export function PublicCapacity({capacity,unit}:{capacity:number;unit:string}){
 const {locale,t}=usePublicLocale();return locale==="zh-Hans"?"最多 "+capacity+" "+t(unit):"Up to "+capacity+" "+t(unit);
}

export function PublicNav({label,className,children}:{label:string;className?:string;children:ReactNode}){
 return <nav className={className} aria-label={usePublicLocale().t(label)}>{children}</nav>;
}

export function PublicTimezone({value}:{value:string}){return publicTimeZone(usePublicLocale().locale,value);}
export function PublicCourtName({value}:{value:string}){return publicCourtName(usePublicLocale().locale,value);}

export function PublicMatchDescription({value}:{value?:string}){return publicMatchDetail(usePublicLocale().locale,value??"");}
export function PublicRegion({label,className,children}:{label:string;className?:string;children:ReactNode}){
 return <section className={className} aria-label={usePublicLocale().t(label)}>{children}</section>;
}
