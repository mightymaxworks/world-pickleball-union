export default function PoolCardHeading({name,entries,advances,played,total}:{name:string;entries:number;advances:number;played:number;total:number}){
  const complete=total>0&&played===total;
  return <div className="es-pool-card-heading">
    <div><h3>{name}</h3><p>{entries} {entries===1?"entry":"entries"}{advances>0?" · "+advances+" advance":""}</p></div>
    <span className="es-pool-state" data-final={complete}>{complete?"Final standings":played?"Provisional standings":"No scores yet"}</span>
    <div className="es-pool-card-progress">
      <progress aria-label={name+" scores recorded"} value={played} max={total||1}/>
      <span>{played} of {total} scored</span>
    </div>
  </div>;
}
