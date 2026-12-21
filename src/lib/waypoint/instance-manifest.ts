import {parseWaypointLocale,type WaypointLocale} from "./locale.ts";

// Runtime presentation configuration only. Database bindings, tokens,
// account data, provider secrets and access grants are deliberately absent.
export type WaypointInstanceManifest={version:1;instanceId:string;displayName:string;publicOrigin:string;defaultLocale:WaypointLocale;timezone:string;
 theme:{primary:string;accent:string;link:string};logoPath?:string};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const only=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).every(k=>keys.includes(k));
const color=(v:unknown):v is string=>typeof v==="string"&&/^#[0-9a-fA-F]{6}$/.test(v);
export const WPU_INSTANCE:WaypointInstanceManifest={version:1,instanceId:"world-pickleball-union",displayName:"World Pickleball Union",publicOrigin:"https://worldpickleball.world",defaultLocale:"en",timezone:"UTC",theme:{primary:"#0B2A66",accent:"#C6FF3D",link:"#2B6FFF"},logoPath:"/brand/wpu-logo-approved.png"};
export function parseWaypointInstanceManifest(value:unknown):WaypointInstanceManifest|undefined{
 if(!record(value)||!only(value,["version","instanceId","displayName","publicOrigin","defaultLocale","timezone","theme","logoPath"])||value.version!==1)return;
 const {instanceId,displayName,publicOrigin,defaultLocale,timezone,theme,logoPath}=value;
 if(typeof instanceId!=="string"||!/^[a-z][a-z0-9-]{1,62}$/.test(instanceId)||typeof displayName!=="string"||!displayName.trim()||displayName.trim().length>80||/[\x00-\x1f\x7f]/.test(displayName)||typeof publicOrigin!=="string"||typeof timezone!=="string"||timezone.length>100||!parseWaypointLocale(defaultLocale)||
   !record(theme)||!only(theme,["primary","accent","link"])||!color(theme.primary)||!color(theme.accent)||!color(theme.link))return;
 try{const url=new URL(publicOrigin);if(url.protocol!=="https:"||url.origin!==publicOrigin||url.username||url.password)return;new Intl.DateTimeFormat("en",{timeZone:timezone});}catch{return;}
 if(logoPath!==undefined&&(typeof logoPath!=="string"||!/^\/brand\/[A-Za-z0-9_-]+\.(png|webp|svg)$/.test(logoPath)))return;
 return {version:1,instanceId,displayName:displayName.trim(),publicOrigin,defaultLocale:parseWaypointLocale(defaultLocale)!,timezone,theme:{primary:theme.primary,accent:theme.accent,link:theme.link},...(logoPath?{logoPath}:{})};
}
export function configuredWaypointInstance(raw:unknown):WaypointInstanceManifest|undefined{
 if(raw===undefined||raw==="")return;
 if(typeof raw!=="string"||raw.length>8192)throw Error("Invalid Waypoint instance manifest");
 let parsed:WaypointInstanceManifest|undefined;
 try{parsed=parseWaypointInstanceManifest(JSON.parse(raw));}catch{/* fail closed below */}
 if(!parsed)throw Error("Invalid Waypoint instance manifest");
 return parsed;
}
export function brandForeground(hex:string){
 if(!color(hex))throw Error("Invalid brand color");
 const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
 const l=.2126*c[0]+.7152*c[1]+.0722*c[2];
 return l>.179?"#000000":"#FFFFFF";
}
