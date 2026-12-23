import type { ReactNode,CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import {PublicLocaleSurface} from "./public-locale-surface";
import {studioInstanceManifest} from "../event-studio/studio-brand";
import {PublicCopy,PublicNav} from "../event-studio/public-locale";
import {brandForeground,WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";

export function PublicShell({children,localized=false}:{children:ReactNode;localized?:boolean}){
  const manifest=localized?studioInstanceManifest():undefined;
  if(manifest&&manifest.instanceId!==WPU_INSTANCE.instanceId){
    const {primary,accent,link}=manifest.theme;
    const onPrimary=brandForeground(primary),onAccent=brandForeground(accent);
    const ink=onPrimary==="#FFFFFF"?primary:"#10263D";
    const style={"--wpu-navy":ink,"--wpu-lime":accent,"--wpu-blue":brandForeground(link)==="#FFFFFF"?link:ink,"--wpe-partner-primary":primary,"--wpe-on-primary":onPrimary,"--wpe-on-accent":onAccent} as CSSProperties;
    const header=<header className="wpe-partner-header" data-waypoint-instance={manifest.instanceId} style={{backgroundColor:primary,color:onPrimary}}>
      <Link href="/events" aria-label={manifest.displayName}>{manifest.logoPath?<Image src={manifest.logoPath} alt={manifest.displayName} width={126} height={42} unoptimized/>:manifest.displayName}</Link>
      <PublicNav label="Primary navigation" className="wpe-partner-nav"><Link href="/events"><PublicCopy text="Events"/></Link><Link href="/passport/entries"><PublicCopy text="My entries"/></Link></PublicNav>
    </header>;
    const footer=<footer className="wpe-partner-footer" style={{backgroundColor:primary,color:onPrimary}}><strong>{manifest.displayName}</strong><PublicNav label="Footer navigation" className="wpe-partner-nav"><Link href="/events"><PublicCopy text="Events"/></Link><Link href="/passport/entries"><PublicCopy text="My entries"/></Link><Link href="/workspaces"><PublicCopy text="Workspaces"/></Link></PublicNav></footer>;
    return <PublicLocaleSurface header={header} footer={footer} mainClass="wpe-partner-public" mainStyle={style}>{children}</PublicLocaleSurface>;
  }
  return localized?<PublicLocaleSurface header={<SiteHeader/>} footer={<SiteFooter/>}>{children}</PublicLocaleSurface>:<><SiteHeader/><main className="wpu-public">{children}</main><SiteFooter/></>;
}
