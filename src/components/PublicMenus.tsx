"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {usePublicLocale} from "@/app/event-studio/public-locale";
import { joinWpu, playerSignIn, publicNavigation } from "@/lib/public-paths";

function closeGroups(root: HTMLElement) {
  root.querySelectorAll<HTMLDetailsElement>("details[open]").forEach(group => { group.open = false; });
}

function useMenuDismiss() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !host.contains(event.target)) closeGroups(host);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  return root;
}

function escapeMenu(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Escape" || !(event.target instanceof Element)) return;
  const group = event.target.closest<HTMLDetailsElement>("details[open]");
  if (!group) return;
  event.preventDefault();
  group.open = false;
  group.querySelector<HTMLElement>("summary")?.focus();
}

function Groups({ name, close }: { name: string; close: () => void }) {
  const {t}=usePublicLocale();
  return publicNavigation.map(group => <details className="public-nav-group" name={name} key={group.label}>
    <summary>{t(group.label)}</summary>
    <div className="public-subnav">
      <ul>
        {group.links.map(([label, href]) => <li key={href}><Link href={href} onNavigate={close}>{t(label)}</Link></li>)}
      </ul>
    </div>
  </details>);
}

export function PublicDesktopNavigation() {
  const {t}=usePublicLocale();
  const ref = useMenuDismiss();
  return <div ref={ref} className="public-desktop-menu" onKeyDown={escapeMenu} onBlur={event => {
    if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) closeGroups(event.currentTarget);
  }}>
    <nav className="public-main-nav" aria-label={t("Primary navigation")}>
      <Groups name="wpu-desktop" close={() => { if (ref.current) closeGroups(ref.current); }} />
    </nav>
  </div>;
}

export function PublicMobileNavigation() {
  const {t}=usePublicLocale();
  const ref = useMenuDismiss();
  return <div ref={ref} className="public-mobile-shell" onKeyDown={escapeMenu}>
    <details className="public-mobile-menu" onToggle={event => {
      if (!event.currentTarget.open) closeGroups(event.currentTarget);
    }}>
      <summary>{t("Menu")}</summary>
      <nav aria-label={t("Mobile navigation")}>
        <Groups name="wpu-mobile" close={() => { if (ref.current) closeGroups(ref.current); }} />
      </nav>
    </details>
  </div>;
}


export function PublicAccountMenu(){
  const {t}=usePublicLocale();
  const root=useMenuDismiss();
  const [signedIn,setSignedIn]=useState(false);
  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    function refresh(){
      fetch("/api/auth/session",{cache:"no-store",signal:controller.signal})
        .then(async res=>res.ok&&(await res.json()).authenticated===true)
        .then(value=>{if(active)setSignedIn(value);})
        .catch(()=>{if(active)setSignedIn(false);});
    }
    refresh();
    window.addEventListener("pageshow",refresh);
    return ()=>{active=false;controller.abort();window.removeEventListener("pageshow",refresh);};
  },[]);
  if(!signedIn)return <><Link className="public-signin" href={playerSignIn}>{t("Sign in")}</Link><Link className="public-join" href={joinWpu}>{t("Join WPU")}</Link></>;
  return <div ref={root} className="public-account-menu" onKeyDown={escapeMenu}>
    <details className="public-nav-group">
      <summary>{t("Workspaces")}</summary>
      <nav className="public-subnav" aria-label={t("Your workspaces")}>
        <ul>{[["All workspaces","/workspaces"],["Event Studio","/event-studio"],["My Passport","/passport"]].map(([label,href])=>
          <li key={href}><Link href={href} onNavigate={()=>{if(root.current)closeGroups(root.current);}}>{t(label)}</Link></li>
        )}</ul>
      </nav>
    </details>
  </div>;
}

export function PublicHomeLink({children}:{children:ReactNode}){
 const {t}=usePublicLocale();
 return <Link className="public-logo" href="/" aria-label={t("World Pickleball Union home")}>{children}</Link>;
}
