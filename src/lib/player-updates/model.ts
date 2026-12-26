// Waypoint player updates are a projection of current authorised source state,
// not a second tournament ledger, a message delivery receipt or a court call.
import type {WaypointLocale} from "../waypoint/locale.ts";
export type UpdateLabels=Record<WaypointLocale,string>;
export type EntrySnapshot={
 id:string;slug:string;divisionId:string;event:UpdateLabels;division:UpdateLabels;date:string;timezone:string;
 status:string;holdUntil:number|null;canPay:boolean;
};
export type MatchPosition={date:string;time:string;court:string};
export type AssignedMatch=MatchPosition&{active:boolean;timezone:string};
export type ScheduleChange={before:MatchPosition;after:MatchPosition};
export type UpdateKind="place"|"pay"|"payment"|"partner"|"waitlist"|"expired"|"withdrawn"|"confirmed"|"scheduled"|"playing"|"schedule-changed"|"results";
export type PlayerUpdate={
 key:string;kind:UpdateKind;event:UpdateLabels;division:UpdateLabels;date:string;timezone:string;
 href:string;deadline?:number;match?:MatchPosition;previous?:MatchPosition;
};
export type PlayerUpdateFeed={version:1;updates:PlayerUpdate[];generatedAt:string;teamUnavailable?:true};
const priorities:Record<UpdateKind,number>={playing:0,"schedule-changed":1,place:2,pay:2,scheduled:3,partner:4,payment:5,waitlist:6,confirmed:7,expired:8,withdrawn:9,results:10};
export function combinePlayerUpdates(native:readonly PlayerUpdate[],team:readonly PlayerUpdate[]){
 const updates=new Map<string,PlayerUpdate>();
 for(const u of [...native,...team])if(!updates.has(u.key))updates.set(u.key,u);
 return [...updates.values()].sort((a,b)=>priorities[a.kind]-priorities[b.kind]||a.date.localeCompare(b.date)||a.key.localeCompare(b.key)).slice(0,30);
}
const active=(e:EntrySnapshot)=>e.status!=="withdrawn"&&e.status!=="expired";
const same=(a:MatchPosition,b:MatchPosition)=>a.date===b.date&&a.time===b.time&&a.court===b.court;
const validSlot=(a:MatchPosition)=>typeof a.court==="string"&&a.court.trim().length>0&&a.court.length<=160&&/^\d{4}-\d\d-\d\d$/.test(a.date)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(a.time);
export const statusAt=(status:string,holdUntil:number|null,nowSeconds:number)=>
  (status==="invited"||status==="offered"||status==="ready")&&holdUntil!==null&&holdUntil<=nowSeconds?"expired":status;
