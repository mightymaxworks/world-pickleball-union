import type { CourtImpact } from "@/lib/events/workspace";

export type PoolChange={
  moves:{id:string;name:string;from:string;to:string}[];
  pools:{name:string;size:number}[];
  impact?:CourtImpact;
};

export default function PoolChangeReceipt({change,practice,onReview,onUndo,onDismiss}:{change:PoolChange;practice?:boolean;onReview?:()=>void;onUndo?:()=>void;onDismiss:()=>void}){
  const count=change.impact?.total??0;
  return <aside className="es-pool-receipt" aria-label="Latest pool change">
    <div role="status">
      <strong>{change.moves.length>1?"Swap saved":"Move saved"}{practice?" in rehearsal":""}</strong>
      <ul>{change.moves.map(move=><li key={move.id}><b>{move.name}</b><span>{move.from} <span aria-label="to">→</span> {move.to}</span></li>)}</ul>
      <p>{change.pools.map(pool=>pool.name+" · "+pool.size+" entries").join("   /   ")}</p>
      <p>{count?count+(count===1?" court slot":" court slots")+(practice?" changed in rehearsal.":" to assign again."):"No court slots changed."}{practice&&" The live event is unchanged."}</p>
    </div>
    <div className="es-pool-receipt-actions">
      {onReview&&count>0&&<button type="button" className="es-secondary" onClick={onReview}>Review court impact</button>}
      {onUndo&&<button type="button" className="es-back" onClick={onUndo}>Undo</button>}
      <button type="button" className="es-back" onClick={onDismiss}>Dismiss</button>
    </div>
  </aside>;
}
