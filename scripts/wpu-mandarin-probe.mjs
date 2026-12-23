// Manual maintainer diagnostic only. One fixed fictional request; never print
// credentials, response text, signed audio URL, or retry a billable request.
import {mandarinProviderModel,mandarinProbeInput,decodeMandarinProbe} from "../src/lib/scheduling/pa-mandarin.ts";
const account=process.env.CLOUDFLARE_ACCOUNT_ID;
const token=process.env.CLOUDFLARE_API_TOKEN;
if(!/^[a-f0-9]{32}$/i.test(account??"")||!token){
  console.error("Diagnostic credentials unavailable.");process.exit(1);
}
try{
  const response=await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run`,{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(30_000),
    headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json","cf-aig-gateway-id":"default"},
    body:JSON.stringify({model:mandarinProviderModel,input:mandarinProbeInput()}),
  });
  console.log("Provider HTTP status:",response.status);
  if(!response.ok){
    await response.body?.cancel();
    process.exitCode=1;
  }else{
    const limit=2_500_000;
    let size=0;
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let body="";
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>limit){await reader.cancel();throw Error("oversize");}
        body+=decoder.decode(value,{stream:true});
      }
    }finally{reader.releaseLock();}
    const raw=JSON.parse(body+decoder.decode());
    const result=await decodeMandarinProbe(raw);
    if(result.status==="audio")console.log("Provider returned validated inline MP3:",result.bytes.length,"bytes");
    else if(result.status==="origin-unapproved")console.log("Provider returned audio origin (not fetched):",result.origin);
    else{
      // Restrict shape evidence to booleans; never print raw keys or values.
      console.log("Provider result invalid. Completed envelope:",raw?.state==="Completed",
        "nested result:",!!raw?.result,"nested audio:",typeof raw?.result?.audio==="string");
      process.exitCode=1;
    }
  }
}catch{
  console.error("Provider diagnostic did not complete; no automatic retry.");
  process.exitCode=1;
}
