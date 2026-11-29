export type NewtonContext={request:string;divisions:string[];groups:string[];courts:string[];days:string[];activeDay:number;activeDivision:number};
export type NewtonAction={type:"require-day";division:number;day:number}|{type:"move-group";group:number;day:number;start:number}|
  {type:"reserve";court:number;day:number;start:number;minutes:number;label:string};
const object=(x:unknown):x is Record<string,unknown>=>typeof x==="object"&&x!==null&&!Array.isArray(x);
function integer(x:unknown,min:number,max:number):x is number {return typeof x==="number"&&Number.isInteger(x)&&x>=min&&x<=max;}
function strings(x:unknown,count:number,length:number):x is string[] {
  return Array.isArray(x)&&x.length<=count&&x.every(s=>typeof s==="string"&&s.trim().length>0&&s.length<=length);
}
export function readNewtonContext(x:unknown):NewtonContext|null {
  if(!object(x)||typeof x.request!=="string"||!x.request.trim()||x.request.length>180||
    !strings(x.days,7,30)||!strings(x.divisions,64,100)||!strings(x.groups,64,24)||!strings(x.courts,64,35)||
    !integer(x.activeDay,0,x.days.length-1)||!integer(x.activeDivision,0,x.divisions.length-1))return null;
  return {request:x.request,days:x.days,divisions:x.divisions,groups:x.groups,courts:x.courts,activeDay:x.activeDay,activeDivision:x.activeDivision};
}
export function readNewtonAction(x:unknown,ctx:NewtonContext):NewtonAction|null {
  if(!object(x)||!integer(x.day,0,ctx.days.length-1))return null;
  const day=x.day;
  if(x.type==="require-day"&&integer(x.division,0,ctx.divisions.length-1))return {type:x.type,division:x.division,day};
  if(!integer(x.start,0,1435)||x.start%5)return null;
  if(x.type==="move-group"&&integer(x.group,0,ctx.groups.length-1))return {type:x.type,group:x.group,day,start:x.start};
  if(x.type==="reserve"&&integer(x.court,0,ctx.courts.length-1)&&integer(x.minutes,5,180)&&x.minutes%5===0&&
    x.start+x.minutes<=1440&&typeof x.label==="string"&&x.label.trim()&&x.label.length<=60)
    return {type:x.type,court:x.court,day,start:x.start,minutes:x.minutes,label:x.label.trim()};
  return null;
}
export function modelAction(raw:unknown,ctx:NewtonContext) {
  if(!object(raw)||!raw.response)return null;
  const output=raw.response;
  if(typeof output!=="string")return readNewtonAction(output,ctx);
  if(output.length>1500)return null;
  try{return readNewtonAction(JSON.parse(output.trim().replace(/^```(?:json)?\s*|\s*```$/g,"")),ctx);}
  catch{return null;}
}
