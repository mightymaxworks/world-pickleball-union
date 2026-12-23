"use client";
import {useEffect,useRef,useState} from "react";
export default function VoiceProbeControl({zh,initialState}:{zh:boolean;initialState:string}){
  const [status,setStatus]=useState(initialState),[audio,setAudio]=useState<string>(),[origin,setOrigin]=useState<string>(),busy=useRef(false),url=useRef<string|null>(null);
  useEffect(()=>()=>{if(url.current)URL.revokeObjectURL(url.current);},[]);
  async function generate(){
    if(busy.current||status!=="ready")return;
    busy.current=true;setStatus("reserved");
    try{
      const result=await fetch("/api/event-studio/court-calls/voice-probe",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sample:"fixed-fictional"}),signal:AbortSignal.timeout(90000)});
      if(!result.ok)throw Error("unavailable");
      if(result.headers.get("content-type")==="audio/mpeg"){
        url.current=URL.createObjectURL(await result.blob());setAudio(url.current);setStatus("audio");return;
      }
      const data=await result.json();setStatus(String(data.status));if(data.status==="origin-unapproved"&&typeof data.origin==="string")setOrigin(data.origin);
    }catch{setStatus("unavailable");}
  }
  const labels:Record<string,string>=zh?{
    ready:"可生成一次虚构演练语音。",reserved:"已保留一次测试机会，请勿重复提交。",audio:"语音已生成，请使用耳机试听。", "origin-unapproved":"音频来源尚未获准，未下载音频。", "invalid-response":"语音服务返回无效音频。",unavailable:"无法完成或确认结果。请勿重试。"
  }:{ready:"One fictional sample is available.",reserved:"The attempt is reserved. Do not submit again.",audio:"Sample generated. Listen with headphones.","origin-unapproved":"The audio origin has not been approved. No audio was downloaded.","invalid-response":"The provider returned invalid audio.",unavailable:"Result unavailable or uncertain. Do not retry."};
  return <section className="wp-call-panel"><p>{zh?"本测试可能产生一次语音费用，不连接真实赛事，也不会自动播放。":"This test may incur one speech charge. It is not connected to a real event and never plays automatically."}</p>
    <p role="status">{labels[status]??labels.unavailable}</p>
    {status==="ready"&&<button type="button" onClick={()=>void generate()}>{zh?"生成一次演练语音":"Generate one fictional sample"}</button>}
    {origin&&<p>{origin}</p>}
    {audio&&<audio controls src={audio} aria-label={zh?"普通话演练语音":"Fictional Mandarin speech sample"}/>}
  </section>;
}
