import { caseIdPattern } from "@/lib/control/http";
import { queryD1 } from "@/lib/supporters-db";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  const [row]=caseIdPattern.test(id)?await queryD1("SELECT cover FROM wpu_community_listings WHERE id=? AND state='approved'",[id]).catch(()=>[]):[];
  const match=typeof row?.cover==="string"?row.cover.match(/^(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/):null;
  const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  return match?new Response(new Uint8Array(Buffer.from(match[2],"base64")),{headers:{...headers,"Content-Type":match[1]}}):new Response(null,{status:404,headers});
}
