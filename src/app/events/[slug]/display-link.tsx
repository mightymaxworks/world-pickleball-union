"use client";
import Link from "next/link";
import {usePublicLocale} from "@/app/event-studio/public-locale";
import {displayLabels} from "@/lib/public-events/display-language";
export default function DisplayLink({slug}:{slug:string}){
 const {locale}=usePublicLocale();
 return <Link className="wpe-button" href={"/events/"+encodeURIComponent(slug)+"/display?"+new URLSearchParams({lang:locale})}>{displayLabels(locale).courtScreen}</Link>;
}
