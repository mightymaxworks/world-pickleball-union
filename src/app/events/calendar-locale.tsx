"use client";
import type {ReactNode} from "react";
import Link from "next/link";
import Form from "next/form";
import {eventTypes} from "@/lib/public-events/model";
import {usePublicLocale} from "../event-studio/public-locale";
import {displayDate} from "@/lib/events/model";
import {publicCalendarMonth,publicCalendarCount,publicCalendarDayLabel} from "@/lib/waypoint/public-messages";

export function CalendarRegion({as:Tag="section",label,className,children}:{as?:"section"|"nav";label:string;className:string;children:ReactNode}){
 const {t}=usePublicLocale();
 return <Tag aria-label={t(label)} className={className}>{children}</Tag>;
}
export function CalendarFilters({isMonth,month,location,name,type,source,open,from,to}:{isMonth:boolean;month:string;location:string;name:string;type:string;source:string;open:boolean;from:string;to:string}){
 const {t}=usePublicLocale();
 return <details className="wpe-filter-box" open={location||type||source||open||from||to?true:undefined}>
  <summary>{t("Filter events")}</summary>
  <Form action="/events" className="wpe-panel wpe-form wpe-filters" aria-label={t("Filter events")}>
    {isMonth&&<><input type="hidden" name="view" value="month"/><input type="hidden" name="month" value={month}/></>}
    <input type="hidden" name="name" value={name}/>
    <label>{t("Location")}<input name="location" defaultValue={location} placeholder={t("City or venue")} maxLength={100}/></label>
    <label>{t("Type")}<select name="type" defaultValue={type}><option value="">{t("Any type")}</option>{eventTypes.map(kind=><option key={kind} value={kind}>{t(kind[0].toUpperCase()+kind.slice(1))}</option>)}</select></label>
    <label>{t("Listed by")}<select name="source" defaultValue={source}><option value="">{t("Everyone")}</option><option value="wpu">WPU</option><option value="community">{t("Community")}</option></select></label>
    <label>{t("From")}<input type="date" name="from" defaultValue={from}/></label>
    <label>{t("To")}<input type="date" name="to" defaultValue={to}/></label>
    <label className="wpe-check"><input type="checkbox" name="open" value="yes" defaultChecked={open}/> {t("Registration open")}</label>
    <div className="wpe-actions"><button className="wpe-button wpe-primary">{t("Filter")}</button><Link className="wpe-inline" href="/events">{t("Clear")}</Link></div>
  </Form>
 </details>;
}
export function CalendarMonth({month}:{month:string}){
 const {locale}=usePublicLocale();
 return <h2>{publicCalendarMonth(locale,month)}</h2>;
}
export function CalendarDayCount({day,count}:{day:string;count:number}){
 const {locale}=usePublicLocale();
 return <a aria-label={publicCalendarDayLabel(locale,count,day,displayDate(day))} className="wpe-day-summary" href={"#day-"+day}>{publicCalendarCount(locale,count)}</a>;
}

export function CalendarSearch({name,filters}:{name:string;filters:Record<string,string>}){
 const {t}=usePublicLocale();
 return <Form action="/events" className="wpe-calendar-search" aria-label={t("Search events")}>
  {Object.entries(filters).filter(([key,value])=>key!=="name"&&!!value).map(([key,value])=><input key={key} type="hidden" name={key} value={value}/>)}
  <label>{t("Event name")}<input type="search" name="name" defaultValue={name} placeholder={t("Search event name")} maxLength={100}/></label>
  <button className="wpe-button wpe-primary">{t("Search events")}</button>
 </Form>;
}
