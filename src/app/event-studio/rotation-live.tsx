"use client";
import {useState} from "react";
import {useStudioLocale} from "./studio-locale";
import RotationScoring from "./rotation-scoring";
import RotationPublication from "./rotation-publication";
import RotationPreview from "./rotation-preview";
import type {View} from "@/lib/events/workspace.ts";

// Explicitly division-scoped: never initialise the fixed-pair run engine for
// rotational doubles. Sporting writes still use the original audited APIs.
export default function RotationLive({event,division,revision,name,view,onPrepare,onCourts,onResults}:{event:string;division:string;revision:number;name:string;view:View;onPrepare:()=>void;onCourts:()=>void;onResults:()=>void}){
 const {locale}=useStudioLocale(),zh=locale==="zh-Hans";
 const [editionRefresh,setEditionRefresh]=useState(0);
 const setup=view==="entries"||view==="draw"||view==="groups";
 return <section className="es-connected-surface" lang={locale} aria-label={zh?"轮转双打赛事工作台":"Rotation division workspace"}>
  <h2>{name}</h2>
  <p>{zh?"轮转双打 · 单独管理比分和赛果发布，不影响其他组别。":"Rotational doubles · Scores and result publication are independent of other divisions."}</p>
  <div className="es-participant-actions">
   <button type="button" className="es-secondary" onClick={onPrepare}>{zh?"球员名单":"Player list"}</button>
   <button type="button" className="es-secondary" onClick={onCourts}>{zh?"场地看板":"Court board"}</button>
   {view!=="results"&&<button type="button" className="es-secondary" onClick={onResults}>{zh?"审核赛果":"Review results"}</button>}
  </div>
  {setup?<RotationPreview event={event} division={division} revision={revision} onEdit={onPrepare} onCourts={onCourts} mixedPublic/>:
   <><RotationScoring event={event} division={division} revision={revision} mixedPublic onMutation={()=>setEditionRefresh(n=>n+1)}/>
   <RotationPublication key={editionRefresh} event={event} division={division} revision={revision} mixedPublic/></>}
 </section>;
}
