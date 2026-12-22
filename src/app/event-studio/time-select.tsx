"use client";

import {useCreatorLocale} from "./creator-locale";
import { useState, type ComponentProps } from "react";

type Props=Omit<ComponentProps<"select">,"value"|"defaultValue"|"onChange"|"children"> & {
  value?:string; defaultValue?:string; onChange?:(value:string)=>void;
  every?:5|15; midnight?:boolean; placeholder?:string; minuteLabel?:string;
};
const pad=(n:number)=>String(n).padStart(2,"0");

export default function TimeSelect({value,defaultValue,onChange,every=5,midnight=false,placeholder="Choose hour",minuteLabel="Minutes",name,...props}:Props){
  const {t,locale}=useCreatorLocale();
  const [local,setLocal]=useState(defaultValue??"");
  const selected=value??local;
  const hour=selected.slice(0,2), minute=selected.slice(3)||"00";
  const minutes=[...new Set([...Array.from({length:60/every},(_,i)=>pad(i*every)),minute])].sort();
  function change(next:string){
    if(value===undefined)setLocal(next);
    onChange?.(next);
  }
  return <span className="es-time-pair">
    {name&&<input type="hidden" name={name} value={selected} disabled={props.disabled}/>}
    <select {...props} value={hour} onChange={e=>{const h=e.target.value;change(h?(h==="24"?"24:00":h+":"+minute):"");}}>
      <option value="" disabled={props.required}>{t(placeholder)}</option>
      {Array.from({length:24},(_,i)=><option key={i} value={pad(i)}>{pad(i)} {locale==="zh-Hans"?"时":"h"}</option>)}
      {midnight&&<option value="24">{t("24 h · End of day")}</option>}
    </select>
    <select aria-label={t(minuteLabel)} value={hour?minute:""} disabled={!hour||hour==="24"||props.disabled}
      onChange={e=>change(hour+":"+e.target.value)}>
      <option value="" disabled>{t("Minutes")}</option>
      {minutes.map(m=><option key={m} value={m}>{m} {locale==="zh-Hans"?"分":"min"}</option>)}
    </select>
  </span>;
}
