import PlayerLabel from "./player-label";

export default function MatchWinner({name,detail,preview=false}:{name:string;detail?:string;preview?:boolean}){
  return <div className="es-match-winner" role={preview?"status":undefined}>
    <span className="es-winner-badge">{preview?"Winner preview":"Winner"}</span>
    <strong><PlayerLabel name={name}/></strong>
    {detail&&<span className="es-winner-detail">{detail}</span>}
  </div>;
}
