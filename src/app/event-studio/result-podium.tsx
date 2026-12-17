import type {PodiumEntry} from "@/lib/tournaments/result-podium";
import PlayerLabel from "./player-label";
import "./result-podium.css";

const labels={1:"Champion",2:"Runner-up",3:"Third place",4:"Fourth place"} as const;
const joint={1:"Joint first",2:"Joint second",3:"Joint third",4:"Joint fourth"} as const;

export default function ResultPodium({entries,division,provisional=false,team=false}:{entries:readonly PodiumEntry[];division:string;provisional?:boolean;team?:boolean}){
  const groups=([1,2,3,4] as const).map(place=>({place,entries:entries.filter(entry=>entry.place===place)})).filter(group=>group.entries.length);
  if(!groups.length)return null;
  return <section className="wp-results-podium" aria-label={provisional?"Provisional podium":"Final placings"}>
    <header><div><p>{provisional?"Provisional · not yet public":"Verified placings"}</p><h2>{team?"Team podium":"Final placings"}</h2><span>{division}</span></div>
      <span className="wp-podium-trophy" aria-hidden="true">🏆</span>
    </header>
    <div className="wp-podium-steps" data-full={groups.filter(g=>g.place<4).length===3||undefined}>
      {groups.filter(g=>g.place<4).map(({place,entries:names})=><article className="wp-podium-position" data-place={place} key={place}>
        <span className="wp-podium-medal" aria-hidden="true">{place===1?"🥇":place===2?"🥈":"🥉"}</span>
        <h3>{names.length>1?joint[place]:team&&place===1?"Team champion":labels[place]}</h3>
        <ul>{names.map((entry,i)=><li key={i}>{team?entry.name:<PlayerLabel name={entry.name}/>}</li>)}</ul>
        <div className="wp-podium-plinth" aria-hidden="true">{place}</div>
      </article>)}
    </div>
    {groups.filter(g=>g.place===4).map(({entries:names})=><div className="wp-podium-fourth" key={4}><strong>{names.length>1?joint[4]:labels[4]}</strong>
      <ul>{names.map((entry,i)=><li key={i}>{team?entry.name:<PlayerLabel name={entry.name}/>}</li>)}</ul>
    </div>)}
  </section>;
}
