
import {useRehearsalLocale} from "./rehearsal-locale";
import type { ReactNode, Ref } from "react";

export default function RehearsalHeading({title,summary,label="Private rehearsal",children,headingRef}:{title:string;summary?:ReactNode;label?:string;children?:ReactNode;headingRef?:Ref<HTMLHeadingElement>}){
  const {t}=useRehearsalLocale();
  return <header className="es-rehearsal-heading">
    <div><div className="es-rehearsal-heading-title"><h1 ref={headingRef} tabIndex={headingRef?-1:undefined}>{title}</h1><span>{t(label)}</span></div>{summary&&<p>{summary}</p>}</div>
    {children&&<div className="rh-actions es-rehearsal-heading-actions">{children}</div>}
  </header>;
}

