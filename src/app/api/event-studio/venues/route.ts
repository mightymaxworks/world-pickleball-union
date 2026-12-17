import {controlBody,controlError,controlJson,isSameOrigin,signedInAccount} from "@/lib/control/http";
import {isEventId,isOrganisationId} from "@/lib/events/model";
import {parseVenueInput} from "@/lib/venues/model";
import {createVenue,getVenue,listVenues,mayUseVenues,venuesReady} from "@/lib/venues/service";

export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"Sign in to Event Studio.");
  const params=new URL(request.url).searchParams,organisation=params.get("organisation"),q=params.get("q")??"";
  if(!isOrganisationId(organisation)||q.length>160)return controlError(400,"Choose an organisation and a shorter search.");
  if(!await mayUseVenues(account,organisation))return controlError(404,"Organisation not available.");
  if(!await venuesReady())return controlJson({available:false,venues:[]});
  const id=params.get("id");
  if(id!==null){if(!isEventId(id))return controlError(400,"Choose a valid venue.");const venue=await getVenue(account,organisation,id);return venue?controlJson({available:true,venue}):controlError(404,"Venue not available.");}
  return controlJson({available:true,venues:await listVenues(account,organisation,q)});
 }catch{return controlError(503,"Venue search is temporarily unavailable.");}
}
export async function POST(request:Request){
 if(!isSameOrigin(request))return controlError(403,"This request did not come from Event Studio.");
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"Sign in to Event Studio.");
  const body=await controlBody(request,16000);
  const venue=parseVenueInput(body?.venue);
  if(!body||!isOrganisationId(body.organisation)||!venue)return controlError(400,"Enter the venue name, country, city, time zone and unique court names.");
  if(!await mayUseVenues(account,body.organisation))return controlError(404,"Organisation not available.");
  if(!await venuesReady())return controlError(503,"The venue directory is not available yet.");
  const result=await createVenue(account,body.organisation,venue);
  return result?controlJson(result,result.reused?200:201):controlError(404,"Organisation not available.");
 }catch{return controlError(503,"The venue could not be saved. Check your connection and try again.");}
}
