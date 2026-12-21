import {publicSportingPhoto} from "@/lib/passport/sporting-visibility";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, noimageindex"};
export async function GET(_request:Request,{params}:{params:Promise<{key:string}>}){
  try{const bytes=await publicSportingPhoto((await params).key);return bytes?new Response(bytes,{headers:{...headers,"Content-Type":"image/jpeg"}}):new Response(null,{status:404,headers});}
  catch{return new Response(null,{status:503,headers});}
}
