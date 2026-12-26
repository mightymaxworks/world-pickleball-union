"use client";
import {useOperationsLocale} from "./operations-locale";
import type { CourtImpact } from "@/lib/events/workspace";

export type PoolChange={
  moves:{id:string;name:string;from:string;to:string}[];
  pools:{name:string;size:number}[];
  impact?:CourtImpact;
};

export default function PoolChangeReceipt({change,practice,onReview,onUndo,onDismiss}:{change:PoolChange;practice?:boolean;onReview?:()=>void;onUndo?:()=>void;onDismiss:()=>void}){
  const {t,locale,pool}=useOperationsLocale();
  const count=change.impact?.total??0;
  return <aside className="es-pool-receipt" aria-label={t("Latest pool change")}>
    <div role="status">
      <strong>{t(change.moves.length>1?"Swap saved":"Move saved")}{practice?t(" in rehearsal"):""}</strong>
      <ul>{change.moves.map(move=><li key={move.id}><b>{move.name}</b><span>{pool(move.from)} <span aria-label={t("to")}>→</span> {pool(move.to)}</span></li>)}</ul>
      <p>{change.pools.map(group=>pool(group.name)+" · "+(locale==="zh-Hans"?group.size+" 个参赛名额":group.size+" entries")).join("   /   ")}</p>
      <p>{locale==="zh-Hans"?(count?`${count} 个球场时段${practice?"已在演练中调整。":"需要重新分配。"}`:"球场时段未发生变更。")+(practice?" 正式赛事保持不变。":""):<>{count?count+(count===1?" court slot":" court slots")+(practice?" changed in rehearsal.":" to assign again."):"No court slots changed."}{practice&&" The live event is unchanged."}</>}</p>
    </div>
    <div className="es-pool-receipt-actions">
      {onReview&&count>0&&<button type="button" className="es-secondary" onClick={onReview}>{t("Review court impact")}</button>}
      {onUndo&&<button type="button" className="es-back" onClick={onUndo}>{t("Undo")}</button>}
      <button type="button" className="es-back" onClick={onDismiss}>{t("Dismiss")}</button>
    </div>
  </aside>;
}
