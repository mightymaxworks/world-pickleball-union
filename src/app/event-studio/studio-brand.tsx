import Image from "next/image";
import Link from "next/link";
export function StudioBrand(){
  return <header className="es-header es-wpu-header">
    <Link href="/" aria-label="World Pickleball Union home"><Image width={126} height={42} alt="World Pickleball Union" src="/brand/wpu-logo-approved.png" unoptimized/></Link>
    <strong>Event Studio</strong><Link className="es-passport" href="/workspaces">Workspaces</Link>
  </header>;
}
