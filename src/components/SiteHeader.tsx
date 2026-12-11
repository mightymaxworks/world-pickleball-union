import Image from "next/image";
import Link from "next/link";

import { PublicAccountMenu, PublicDesktopNavigation, PublicMobileNavigation } from "./PublicMenus";

export default function SiteHeader() {
  return <header className="site-header public-header">
    <div className="public-header-inner">
      <Link className="public-logo" href="/" aria-label="World Pickleball Union home">
        <Image src="/brand/wpu-logo-approved.png" alt="World Pickleball Union" width={640} height={210} priority />
      </Link>
      <PublicDesktopNavigation />
      <div className="public-header-actions">
        <PublicAccountMenu />
        <PublicMobileNavigation />
      </div>
    </div>
  </header>;
}
