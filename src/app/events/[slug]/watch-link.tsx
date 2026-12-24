"use client";
import Link from "next/link";
import {usePublicLocale} from "@/app/event-studio/public-locale";
export default function WatchLink({slug}:{slug:string}){
 const {locale}=usePublicLocale();
 return <Link className="wpe-button" href={"/events/"+encodeURIComponent(slug)+"/watch?lang="+locale}>{locale==="zh-Hans"?"观看直播":"Watch live"}</Link>;
}
