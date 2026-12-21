import {cookies} from "next/headers";
import {accountForSession,SESSION_COOKIE} from "@/lib/auth/session";
import {ownSportingVisibility,setSportingVisibility,completeMissingBirthDate} from "@/lib/passport/sporting-visibility";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>Response.json({error},{status,headers});
async function own(){return accountForSession((await cookies()).get(SESSION_COOKIE)?.value);}
export async function GET(){
  try{const account=await own();return account?Response.json(await ownSportingVisibility(account),{headers}):fail("Authentication required",401);}
  catch{return fail("Visibility temporarily unavailable",503);}
}
export async function POST(request:Request){
  try{
    if(request.headers.get("origin")!==new URL(request.url).origin)return fail("Forbidden",403);
    const account=await own();if(!account)return fail("Authentication required",401);
    if(request.headers.get("content-type")?.split(";")[0]!=="application/json")return fail("Invalid request",415);
    const reader=request.body?.getReader();if(!reader)return fail("Invalid request",400);
    const decoder=new TextDecoder("utf-8",{fatal:true});let count=0,raw="";
    try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.length;if(count>512){await reader.cancel();return fail("Invalid request",413);}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}
    catch{return fail("Invalid request",400);}finally{reader.releaseLock();}
    let body:Record<string,unknown>;try{const value=JSON.parse(raw);if(!value||typeof value!=="object"||Array.isArray(value))return fail("Invalid request",400);body=value;}catch{return fail("Invalid request",400);}
    if(typeof body.public!=="boolean"||Object.keys(body).some(k=>k!=="public"&&k!=="photoVersion"&&k!=="birthDate")||
      ("photoVersion" in body&&(body.public!==true||typeof body.photoVersion!=="string"))||
      ("birthDate" in body&&(body.public!==true||typeof body.birthDate!=="string"||"photoVersion" in body)))return fail("Invalid request",400);
    const status=typeof body.birthDate==="string"?await completeMissingBirthDate(account,body.birthDate):await setSportingVisibility(account,{public:body.public,...(typeof body.photoVersion==="string"?{photoVersion:body.photoVersion}:{})});
    return status?Response.json(status,{headers}):fail("Only verified adults can share their sporting profile or current photo. Reload your Passport and try again.",409);
  }catch{return fail("Visibility temporarily unavailable",503);}
}

