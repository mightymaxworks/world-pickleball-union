"use client";

import { useId, type ReactNode } from "react";

export type LadderSide={name:string;source?:string;from?:string;score?:number;won?:boolean};
export type LadderMatch={id:string;label:string;round:string;sides:[LadderSide,LadderSide];status:string;meta?:string;action?:ReactNode};

export default function DrawLadder({matches,label="Knockout ladder"}:{matches:LadderMatch[];label?:string}){
  const prefix=useId();
  const rounds=[...new Set(matches.map(m=>m.round))];
  const anchors=new Map(matches.map((m,i)=>[m.id,prefix+"-match-"+i]));
  const jump=(id:string)=>{
    const el=document.getElementById(id);
    el?.focus({preventScroll:true});
    el?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
  };
  if(!rounds.length)return null;
  return <section className="es-draw-ladder" aria-label={label}>
    <div className="es-ladder-intro"><h3>{label}</h3><p>Read from the opening round to the final. Select a round or a match link to follow the path.</p></div>
    {rounds.length>1&&<nav aria-label="Jump to round">{rounds.map((r,i)=><button type="button" key={r} className="es-secondary" onClick={()=>jump(prefix+"-round-"+i)}>{r}</button>)}</nav>}
    <div className="es-ladder-track">
      {rounds.map((r,i)=><section className="es-ladder-round" key={r} aria-label={r} id={prefix+"-round-"+i} tabIndex={-1}>
        <h4>{r}</h4>
        <ol>{matches.filter(m=>m.round===r).map(m=><li key={m.id} className="es-ladder-match" id={anchors.get(m.id)} tabIndex={-1}>
          <header><strong>{m.label}</strong><span>{m.status}</span></header>
          <ol>{m.sides.map((side,i)=><li key={i} data-won={side.won||undefined}>
            <div><strong>{side.name}</strong>{side.source&&(side.from&&anchors.has(side.from)?
              <button type="button" className="es-ladder-source" onClick={()=>jump(anchors.get(side.from!)!)}>{side.source}</button>:<small>{side.source}</small>)}</div>
            {side.score!==undefined&&<span className="es-ladder-score">{side.score}</span>}{side.won&&<small className="es-ladder-won">Winner</small>}
          </li>)}</ol>
          {(m.meta||m.action)&&<footer>{m.meta&&<small>{m.meta}</small>}{m.action}</footer>}
        </li>)}</ol>
      </section>)}
    </div>
  </section>;
}
