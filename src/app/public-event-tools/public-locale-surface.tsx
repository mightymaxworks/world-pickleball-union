import type {ReactNode} from "react";
import {studioLocaleConfig} from "../event-studio/studio-brand";
import {StudioLocaleProvider} from "../event-studio/studio-locale";
import {RoleLanguage} from "../event-studio/role-locale";
export function PublicLocaleSurface({children}:{children:ReactNode}){
 const config=studioLocaleConfig();
 return <StudioLocaleProvider config={config}>{config&&<div style={{maxWidth:"18rem",margin:".75rem 0"}}><RoleLanguage/></div>}{children}</StudioLocaleProvider>;
}
