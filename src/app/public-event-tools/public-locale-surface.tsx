import type {ReactNode,CSSProperties} from "react";
import {studioLocaleConfig} from "../event-studio/studio-brand";
import {StudioLocaleProvider} from "../event-studio/studio-locale";
import {RoleLanguage} from "../event-studio/role-locale";
export function PublicLocaleSurface({children,header,footer,mainStyle,mainClass}:{children:ReactNode;header?:ReactNode;footer?:ReactNode;mainStyle?:CSSProperties;mainClass?:string}){
 const config=studioLocaleConfig();
 const content=<>{config&&<div style={{maxWidth:"18rem",margin:".75rem 0"}}><RoleLanguage/></div>}{children}</>;
 // Entry/results/Passport supply their own main element; only PublicShell supplies chrome.
 return <StudioLocaleProvider config={config}>{header||footer?<>{header}<main className={"wpu-public"+(mainClass?" "+mainClass:"")} style={mainStyle}>{content}</main>{footer}</>:content}</StudioLocaleProvider>;
}
