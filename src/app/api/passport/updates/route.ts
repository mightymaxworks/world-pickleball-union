import {controlError,controlJson,signedInAccount} from "@/lib/control/http";
import {readPlayerUpdates} from "@/lib/player-updates/service";
export const dynamic="force-dynamic";
export async function GET(){
 try{
  const account=await signedInAccount();
  if(!account)return controlError(401,"signin");
  return controlJson(await readPlayerUpdates(account));
 }catch{return controlError(503,"unavailable");}
}
