import Image from "next/image";
import {studioInstanceManifest} from "../event-studio/studio-brand";
import {brandForeground,WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";

// An absent or unpublished upload always uses a decorative branded cover.
// No draft bytes, generated venue photo, or invented sponsor is displayed.
export function EventImage({src,variant="card"}:{src?:string|null;variant?:"card"|"banner"}){
  const brand=studioInstanceManifest()??WPU_INSTANCE;
  return <div className="wpe-event-image" data-variant={variant} data-default={!src||undefined}
    style={!src?{backgroundColor:brand.theme.primary,color:brandForeground(brand.theme.primary),"--cover-accent":brand.theme.accent} as React.CSSProperties:undefined}>
    {src?<Image src={src} alt="" width={640} height={320} unoptimized/>:
      <div className="wpe-default-cover" aria-hidden="true">
        <span className="wpe-cover-court"/><span className="wpe-cover-ball"/>
        {brand.logoPath?<Image src={brand.logoPath} alt="" width={640} height={320} unoptimized/>:
          <strong className="wpe-partner-cover-name">{brand.displayName}</strong>}
      </div>}
  </div>;
}
