import { cookies } from "next/headers";
import { accountForSession,SESSION_COOKIE } from "@/lib/auth/session";
import { readPlayerPhoto,savePlayerPhoto } from "@/lib/passport/appearance-service";
import { cleanPlayerJpeg,PLAYER_PHOTO_MAX_BYTES } from "@/lib/passport/photo-format";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"default-src 'none'; sandbox"};
const fail=(error:string,status:number)=>Response.json({error},{status,headers});
async function ownAccount(){return accountForSession((await cookies()).get(SESSION_COOKIE)?.value);}
export async function GET(request:Request){
  try{
    const account=await ownAccount();
    if(!account)return fail("Authentication required",401);
    const version=new URL(request.url).searchParams.get("v")??"";
    const photo=await readPlayerPhoto(account,version);
    if(!photo)return fail("Photo unavailable",404);
    return new Response(photo,{headers:{...headers,"Content-Type":"image/jpeg","Content-Disposition":'inline; filename="player.jpg"'}});
  }catch{return fail("Photo temporarily unavailable",503);}
}
export async function POST(request:Request){
  try{
    if(request.headers.get("origin")!==new URL(request.url).origin)return fail("Forbidden",403);
    const account=await ownAccount();
    if(!account)return fail("Authentication required",401);
    if(request.headers.get("content-type")!=="image/jpeg")return fail("Choose a JPEG, PNG or WebP photo in the image picker.",415);
    if(Number(request.headers.get("content-length")||0)>PLAYER_PHOTO_MAX_BYTES)return fail("Photo is too large. Choose a smaller image.",413);
    const reader=request.body?.getReader();
    if(!reader)return fail("Choose a photo first.",400);
    const data=new Uint8Array(PLAYER_PHOTO_MAX_BYTES);
    let size=0;
    try{
      while(true){
        const {done,value}=await reader.read();if(done)break;
        if(size+value.length>data.length){await reader.cancel();return fail("Photo is too large. Choose a smaller image.",413);}
        data.set(value,size);size+=value.length;
      }
    }finally{reader.releaseLock();}
    const clean=cleanPlayerJpeg(data.subarray(0,size));
    if(!clean)return fail("We could not read this photo. Please choose another image.",400);
    const disclosed=request.headers.get("x-wpu-sporting-photo");
    const choice=disclosed?.match(/^(public|private):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/);
    if(disclosed!==null&&!choice)return fail("Invalid photo visibility choice.",400);
    const appearance=await savePlayerPhoto(account,clean,choice?{public:choice[1]==="public",key:choice[2]}:undefined);
    return appearance?Response.json({ok:true,appearance},{headers}):fail("Your verified Passport photo storage is unavailable.",409);
  }catch{return fail("Photo could not be saved. Please try again.",503);}
}

