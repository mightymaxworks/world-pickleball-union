import {publicVisualCalls} from "@/lib/scheduling/event-call-pilot";
import {readDisplayFeed} from "@/lib/public-events/display-feed-service";
import {parseWaypointLocale} from "@/lib/waypoint/locale";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store, max-age=0","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
export async function GET(request:Request,{params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 const locale=parseWaypointLocale(new URL(request.url).searchParams.get("lang"))??"en";
 try{
  const feed=await readDisplayFeed(slug,locale);
  return feed?Response.json({...feed,calls:await publicVisualCalls(slug)},{headers}):Response.json({error:"not-found"},{status:404,headers});
 }catch{return Response.json({error:"unavailable"},{status:503,headers});}
}
