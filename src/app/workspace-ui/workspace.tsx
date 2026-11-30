import type { ReactNode } from "react";
import "./workspace.css";

export function WorkspaceStatus({children,tone="neutral"}:{children:ReactNode;tone?:"neutral"|"ready"|"attention"}) {
  return <span className={"wpu-work-status wpu-work-"+tone}>{children}</span>;
}

export function WorkspaceNext({title,detail,action}:{title:string;detail:ReactNode;action?:ReactNode}) {
  return <section className="wpu-work-next">
    <div><h2>{title}</h2><p>{detail}</p></div>{action&&<div className="wpu-work-action">{action}</div>}
  </section>;
}
