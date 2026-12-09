"use client";

import {useEffect,useId,useRef,type ReactNode} from "react";

export default function WorkspacePanel({title,onClose,children,busy=false,className=""}:{className?:string;title:string;onClose:()=>void;children:ReactNode;busy?:boolean}){
  const ref=useRef<HTMLDialogElement>(null),heading=useId();
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    dialog.showModal();
    return ()=>{if(dialog.open)dialog.close();};
  },[]);
  return <dialog ref={ref} className={("es-work-panel "+className).trim()} aria-labelledby={heading} onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
    <header><h2 id={heading}>{title}</h2><button type="button" className="es-secondary" disabled={busy} onClick={onClose}>Close</button></header>
    <div className="es-work-panel-body">{children}</div>
  </dialog>;
}
