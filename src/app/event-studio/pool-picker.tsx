"use client";
import {useOperationsLocale} from "./operations-locale";
export default function PoolPicker({pools,selected,onSelect}:{pools:readonly string[];selected:string;onSelect:(id:string)=>void}){
  const {t,pool}=useOperationsLocale();
  return <label className="es-pool-picker"><span>{t("Pool view")}</span>
    <select aria-label={t("Pool view")} value={selected} onChange={e=>onSelect(e.target.value)}>
      <option value="">{t("All pools")}</option>
      {pools.map((name,i)=><option key={i} value={String(i)}>{pool(name)}</option>)}
    </select>
  </label>;
}

export function PoolJumps({pools,prefix}:{pools:readonly string[];prefix:string}){
  const {t,pool}=useOperationsLocale();
  if(pools.length<2)return null;
  return <nav className="es-pool-jumps" aria-label={t("Jump to pool")}>
    {pools.map((name,i)=><button key={i} className="es-secondary" type="button" aria-label={t("Jump to ")+pool(name)} onClick={()=>{
      const pool=document.getElementById(prefix+"-"+i);
      pool?.focus({preventScroll:true});
      pool?.scrollIntoView({block:"start",behavior:"instant"});
    }}>{name.replace(/^(?:Group|Pool) /,"")}</button>)}
  </nav>;
}
