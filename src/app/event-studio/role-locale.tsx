"use client";
import {useStudioLocale} from "./studio-locale";
import {useScoringRosterLocale} from "./scoring-roster-locale";
import {roleText,roleMessage,roleOutcome} from "@/lib/waypoint/role-messages";
export function useRoleLocale(){
 const base=useScoringRosterLocale();
 return {...base,t:(text:string)=>roleText(base.locale,text),message:(text:string)=>roleMessage(base.locale,text),outcome:(text:string)=>roleOutcome(base.locale,text)};
}
export function RoleCopy({text}:{text:string}){
 const {t,locale}=useRoleLocale();
 return <span lang={locale}>{t(text)}</span>;
}

export function RoleLanguage(){
 const {locale,ready,chooseLocale,messages}=useStudioLocale();
 return <label lang={locale} style={{display:"block",maxWidth:"100%",fontSize:".9rem"}}>{messages.language}
  <select disabled={!ready} aria-label={messages.language} value={locale} style={{minHeight:44,maxWidth:"100%"}} onChange={e=>chooseLocale(e.target.value)}>
   <option value="en" lang="en">English</option><option value="zh-Hans" lang="zh-Hans">简体中文</option>
  </select>
 </label>;
}
