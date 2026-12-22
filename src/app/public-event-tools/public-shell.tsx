import type { ReactNode } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import {PublicLocaleSurface} from "./public-locale-surface";
export function PublicShell({children,localized=false}:{children:ReactNode;localized?:boolean}){
  return localized?<PublicLocaleSurface header={<SiteHeader/>} footer={<SiteFooter/>}>{children}</PublicLocaleSurface>:<><SiteHeader/><main className="wpu-public">{children}</main><SiteFooter/></>;
}

