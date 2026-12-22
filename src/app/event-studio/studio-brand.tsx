import Image from "next/image";
import Link from "next/link";
import {brandForeground,configuredWaypointInstance,WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";
import StudioLanguage from "./studio-language";

function instanceEnvironment(){
 const runtime=globalThis as unknown as Record<symbol,{env?:{WAYPOINT_INSTANCE_NAME?:string;WAYPOINT_INSTANCE_MANIFEST?:string}}|undefined>;
 return runtime[Symbol.for("__cloudflare-context__")]?.env;
}
export function studioInstanceManifest(){
 const env=instanceEnvironment();return configuredWaypointInstance(env?.WAYPOINT_INSTANCE_MANIFEST??process.env.WAYPOINT_INSTANCE_MANIFEST);
}
// The first-party WPU instance needs no new provider binding to opt into the
// bilingual preview. A legacy name-only partner is not silently assigned the
// WPU preference key; configured instance manifests remain authoritative.
export function studioLocaleConfig(){
 const manifest=studioInstanceManifest();
 return manifest??(instanceName()?undefined:{instanceId:WPU_INSTANCE.instanceId,defaultLocale:WPU_INSTANCE.defaultLocale,displayName:"WPU"});
}
export function instanceName(){
 const env=instanceEnvironment(),manifest=configuredWaypointInstance(env?.WAYPOINT_INSTANCE_MANIFEST??process.env.WAYPOINT_INSTANCE_MANIFEST);
 return manifest?.displayName??(env?.WAYPOINT_INSTANCE_NAME??process.env.WAYPOINT_INSTANCE_NAME)?.trim();
}

export function StudioBrand(){
 const env=instanceEnvironment(),manifest=configuredWaypointInstance(env?.WAYPOINT_INSTANCE_MANIFEST??process.env.WAYPOINT_INSTANCE_MANIFEST);
 const name=manifest?.displayName??instanceName();
 const localeConfig=studioLocaleConfig();
 return <header className="es-header es-wpu-header" data-waypoint-instance={manifest?.instanceId} style={manifest?{backgroundColor:manifest.theme.primary,color:brandForeground(manifest.theme.primary),flexWrap:"wrap"}:localeConfig?{flexWrap:"wrap"}:undefined}>
   {manifest?<Link href="/" aria-label={manifest.displayName+" home"} style={{color:"inherit",overflowWrap:"anywhere",maxWidth:"100%"}}>{manifest.logoPath?<Image width={126} height={42} alt={manifest.displayName} src={manifest.logoPath} unoptimized/>:manifest.displayName}</Link>:
     name?<Link href="/" aria-label={name+" home"}>{name}</Link>:<Link href="/" aria-label="World Pickleball Union home"><Image width={126} height={42} alt="World Pickleball Union" src="/brand/wpu-logo-approved.png" unoptimized/></Link>}
   {localeConfig?<StudioLanguage instanceId={localeConfig.instanceId} defaultLocale={localeConfig.defaultLocale}/>:<><strong>Event Studio</strong><Link className="es-passport" href="/workspaces">Workspaces</Link></>}
 </header>;
}

