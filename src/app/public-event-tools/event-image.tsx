import Image from "next/image";
import {studioInstanceManifest} from "../event-studio/studio-brand";
import {WPU_INSTANCE} from "@/lib/waypoint/instance-manifest";
export function EventImage({src,variant="card"}:{src?:string|null;variant?:"card"|"banner"}){
  const manifest=studioInstanceManifest();
  const partner=manifest&&manifest.instanceId!==WPU_INSTANCE.instanceId?manifest:undefined;
  return <div className="wpe-event-image" data-variant={variant} data-default={!src||undefined}>
    {src||!partner||partner.logoPath?<Image src={src||partner?.logoPath||"/brand/wpu-logo-approved.png"} alt="" width={640} height={320} unoptimized/>:<strong className="wpe-partner-cover-name">{partner.displayName}</strong>}
  </div>;
}
