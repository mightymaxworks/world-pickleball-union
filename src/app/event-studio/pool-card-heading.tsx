"use client";
import {useOperationsLocale} from "./operations-locale";
export default function PoolCardHeading({name,entries,advances,played,total,simplified=false}:{name:string;entries:number;advances:number;played:number;total:number;simplified?:boolean}){
  const {t,locale,pool,scored}=useOperationsLocale();
  const complete=total>0&&played===total;
  return <div className="es-pool-card-heading">
    <div><h3>{pool(name)}</h3><p>{locale==="zh-Hans"?`${entries} 个参赛名额${advances>0?" · "+advances+" 名晋级":""}`:<>{entries} {entries===1?"entry":"entries"}{advances>0?" · "+advances+" advance":""}</>}</p></div>
    <span className="es-pool-state" data-final={complete}>{complete?t("Final standings"):played?(simplified?scored(played,total):t("Provisional standings")):t(simplified?"Not started":"No scores yet")}</span>
    {!simplified&&<div className="es-pool-card-progress">
      <progress aria-label={pool(name)+t(" scores recorded")} value={played} max={total||1}/>
      <span>{scored(played,total)}</span>
    </div>}
  </div>;
}
