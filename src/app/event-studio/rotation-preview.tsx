"use client";
import {useCourtLocale} from "./court-locale";
import RotationPublication from "./rotation-publication";
import RotationCourts from "./rotation-courts";
import {useEffect,useState} from "react";
import type {previewSavedRotation} from "@/lib/tournaments/rotation-preview";
type Plan={status:"unavailable"|"locked"}|{status:"saved";revision:number}|{status:"review";revision:number;receipt:string};
type Preview=Extract<ReturnType<typeof previewSavedRotation>,{status:"ready"}>&{plan?:Plan};

export default function RotationPreview({event,division,revision,onEdit,onCourts,mixedPublic=false}:{event:string;division:string;revision:number;onEdit:()=>void;onCourts?:()=>void;mixedPublic?:boolean}){
 const {t,locale,message}=useCourtLocale();
 const [result,setResult]=useState<{key:string;preview?:Preview;error?:string}>(),[reload,setReload]=useState(0);
 const [saving,setSaving]=useState(false),[saveError,setSaveError]=useState("");
 const key=JSON.stringify([event,division,revision,reload]);
 const preview=result?.key===key?result.preview:undefined,error=result?.key===key?result.error:undefined,loading=result?.key!==key;
 useEffect(()=>{
   const controller=new AbortController();
   const params=new URLSearchParams({event,division,revision:String(revision),view:"rotation-preview"});
   void fetch("/api/event-studio/entries?"+params,{cache:"no-store",signal:controller.signal})
     .then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||"Could not preview rounds.");if(!controller.signal.aborted)setResult({key,preview:data});})
     .catch(e=>{if(!controller.signal.aborted)setResult({key,error:e instanceof Error?e.message:"Could not preview rounds."});});
   return ()=>controller.abort();
 },[event,division,revision,key]);
 async function save(){
   if(preview?.plan?.status!=="review"||saving)return;
   setSaving(true);setSaveError("");
   try{const response=await fetch("/api/event-studio/entries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"confirm-rotation",event,division,eventRevision:revision,planRevision:preview.plan.revision,receipt:preview.plan.receipt})});
     const data=await response.json();if(!response.ok)throw Error(data.error||"Could not save the private plan.");setReload(n=>n+1);
   }catch(e){setSaveError(e instanceof Error?e.message:"Could not save the private plan.");}finally{setSaving(false);}
 }
 return <section className="es-fields" aria-label={t("Private rotation preview")}>
   <p><strong>{t(mixedPublic?"Rotation division.":"Private rotation.")}</strong> {t("Review the generated rounds, reserve venue courts and record results privately. No official ranking points are created.")}</p>
   {loading&&<p role="status">{t("Preparing rounds…")}</p>}
   {error&&<><p role="alert">{message(error)}</p><button className="es-secondary" type="button" onClick={onEdit}>{t("Review player list")}</button><button className="es-secondary" type="button" onClick={()=>setReload(n=>n+1)}>{t("Retry preview")}</button></>}
   {preview&&<>
     <dl className="es-studio-facts"><div><dt>{t("Players")}</dt><dd>{preview.playerCount}</dd></div><div><dt>{t("Matches")}</dt><dd>{preview.matchCount}</dd></div>
       <div><dt>{t("Matches per player")}</dt><dd>{preview.minAppearances===preview.maxAppearances?preview.minAppearances:preview.minAppearances+"–"+preview.maxAppearances}</dd></div></dl>
     <p><strong>{t("No repeated partners.")}</strong> {locale==="zh-Hans"?`重复对手次数：${preview.opponentRepeats}（已尽可能减少）。`:`Opponent repeats: ${preview.opponentRepeats} (minimised where possible).`}</p>
     {preview.plan?.status!=="locked"&&preview.rounds.map((round,i)=><details key={round.number} className="es-multi-panel" open={i===0?true:undefined}>
       <summary>{locale==="zh-Hans"?`第 ${round.number} 轮 · ${round.matches.length} 场比赛`:`Round ${round.number} · ${round.matches.length} ${round.matches.length===1?"match":"matches"}`}</summary>
       <ul className="es-multi-list">{round.matches.map(match=><li key={match.court}><div><small>{locale==="zh-Hans"?`场地时段 ${match.court}`:`Court slot ${match.court}`}</small>
         <p>{match.sideA.join(" & ")} <strong>{t("vs")}</strong> {match.sideB.join(" & ")}</p></div></li>)}</ul>
       {round.resting.length>0&&<p>{t("Resting:")} {round.resting.join(", ")}</p>}
     </details>)}
     {preview.plan?.status==="review"&&<><p>{t(preview.plan.revision>0?"The roster or rules changed. Review these rounds before replacing the unstarted private plan.":"Save these rounds when you are happy with the player rotations.")}</p><button type="button" className="es-primary" disabled={saving} onClick={()=>void save()}>{t(saving?"Saving…":preview.plan.revision>0?"Replace private plan":"Save private plan")}</button></>}
     {preview.plan?.status==="saved"&&<><p role="status"><strong>{t("Private plan saved.")}</strong> {t("Venue court allocation is the next step.")} {t(mixedPublic?"Rotation results are not automatically public.":"Nothing has been published.")}</p><RotationCourts key={preview.plan.revision} event={event} division={division} revision={revision} onCourts={onCourts} mixedPublic={mixedPublic}/></>}
     {preview.plan?.status==="locked"&&<><p role="status">{t("Play has started. The saved competition cannot be replaced.")}</p><RotationCourts event={event} division={division} revision={revision} started mixedPublic={mixedPublic}/></>}
     {(preview.plan?.status==="saved"||preview.plan?.status==="locked")&&<RotationPublication event={event} division={division} revision={revision} mixedPublic={mixedPublic}/>}
     {saveError&&<p role="alert">{message(saveError)}</p>}
     <button className="es-secondary" type="button" disabled={saving} onClick={onEdit}>{t("Edit player list")}</button>
     <button className="es-secondary" type="button" disabled={saving} onClick={()=>{setSaveError("");setReload(n=>n+1);}}>{t("Refresh preview")}</button>
   </>}
 </section>;
}


