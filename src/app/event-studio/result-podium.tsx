"use client";
import {usePublicLocale} from "@/app/event-studio/public-locale";

import type {PodiumEntry} from "@/lib/tournaments/result-podium";
import PlayerLabel,{type PlayerIdentity} from "./player-label";
import "./result-podium.css";

const labels={1:"Champion",2:"Runner-up",3:"Third place",4:"Fourth place"} as const;
const joint={1:"Joint first",2:"Joint second",3:"Joint third",4:"Joint fourth"} as const;

export default function ResultPodium({entries,division,provisional=false,team=false,rosters,identities}:{entries:readonly PodiumEntry[];division:string;provisional?:boolean;team?:boolean;rosters?:Readonly<Record<string,readonly PlayerIdentity[]>>;identities?:Readonly<Record<number,readonly PlayerIdentity[]>>}){
  const {t}=usePublicLocale();
  const groups=([1,2,3,4] as const).map(place=>({place,entries:entries.filter(entry=>entry.place===place)})).filter(group=>group.entries.length);
  if(!groups.length)return null;
  const athlete=(entry:PodiumEntry,index:number)=>team?<div className="wp-podium-team">
    <span className="wp-podium-team-mark" aria-hidden="true">
      <svg viewBox="0 0 40 40" fill="none" focusable="false">
        <path d="M20 3 33 8v11c0 8-5 14-13 18C12 33 7 27 7 19V8Z" fill="#27466d" stroke="#e1ebfa" strokeWidth="1.5"/>
        <path d="M14 14c-4 4-4 8-1 11 3 3 8 3 12-1 4-4 5-9 2-12-3-3-9-2-13 2Z" fill="#d5f676"/>
        <path d="m15 24-4 6" stroke="#d5f676" strokeWidth="3" strokeLinecap="round"/>
        <circle cx="27.5" cy="27" r="2.5" fill="#e1ebfa"/>
      </svg>
    </span><strong>{entry.name}</strong>
    {!!rosters?.[entry.name]?.length&&<div className="wp-podium-roster">{rosters[entry.name].map((player,i)=><PlayerLabel key={i} name={player.name} players={[player]} position={i}/>)}</div>}
  </div>:<PlayerLabel name={entry.name} players={entry.entrantIndex!==undefined?identities?.[entry.entrantIndex]:undefined} variant="podium" position={entry.entrantIndex!==undefined?entry.entrantIndex*2:index}/>;
  return <section className="wp-results-podium" aria-label={provisional?t("Provisional podium"):t("Final placings")}>
    <header><div><p>{provisional?t("Provisional · not yet public"):t("Verified placings")}</p><h2>{team?t("Team podium"):t("Final placings")}</h2><span>{division}</span></div>
      <span className="wp-podium-trophy" aria-hidden="true">🏆</span>
    </header>
    <div className="wp-podium-steps" data-full={groups.filter(g=>g.place<4).length===3||undefined}>
      {groups.filter(g=>g.place<4).map(({place,entries:names})=><article className="wp-podium-position" data-place={place} key={place}>
        <span className="wp-podium-medal" aria-hidden="true">{place===1?"🥇":place===2?"🥈":"🥉"}</span>
        <h3>{t(names.length>1?joint[place]:team&&place===1?"Team champion":labels[place])}</h3>
        <ul>{names.map((entry,i)=><li key={i}>{athlete(entry,i)}</li>)}</ul>
        <div className="wp-podium-plinth" aria-hidden="true">{place}</div>
      </article>)}
    </div>
    {groups.filter(g=>g.place===4).map(({entries:names})=><div className="wp-podium-fourth" key={4}><strong>{t(names.length>1?joint[4]:labels[4])}</strong>
      <ul>{names.map((entry,i)=><li key={i}>{athlete(entry,i)}</li>)}</ul>
    </div>)}
  </section>;
}


