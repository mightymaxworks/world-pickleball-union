import Link from "next/link";
import {notFound} from "next/navigation";
import {signedInAccount} from "@/lib/control/http";
import {probeState} from "@/lib/scheduling/pa-voice-probe-service";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
import VoiceProbeControl from "./probe-control";
import "../calls.css";
export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:false}};
export default async function VoiceProbePage({searchParams}:{searchParams:Promise<{lang?:string}>}){
  const locale=parseWaypointLocale((await searchParams).lang)??"en",zh=locale==="zh-Hans";
  const state=await probeState(await signedInAccount()).catch(()=>null);
  if(state===null)notFound();
  return <main className="wp-calls" lang={locale}><div className="wp-call-wrap">
    <header className="wp-call-header"><Link href={"/event-studio/court-calls/pilot?lang="+locale}>{zh?"返回场馆广播试运行":"Back to venue announcement pilot"}</Link><h1>{zh?"普通话语音测试":"Mandarin voice test"}</h1></header>
    <VoiceProbeControl zh={zh} initialState={state}/>
  </div></main>;
}
