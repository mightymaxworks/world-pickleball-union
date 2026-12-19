import Image from "next/image";
import Link from "next/link";

export function instanceName() {
  const runtime = globalThis as unknown as Record<symbol, {env?: {WAYPOINT_INSTANCE_NAME?: string}} | undefined>;
  return (runtime[Symbol.for("__cloudflare-context__")]?.env?.WAYPOINT_INSTANCE_NAME ?? process.env.WAYPOINT_INSTANCE_NAME)?.trim();
}

export function StudioBrand(){
  const name = instanceName();
  return <header className="es-header es-wpu-header">
    {name ? <Link href="/" aria-label={name + " home"}>{name}</Link>
      : <Link href="/" aria-label="World Pickleball Union home"><Image width={126} height={42} alt="World Pickleball Union" src="/brand/wpu-logo-approved.png" unoptimized/></Link>}
    <strong>Event Studio</strong><Link className="es-passport" href="/workspaces">Workspaces</Link>
  </header>;
}
