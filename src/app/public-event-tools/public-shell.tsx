import type { ReactNode } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
export function PublicShell({children}:{children:ReactNode}){
  return <><SiteHeader/><main className="wpu-public">{children}</main><SiteFooter/></>;
}
