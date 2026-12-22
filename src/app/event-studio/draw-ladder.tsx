"use client";
import {useLiveLocale} from "./live-locale";


import type { LadderTiming } from "@/lib/tournaments/ladder-clock";
import PlayerLabel, {type PlayerIdentity} from "./player-label";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

export type LadderSide={name:string;players?:readonly PlayerIdentity[];source?:string;from?:string;seed?:number;score?:number|string;won?:boolean;projection?:ReactNode};
export type LadderMatch={id:string;label:string;round:string;position?:number;sides:[LadderSide,LadderSide];status:string;timing?:LadderTiming;meta?:string;action?:ReactNode};

export default function DrawLadder({matches,label="Knockout ladder",slots,note,revealMatch,stackOnMobile=false,onOpenMatch}:{matches:LadderMatch[];label?:string;slots?:number;note?:string;revealMatch?:string;stackOnMobile?:boolean;onOpenMatch?:(id:string)=>void}){
  const {t:tr,locale}=useLiveLocale();
  const prefix=useId();
  const [selection,setSelection]=useState<{index:number;hint?:string}>({index:0});
  const track=useRef<HTMLDivElement>(null);
  const lines=useRef<SVGSVGElement>(null);
  const rounds=useMemo(()=>[...new Set(matches.map(m=>m.round))],[matches]);
  const anchors=useMemo(()=>new Map(matches.map((m,i)=>[m.id,prefix+"-match-"+i])),[matches,prefix]);
  const hint=matches.find(m=>m.id===revealMatch)?.round;
  const active=selection.hint===revealMatch?Math.min(selection.index,Math.max(0,rounds.length-1)):Math.max(0,hint?rounds.indexOf(hint):0);
  const jump=(id:string,round:number)=>{
    setSelection({index:round,hint:revealMatch});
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
      const desktop=window.matchMedia("(min-width: 641px)").matches;
      const cards=new Map(matches.map(m=>[m.id,document.getElementById(anchors.get(m.id)??"")]));
      // Align each card with its feeders. Normal document flow is the floor, so long names can never overlap the previous card.
      rounds.forEach((round,column)=>{
        matches.filter(m=>m.round===round).forEach(m=>{
          const card=cards.get(m.id);
          if(!card)return;
          card.style.marginBlockStart="";
          if(!desktop||column===0)return;
          const feeders=m.sides.flatMap(side=>{
            const source=side.from?cards.get(side.from):null;
            if(!source||!source.getClientRects().length)return [];
            const r=source.getBoundingClientRect();
            return [(r.top+r.bottom)/2];
          });
          if(!feeders.length)return;
          const rect=card.getBoundingClientRect();
          const midpoint=feeders.reduce((sum,y)=>sum+y,0)/feeders.length;
          const top=Math.max(0,Math.round(midpoint-(rect.top+rect.bottom)/2));
          if(top)card.style.marginBlockStart=top+"px";
        });
      });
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
  const feeds=new Map<string,LadderMatch[]>();
  for(const m of matches)for(const side of m.sides){
    if(side.from){const route=feeds.get(side.from)??[];if(!route.includes(m))feeds.set(side.from,[...route,m]);}
  }
  const byes=matches.filter(m=>m.status==="Bye").length;
  if(!rounds.length)return null;
  return <section className="es-draw-ladder" data-stack={stackOnMobile||undefined} aria-label={tr(label)}>
    <div className="es-ladder-intro"><h3>{tr(label)}</h3>{!!slots&&<p><strong>{slots-byes} {tr("qualifiers ·")} {slots} {tr("slots ·")} {slots/2-byes} {tr("opening matches ·")} {byes} {tr("byes")}</strong></p>}{note&&<p className="es-ladder-note">{note}</p>}<p>{tr("Read from the opening round to the final. Select a round or a match link to follow the path.")}</p></div>
    {rounds.length>1&&<nav aria-label={tr("Jump to round")}>{rounds.map((r,i)=><button type="button" key={r} className="es-secondary" aria-pressed={active===i} onClick={()=>jump(prefix+"-round-"+i,i)}>{tr(r)}</button>)}</nav>}
    <div className="es-ladder-track" ref={track}>
      <svg className="es-ladder-connectors" ref={lines} aria-hidden="true"><path/></svg>
      {rounds.map((r,i)=><section className="es-ladder-round" data-current={active===i} key={r} aria-label={tr(r)} id={prefix+"-round-"+i} tabIndex={-1}>
        <h4>{tr(r)}</h4>
        <ol>{matches.filter(m=>m.round===r).map(m=><li key={m.id} className="es-ladder-match" data-bye={m.status==="Bye"||undefined} id={anchors.get(m.id)} tabIndex={-1}>
          <header>{onOpenMatch&&m.status!=="Bye"&&m.status!=="Preview"?<button type="button" className="es-match-title es-ladder-open-match" aria-label={tr("Manage")+" "+m.label+": "+m.sides.map(side=>side.name).join(" vs ")} onClick={()=>onOpenMatch(m.id)}>{m.label}</button>:<strong>{m.label}</strong>}<span>{tr(m.status)}</span></header>
          <ol>{m.sides.map((side,i)=>{
            const feeder=matches.find(match=>match.id===side.from),anchor=feeder&&anchors.get(feeder.id);
            const source=side.source&&(feeder&&anchor?
              <button type="button" className="es-ladder-source" onClick={()=>jump(anchor,rounds.indexOf(feeder.round))}>{side.source}</button>:
              <small>{side.source}</small>);
            const sourceIsName=side.source===side.name;
            return <li key={i} id={anchors.get(m.id)+"-side-"+i} data-won={side.won||undefined}>
              <div><strong>{sourceIsName?source:<PlayerLabel name={side.name} players={side.players}/>}</strong>
                {side.seed!==undefined&&<span className="es-ladder-seed">{tr("Seed")} {side.seed}</span>}{!sourceIsName&&source}{side.projection}</div>
              {side.score!==undefined&&<span className="es-ladder-score">{side.score}</span>}{side.won&&<span className="es-winner-badge">{tr("Winner")}</span>}
            </li>;
          })}</ol>
          {m.timing&&<dl className="es-ladder-timing">
            <div><dt>{tr("Proposed start")}</dt><dd>{m.timing.proposed?<time dateTime={m.timing.proposed.value}>{m.timing.proposed.label}</time>:tr("Not scheduled")}</dd></div>
            <div><dt>{tr("Actual start")}</dt><dd>{m.timing.actual?<time dateTime={m.timing.actual.value}>{m.timing.actual.label}</time>:tr("Not recorded")}</dd></div>
            <div><dt>Court</dt><dd>{m.timing.court??"Not assigned"}</dd></div>
          </dl>}
          {(m.meta||m.action||feeds.has(m.id))&&<footer>{m.meta&&<small>{m.meta}</small>}{m.action}
            {feeds.get(m.id)?.map(next=><button key={next.id} type="button" className="es-ladder-source es-ladder-forward"
              onClick={()=>jump(anchors.get(next.id)!,rounds.indexOf(next.round))}>{tr("Next ·")} {next.label}</button>)}
          </footer>}
        </li>)}</ol>
      </section>)}
    </div>
    {active+1<rounds.length&&<button className="es-secondary es-ladder-next" type="button" onClick={()=>jump(prefix+"-round-"+(active+1),active+1)}>{tr("Next ·")} {rounds[active+1]}</button>}
  </section>;
}


