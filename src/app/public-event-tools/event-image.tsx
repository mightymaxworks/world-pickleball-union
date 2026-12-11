import Image from "next/image";
export function EventImage({src,variant="card"}:{src?:string|null;variant?:"card"|"banner"}){
  return <div className="wpe-event-image" data-variant={variant} data-default={!src||undefined}>
    <Image src={src||"/brand/wpu-logo-approved.png"} alt="" width={640} height={320} unoptimized/>
  </div>;
}
