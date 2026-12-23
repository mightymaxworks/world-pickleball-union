"use client";
import {usePathname} from "next/navigation";
import {useLocalePreference} from "./studio-locale";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import {publicText} from "@/lib/waypoint/public-messages";
export default function PlatformCredit({config}:{config?:{instanceId:string;defaultLocale:WaypointLocale}}){
 const path=usePathname();
 const {locale}=useLocalePreference(config?.instanceId??"",config?.defaultLocale??"en");
 // These standalone screens render a server-localised footer from their explicit display locale.
 if(/^\/event-studio\/court-calls(?:\/|$)/.test(path??""))return null;
 const competition=/^\/(events|event-studio|passport\/(?:entries|updates))(?:\/|$)/.test(path??"");
 const selected=competition?locale:"en";
 return <aside className="wpu-platform-credit" lang={selected} aria-label={selected==="zh-Hans"?"WPU 平台信息":"WPU platform branding"}><p>{publicText(selected,"Powered by Waypoint and OurOwn. (c) World Pickleball Union 2026. All Rights Reserved.")}</p></aside>;
}
