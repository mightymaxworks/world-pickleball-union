export default function PoolCardHeading({name,entries,advances,played,total,simplified=false}:{name:string;entries:number;advances:number;played:number;total:number;simplified?:boolean}){
  const complete=total>0&&played===total;
  return <div className="es-pool-card-heading">
    <div><h3>{name}</h3><p>{entries} {entries===1?"entry":"entries"}{advances>0?" · "+advances+" advance":""}</p></div>
    <span className="es-pool-state" data-final={complete}>{complete?"Final standings":played?(simplified?played+" of "+total+" scored":"Provisional standings"):(simplified?"Not started":"No scores yet")}</span>
    {!simplified&&<div className="es-pool-card-progress">
      <progress aria-label={name+" scores recorded"} value={played} max={total||1}/>
      <span>{played} of {total} scored</span>
    </div>}
  </div>;
}
