import Image from "next/image";

export type PlayerIdentity={name:string;photo?:string};

export default function PlayerLabel({name,players}:{name:string;players?:readonly PlayerIdentity[]}){
  if(/^(To be decided|No opponent|Earlier match winner|Pool place pending|Winner of |Runner-up of |Loser of )/.test(name))return <>{name}</>;
  const entries=players??name.split(/\s+\/\s+/).map(name=>({name}));
  return <span className="es-player-label">{entries.map((player:PlayerIdentity,i)=>{
    const initials=player.name.trim().replace(/\s*·\s*\d+$/,"").split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join("").toUpperCase();
    const photo=player.photo&&/^\/player-photos\/[a-zA-Z0-9_-]+\.(avif|webp|png|jpg|jpeg)$/.test(player.photo)?player.photo:undefined;
    return <span className="es-player-label-part" key={i}>
      {i>0&&<span className="es-player-separator">{" / "}</span>}
      <span className="es-player-avatar" aria-hidden="true">{photo?<Image src={photo} width={24} height={24} alt="" unoptimized/>:initials}</span><span>{player.name}</span>
    </span>;
  })}</span>;
}
