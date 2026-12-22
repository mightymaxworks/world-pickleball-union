import Image from "next/image";

import { PublicAccountMenu, PublicDesktopNavigation, PublicMobileNavigation, PublicHomeLink } from "./PublicMenus";

export default function SiteHeader() {
  return <header className="site-header public-header">
    <div className="public-header-inner">
      <PublicHomeLink>
        <Image src="/brand/wpu-logo-approved.png" alt="World Pickleball Union" width={640} height={210} priority />
      </PublicHomeLink>
      <PublicDesktopNavigation />
      <div className="public-header-actions">
        <PublicAccountMenu />
        <PublicMobileNavigation />
      </div>
    </div>
  </header>;
}
