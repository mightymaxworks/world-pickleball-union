import { isEventSlug } from "@/lib/events/model";
import { publicCover } from "@/lib/public-events/service";
export async function GET(_request:Request,{params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  const cover=isEventSlug(slug)?await publicCover(slug).catch(()=>null):null;
  const match=cover?.match(/^(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=]+)$/i);
  if(!match)return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
  return new Response(new Uint8Array(Buffer.from(match[2],"base64")),{
    headers:{"Content-Type":match[1],"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}
  });
}
