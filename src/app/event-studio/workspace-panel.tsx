"use client";
import {useLiveLocale} from "./live-locale";


import {useEffect,useId,useRef,type ReactNode} from "react";

export default function WorkspacePanel({title,onClose,children,busy=false,className=""}:{className?:string;title:string;onClose:()=>void;children:ReactNode;busy?:boolean}){
  const {t:tr,locale}=useLiveLocale();
  const ref=useRef<HTMLDialogElement>(null),heading=useId();
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    const opener=document.activeElement instanceof HTMLElement?document.activeElement:undefined;
    dialog.showModal();
    return ()=>{
      if(dialog.open)dialog.close();
      // Loading and match dialogs can replace each other. Never steal focus from the next dialog.
      requestAnimationFrame(()=>{
        if(opener?.isConnected&&!document.querySelector("dialog[open]")&&document.activeElement===document.body)opener.focus({preventScroll:true});
      });
    };
  },[]);
  return <dialog ref={ref} className={("es-work-panel "+className).trim()} aria-labelledby={heading} onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
    <header><h2 id={heading}>{title}</h2><button type="button" className="es-secondary" disabled={busy} onClick={onClose}>{tr("Close")}</button></header>
    <div className="es-work-panel-body">{children}</div>
  </dialog>;
}

