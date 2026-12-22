import {PublicCopy} from "./public-locale";
import PlayerLabel, {type PlayerIdentity} from "./player-label";

export default function MatchWinner({name,players,detail,preview=false}:{name:string;players?:readonly PlayerIdentity[];detail?:string;preview?:boolean}){
  return <div className="es-match-winner" role={preview?"status":undefined}>
    <span className="es-winner-badge"><PublicCopy text={preview?"Winner preview":"Winner"}/></span>
    <strong><PlayerLabel name={name} players={players}/></strong>
    {detail&&<span className="es-winner-detail">{detail}</span>}
  </div>;
}


