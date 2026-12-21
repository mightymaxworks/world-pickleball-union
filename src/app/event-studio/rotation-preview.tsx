"use client";
import {useEffect,useState} from "react";
import type {previewSavedRotation} from "@/lib/tournaments/rotation-preview";
type Preview=Extract<ReturnType<typeof previewSavedRotation>,{status:"ready"}>;

export default function RotationPreview({event,division,revision,onEdit}:{event:string;division:string;revision:number;onEdit:()=>void}){
 const [result,setResult]=useState<{key:string;preview?:Preview;error?:string}>(),[reload,setReload]=useState(0);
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
 return <section className="es-fields" aria-label="Private rotation preview">
   <p><strong>Private preview.</strong> Court numbers are placeholders, not assigned venue courts. No matches or official ranking points are created.</p>
   {loading&&<p role="status">Preparing rounds…</p>}
   {error&&<><p role="alert">{error}</p><button className="es-secondary" type="button" onClick={onEdit}>Review player list</button><button className="es-secondary" type="button" onClick={()=>setReload(n=>n+1)}>Retry preview</button></>}
   {preview&&<>
     <dl className="es-studio-facts"><div><dt>Players</dt><dd>{preview.playerCount}</dd></div><div><dt>Matches</dt><dd>{preview.matchCount}</dd></div>
       <div><dt>Matches per player</dt><dd>{preview.minAppearances===preview.maxAppearances?preview.minAppearances:preview.minAppearances+"–"+preview.maxAppearances}</dd></div></dl>
     <p><strong>No repeated partners.</strong> Opponent repeats: {preview.opponentRepeats} (minimised where possible).</p>
     {preview.rounds.map((round,i)=><details key={round.number} className="es-multi-panel" open={i===0?true:undefined}>
       <summary>Round {round.number} · {round.matches.length} {round.matches.length===1?"match":"matches"}</summary>
       <ul className="es-multi-list">{round.matches.map(match=><li key={match.court}><div><small>Court slot {match.court}</small>
         <p>{match.sideA.join(" & ")} <strong>vs</strong> {match.sideB.join(" & ")}</p></div></li>)}</ul>
       {round.resting.length>0&&<p>Resting: {round.resting.join(", ")}</p>}
     </details>)}
     <button className="es-secondary" type="button" onClick={onEdit}>Edit player list</button>
     <button className="es-secondary" type="button" onClick={()=>setReload(n=>n+1)}>Refresh preview</button>
   </>}
 </section>;
}
