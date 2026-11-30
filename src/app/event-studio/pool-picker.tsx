export default function PoolPicker({pools,selected,onSelect}:{pools:readonly string[];selected:string;onSelect:(id:string)=>void}){
  return <label className="es-pool-picker"><span>Pool view</span>
    <select aria-label="Pool view" value={selected} onChange={e=>onSelect(e.target.value)}>
      <option value="">All pools</option>
      {pools.map((name,i)=><option key={i} value={String(i)}>{name}</option>)}
    </select>
  </label>;
}
