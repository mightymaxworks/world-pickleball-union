import {readPublicPortrait} from "@/lib/passport/public-portrait-service";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"default-src 'none'; sandbox"};
export async function GET(_request:Request,{params}:{params:Promise<{token:string}>}){
  try{
    const {token}=await params,photo=await readPublicPortrait(token);
    return photo?new Response(photo,{headers:{...headers,"Content-Type":"image/jpeg","Content-Disposition":'inline; filename="player.jpg"'}}):new Response(null,{status:404,headers});
  }catch{return new Response(null,{status:404,headers});}
}
