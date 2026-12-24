"use client";
import Link from "next/link";
import {usePublicLocale} from "@/app/event-studio/public-locale";
export default function ReplayLink({slug}:{slug:string}){
 const {locale}=usePublicLocale();
 return <Link className="wpe-button" href={"/events/"+encodeURIComponent(slug)+"/replays?lang="+locale}>{locale==="zh-Hans"?"比赛回放":"Match replays"}</Link>;
}