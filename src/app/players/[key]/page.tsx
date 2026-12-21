import type {Metadata} from "next";
import Image from "next/image";
import Link from "next/link";
import {notFound} from "next/navigation";
import {publicSportingProfile} from "@/lib/passport/sporting-visibility";
import "../../passport/passport.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Player profile | World Pickleball Union",robots:{index:false,follow:false}};
export default async function SportingProfilePage({params}:{params:Promise<{key:string}>}){
  const profile=await publicSportingProfile((await params).key);
  if(!profile)notFound();
  return <main className="pp-shell"><section className="pp-panel" aria-labelledby="public-player-name">
    <Image src={profile.photo??profile.avatar} alt="" width={128} height={128} unoptimized style={{borderRadius:"50%",objectFit:"cover"}}/>
    <h1 id="public-player-name">{profile.name}</h1>
    <p>WPU player profile</p>
    <Link className="pp-link" href="/events">Explore WPU events</Link>
  </section></main>;
}
