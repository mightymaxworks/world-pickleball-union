"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

export type LadderSide={name:string;source?:string;from?:string;score?:number;won?:boolean};
export type LadderMatch={id:string;label:string;round:string;position?:number;sides:[LadderSide,LadderSide];status:string;meta?:string;action?:ReactNode};

export default function DrawLadder({matches,label="Knockout ladder",slots}:{matches:LadderMatch[];label?:string;slots?:number}){
  const prefix=useId();
  const [roundIndex,setRoundIndex]=useState(0);
  const track=useRef<HTMLDivElement>(null);
  const lines=useRef<SVGSVGElement>(null);
  const rounds=useMemo(()=>[...new Set(matches.map(m=>m.round))],[matches]);
  const anchors=useMemo(()=>new Map(matches.map((m,i)=>[m.id,prefix+"-match-"+i])),[matches,prefix]);
  const active=Math.min(roundIndex,Math.max(0,rounds.length-1));
  const jump=(id:string,round:number)=>{
    setRoundIndex(round);
    requestAnimationFrame(()=>{
      const el=document.getElementById(id);
      el?.focus({preventScroll:true});
      el?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
    });
  };
  useEffect(()=>{
    const board=track.current,svg=lines.current;
    if(!board||!svg)return;
    const refresh=()=>{
      const parent=board.getBoundingClientRect();
      const paths:string[]=[];
      const roundFor=new Map(matches.map(m=>[m.id,rounds.indexOf(m.round)]));
      for(const m of matches)for(const [i,side] of m.sides.entries()){
        if(!side.from||roundFor.get(side.from)!+1!==roundFor.get(m.id))continue;
        const prev=document.getElementById(anchors.get(side.from)??""),target=document.getElementById((anchors.get(m.id)??"")+"-side-"+i);
        if(!prev||!target)continue;
        const a=prev.getBoundingClientRect(),b=target.getBoundingClientRect();
        if(!a.width||!b.width)continue;
        const x1=a.right-parent.left+board.scrollLeft,x2=b.left-parent.left+board.scrollLeft;
        const y1=(a.top+a.bottom)/2-parent.top+board.scrollTop,y2=(b.top+b.bottom)/2-parent.top+board.scrollTop;
        if(x2<=x1)continue;
        paths.push(`M ${x1} ${y1} H ${(x1+x2)/2} V ${y2} H ${x2}`);
      }
      const path=svg.querySelector("path");
      svg.setAttribute("width","0");svg.setAttribute("height","0");
      svg.setAttribute("width",String(board.scrollWidth));svg.setAttribute("height",String(board.scrollHeight));
      path?.setAttribute("d",paths.join(" "));
    };
    const observer=new ResizeObserver(refresh);
    observer.observe(board);
    board.querySelectorAll(".es-ladder-round").forEach(el=>observer.observe(el));
    refresh();
    return ()=>observer.disconnect();
  },[anchors,matches,rounds]);
  const byes=matches.filter(m=>m.status==="Bye").length;
  if(!rounds.length)return null;
  return <section className="es-draw-ladder" aria-label={label}>
    <div className="es-ladder-intro"><h3>{label}</h3>{!!slots&&<p><strong>{slots-byes} qualifiers · {slots} slots · {slots/2-byes} opening matches · {byes} byes</strong></p>}<p>Read from the opening round to the final. Select a round or a match link to follow the path.</p></div>
    {rounds.length>1&&<nav aria-label="Jump to round">{rounds.map((r,i)=><button type="button" key={r} className="es-secondary" aria-pressed={active===i} onClick={()=>jump(prefix+"-round-"+i,i)}>{r}</button>)}</nav>}
    <div className="es-ladder-track" ref={track}>
      <svg className="es-ladder-connectors" ref={lines} aria-hidden="true"><path/></svg>
      {rounds.map((r,i)=><section className="es-ladder-round" data-current={active===i} key={r} aria-label={r} id={prefix+"-round-"+i} tabIndex={-1}>
        <h4>{r}</h4>
        <ol>{matches.filter(m=>m.round===r).map(m=><li key={m.id} className="es-ladder-match" data-bye={m.status==="Bye"||undefined} id={anchors.get(m.id)} tabIndex={-1}>
          <header><strong>{m.label}</strong><span>{m.status}</span></header>
          <ol>{m.sides.map((side,i)=><li key={i} id={anchors.get(m.id)+"-side-"+i} data-won={side.won||undefined}>
            <div><strong>{side.name}</strong>{side.source&&(side.from&&anchors.has(side.from)?
              <button type="button" className="es-ladder-source" onClick={()=>jump(anchors.get(side.from!)!,rounds.indexOf(matches.find(m=>m.id===side.from)!.round))}>{side.source}</button>:<small>{side.source}</small>)}</div>
            {side.score!==undefined&&<span className="es-ladder-score">{side.score}</span>}{side.won&&<small className="es-ladder-won">Winner</small>}
          </li>)}</ol>
          {(m.meta||m.action)&&<footer>{m.meta&&<small>{m.meta}</small>}{m.action}</footer>}
        </li>)}</ol>
      </section>)}
    </div>
    {active+1<rounds.length&&<button className="es-secondary es-ladder-next" type="button" onClick={()=>jump(prefix+"-round-"+(active+1),active+1)}>Next · {rounds[active+1]}</button>}
  </section>;
}