export function projectPlayerUpdates(input:{
 entries:readonly EntrySnapshot[];assignments:ReadonlyMap<string,AssignedMatch>;changes:ReadonlyMap<string,readonly ScheduleChange[]>;
 results:ReadonlySet<string>;nowSeconds:number;
}):PlayerUpdate[]{
 const seen=new Set<string>(),updates:PlayerUpdate[]=[];
 // Source rows newest first; current entries take precedence over historical
 // withdrawn/expired rows for the same event and division.
 const entries=input.entries.map(e=>({...e,status:statusAt(e.status,e.holdUntil,input.nowSeconds)}))
   .sort((a,b)=>Number(active(b))-Number(active(a)));
 for(const e of entries){
  const key=e.slug+"/"+e.divisionId;
  if(seen.has(key)||! /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug)||! /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(e.divisionId))continue;
  seen.add(key);
  const base={key,event:e.event,division:e.division,date:e.date,timezone:e.timezone,href:"/events/"+e.slug+"/enter/"+e.divisionId};
  const deadline=e.holdUntil!==null&&Number.isSafeInteger(e.holdUntil)&&e.holdUntil>input.nowSeconds?e.holdUntil:undefined;
  switch(e.status){
   case "offered": updates.push({...base,kind:"place",deadline});break;
   case "ready": updates.push({...base,kind:e.canPay?"pay":"payment",deadline});break;
   case "paying": updates.push({...base,kind:"payment"});break;
   case "invited": updates.push({...base,kind:"partner",deadline});break;
   case "waitlisted": updates.push({...base,kind:"waitlist"});break;
   case "expired": updates.push({...base,kind:"expired"});break;
   case "withdrawn": updates.push({...base,kind:"withdrawn"});break;
   case "confirmed":{
     if(input.results.has(key)){updates.push({...base,kind:"results",href:"/events/"+e.slug+"/results/"+e.divisionId});break;}
     const match=input.assignments.get(e.id);
     if(!match||!validSlot(match)){updates.push({...base,kind:"confirmed"});break;}
     // The old time is relevant only if its committed replacement is still
     // this player's current assignment. Never show an obsolete call.
     const change=(input.changes.get(e.id)??[]).find(c=>validSlot(c.before)&&validSlot(c.after)&&same(c.after,match)&&!same(c.before,c.after));
     updates.push({...base,kind:match.active?"playing":change?"schedule-changed":"scheduled",
       date:match.date,timezone:match.timezone,href:"/passport/entries?event="+e.slug,
       match:{date:match.date,time:match.time,court:match.court},...(change&&!match.active?{previous:{date:change.before.date,time:change.before.time,court:change.before.court}}:{})});
     break;
   }
  }
 }
 return combinePlayerUpdates(updates,[]);
}
export const updateCopy={
 en:{title:"My updates",intro:"Current information from your tournament entries. Check the latest changes here.",auto:"Updates while this page is open.",refresh:"Refresh updates",loading:"Checking your updates…",unavailable:"Could not check your updates. Please refresh before relying on the schedule.",signedOut:"Sign in to see your own updates.",empty:"No current entry updates.",back:"My tournament entries",signIn:"Sign in",event:"Find an event",details:"View entry",match:"View my schedule",results:"View results",previous:"Previously",now:"Now",deadline:"Respond before",venue:"Venue time",checked:"Last checked",teamUnavailable:"Team match updates could not be checked. Refresh before relying on your team schedule.",notice:"The cards show current match status. Only a current court call asks you to report to a court.",
   kinds:{place:"A place is available",pay:"Entry needs payment",payment:"Check payment status",partner:"Partner confirmation pending",waitlist:"On the waitlist",expired:"Entry hold expired",withdrawn:"Entry withdrawn",confirmed:"Entry confirmed",scheduled:"Match scheduled",playing:"Match in play","schedule-changed":"Schedule changed",results:"Results available"}},
 "zh-Hans":{title:"我的消息",intro:"查看您的赛事报名最新动态和比赛安排。",auto:"本页面打开时自动更新。",refresh:"刷新消息",loading:"正在查看您的消息…",unavailable:"暂时无法查看消息。请刷新确认赛程后再行动。",signedOut:"请登录查看个人消息。",empty:"暂无报名消息。",back:"我的赛事报名",signIn:"登录",event:"查找赛事",details:"查看报名详情",match:"查看我的赛程",results:"查看赛果",previous:"原安排",now:"现安排",deadline:"请在此时间前处理",venue:"场馆时间",checked:"最近检查",teamUnavailable:"暂时无法检查团体赛消息。请刷新确认团体赛赛程后再行动。",notice:"上方卡片显示当前比赛状态。仅当前有效的叫号通知要求您前往球场。",
   kinds:{place:"有参赛名额",pay:"报名待付款",payment:"查看付款状态",partner:"等待搭档确认",waitlist:"候补中",expired:"报名保留期已过",withdrawn:"已退出报名",confirmed:"报名已确认",scheduled:"比赛已安排",playing:"比赛进行中","schedule-changed":"赛程已变更",results:"赛果已公布"}}
} as const satisfies Record<WaypointLocale,{kinds:Record<UpdateKind,string>} & Record<string,unknown>>;

