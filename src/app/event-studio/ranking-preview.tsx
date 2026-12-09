"use client";
import { useEffect,useState } from "react";
import type { privateRankingPreview } from "@/lib/tournaments/ranking-preview-service";

type Preview=NonNullable<Awaited<ReturnType<typeof privateRankingPreview>>>;
type Edition=NonNullable<Preview["current"]>;
const status={counts:"Counts in preview best 10",outside:"Outside preview best 10",pending:"Pending Passport link"} as const;

function Estimate({heading,edition,prior}:{heading:string;edition:Edition;prior?:Edition|null}){
  return <section className="es-connected-surface">
    <h4>{heading}</h4>
    <p>{edition.tier} · {edition.season} season · {edition.fieldSize} pairs · Revision {edition.revision}</p>
    {!edition.pairs.length?<p>No estimates for this edition. The preview needs at least four pairs and completed scores with no walkovers.</p>:
      <ul className="es-entry-list">{edition.pairs.map(pair=><li key={pair.pair}>
        <div><strong>{pair.label}</strong>{pair.players.map((p,i)=>{
          const before=prior?.pairs.find(x=>x.pair===pair.pair)?.players[i]?.points;
          const delta=before===undefined?null:p.points-before;
          return <p key={i}><b>{p.name} · {p.points} pts</b>{!!delta&&<> ({delta>0?"+":""}{delta})</>}
            <br/>{p.placePoints} placement pts × {p.fieldPercent}% for field size · {status[p.state]}</p>;
        })}</div>
      </li>)}</ul>}
  </section>;
}

export default function RankingPreview({event,division,revision}:{event:string;division:string;revision:number}){
  const [open,setOpen]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [loaded,setLoaded]=useState<{key:string;preview?:Preview;error?:string}>();
  const key=event+":"+division+":"+revision+":"+refresh;
  useEffect(()=>{
    if(!open)return;
    const abort=new AbortController();
    fetch("/api/event-studio/run?"+new URLSearchParams({event,division,view:"ranking-preview"}),{signal:abort.signal})
      .then(async r=>{
        const data=await r.json();
        if(!r.ok)throw new Error(data.error||"Couldn’t load the ranking preview.");
        if(!abort.signal.aborted)setLoaded({key,preview:data.preview});
      }).catch(err=>{if(!abort.signal.aborted)setLoaded({key,error:err instanceof Error?err.message:"Couldn’t load the ranking preview."});});
    return ()=>abort.abort();
  },[open,key,event,division]);
  const data=loaded?.key===key?loaded:undefined;
  return <details onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Private ranking preview</summary>
    <p>Mixed Doubles pilot. These test points use the division’s current sanction tier. Nothing here awards points or changes a Passport or public ranking.</p>
    <p>Best 10 is simulated per player for this organisation’s eligible Mixed Doubles results in the same calendar year. Unclaimed results don’t count yet.</p>
    {open&&<>
      <button className="es-secondary" type="button" onClick={()=>setRefresh(n=>n+1)}>Refresh ranking preview</button>
      {data?.error?<p role="alert">{data.error}</p>:!data?.preview?<p role="status">Calculating preview…</p>:!data.preview.eligible?
        <p>No estimate yet. This division needs a current sanction tier.</p>:<>
          {!data.preview.current&&!data.preview.draft&&<p>Finish scoring every match to preview a result. Nothing needs to be published to see a complete draft.</p>}
          {data.preview.current&&<Estimate heading="Current verified edition" edition={data.preview.current}/>}
          {data.preview.draft&&<Estimate heading={data.preview.current?"Unpublished correction · what would change":"Complete draft · not published"}
            edition={data.preview.draft} prior={data.preview.current}/>}
        </>}
    </>}
  </details>;
}
