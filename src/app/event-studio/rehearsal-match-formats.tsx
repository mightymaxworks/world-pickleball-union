"use client";

import {useState} from "react";
import type { MatchFormats } from "@/lib/tournaments/round-robin";

export default function RehearsalMatchFormats({current,stages,onSave}:{current:MatchFormats;stages:readonly (keyof MatchFormats)[];onSave:(formats:MatchFormats)=>void}){
  const [formats,setFormats]=useState(current);
  return <form className="es-fields" onSubmit={e=>{e.preventDefault();onSave(formats);}}>
    <p>Change how this division scores in this private rehearsal. The draft event and Live won’t change.</p>
    {stages.map(stage=><label key={stage}>{stage==="pool"?"Pool matches":"Knockout matches"}
      <select value={formats[stage]} onChange={e=>setFormats({...formats,[stage]:e.target.value==="3"?3:1})}>
        <option value={1}>One game to 11</option><option value={3}>Best of three to 11</option>
      </select></label>)}
    <button type="submit" className="es-primary">Save rehearsal format</button>
  </form>;
}
