import {publicWatch} from "@/lib/public-events/media-coverage-service";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store, max-age=0","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
export async function GET(request:Request,{params}:{params:Promise<{slug:string}>}){
 const {slug}=await params,locale=parseWaypointLocale(new URL(request.url).searchParams.get("lang"))??"en";
 try{const feed=await publicWatch(slug,locale);return feed?Response.json(feed,{headers}):Response.json({error:"missing"},{status:404,headers});}
 catch{return Response.json({error:"unavailable"},{status:503,headers});}
}
