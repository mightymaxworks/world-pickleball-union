"use client";
import {createContext,useCallback,useContext,useSyncExternalStore,type ReactNode} from "react";
import {resolveWaypointLocale,type WaypointLocale} from "@/lib/waypoint/locale";
import {studioMessages} from "@/lib/waypoint/studio-messages";
type Config={instanceId:string;defaultLocale:WaypointLocale;displayName:string};
const context=createContext<Config>({instanceId:"",defaultLocale:"en",displayName:"WPU"});
function subscribe(change:()=>void){
 window.addEventListener("storage",change);window.addEventListener("waypoint:locale",change);
 return ()=>{window.removeEventListener("storage",change);window.removeEventListener("waypoint:locale",change);};
}
const noopSubscribe=()=>()=>{};
const clientReady=()=>true;
const serverReady=()=>false;
export function useLocalePreference(instanceId:string,defaultLocale:WaypointLocale){
 const key="waypoint.locale."+instanceId;
 const snapshot=useCallback(()=>{if(!instanceId)return defaultLocale;try{return resolveWaypointLocale(localStorage.getItem(key),defaultLocale);}catch{return defaultLocale;}},[key,defaultLocale,instanceId]);
 const server=useCallback(()=>defaultLocale,[defaultLocale]);
 const locale=useSyncExternalStore(subscribe,snapshot,server);
 const ready=useSyncExternalStore(noopSubscribe,clientReady,serverReady);
 function chooseLocale(next:unknown){if(!instanceId)return;try{localStorage.setItem(key,resolveWaypointLocale(next,defaultLocale));window.dispatchEvent(new Event("waypoint:locale"));}catch{/* optional browser preference */}}
 return {locale,ready,chooseLocale,messages:studioMessages(locale)};
}
export function StudioLocaleProvider({config,children}:{config?:Config;children:ReactNode}){
 return <context.Provider value={config??{instanceId:"",defaultLocale:"en",displayName:"WPU"}}>{children}</context.Provider>;
}
export function useStudioLocale(){
 const config=useContext(context);
 return {...useLocalePreference(config.instanceId,config.defaultLocale),brand:config.displayName};
}

