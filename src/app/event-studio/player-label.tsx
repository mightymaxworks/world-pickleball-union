"use client";

import Image from "next/image";
import {useState} from "react";
import {illustrativeAvatar,playerAvatar,type PlayerIdentity} from "@/lib/tournaments/player-avatar";

export type {PlayerIdentity};
function PlayerPortrait({player,position,large}:{player:PlayerIdentity;position:number;large:boolean}){
  const preferred=playerAvatar(player,position),fallback=illustrativeAvatar(position);
  const [failed,setFailed]=useState<string[]>([]);
  const src=!failed.includes(preferred)?preferred:!failed.includes(fallback)?fallback:undefined;
  const initials=player.name.trim().replace(/\s*·\s*\d+$/,"").split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join("").toUpperCase();
  return <span className="es-player-avatar" aria-hidden="true" title={src?.startsWith("/player-avatars/")?"Illustrative sporting avatar":undefined}>
    {src?((src.startsWith("/api/public/player-portrait/")||src.startsWith("/api/public/sporting-profile/"))?
      // Revocable same-origin images must not go through Next's image pipeline/cache.
      // The source has already passed the exact opaque-path allowlist.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} width={large?160:32} height={large?160:32} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(old=>[...old,src])}/>:
      <Image src={src} width={large?160:32} height={large?160:32} alt="" unoptimized onError={()=>setFailed(old=>[...old,src])}/>):initials}
  </span>;
}
export default function PlayerLabel({name,players,variant="compact",position=0}:{name:string;players?:readonly PlayerIdentity[];variant?:"compact"|"podium";position?:number}){
  if(/^(To be decided|No opponent|Earlier match winner|Pool place pending|Winner of |Runner-up of |Loser of )/.test(name))return <>{name}</>;
  const entries=players?.length?players:name.split(/\s+\/\s+/).map(name=>({name}));
  return <span className={"es-player-label"+(variant==="podium"?" wp-podium-player-label":"")}>{entries.map((player:PlayerIdentity,i)=>
    <span className="es-player-label-part" key={i}>
      {i>0&&variant==="compact"&&<span className="es-player-separator">{" / "}</span>}
      <PlayerPortrait player={player} position={position+i} large={variant==="podium"}/><span>{player.name}</span>
    </span>)}</span>;
}


