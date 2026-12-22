"use client";
import {useStudioLocale} from "./studio-locale";
import {creatorText,creatorIssue,creatorGameRule} from "@/lib/waypoint/creator-messages";
import {formatWaypointDate} from "@/lib/waypoint/locale";
import {displayDate} from "@/lib/events/model";
import {describeEntry,isDoublesKind,isSinglesKind,isCalendarDate,rankingTracks,divisionKinds,nextDivisionName,type Division} from "@/lib/events/competition";
import {gameRuleLabel,type GameSettings} from "@/lib/events/starting-score";
export function useCreatorLocale(){
 const {locale}=useStudioLocale();
 const t=(text:string)=>creatorText(locale,text);
 const date=(value:string)=>locale==="zh-Hans"?formatWaypointDate(value,locale)??displayDate(value):displayDate(value);
 const entry=(d:Division)=>{
  if(locale!=="zh-Hans")return describeEntry(d,displayDate);
  const {entry,kind}=d;
  const age=d.minimumAge===undefined?"":(isDoublesKind(kind)?"两位搭档均须":"球员须")+"在比赛日年满 "+d.minimumAge+" 岁。";
  if(entry.mode==="open")return age+t("No WPU ranking required.");
  if(!entry.track||entry.minimum===null||!Number.isSafeInteger(entry.minimum)||entry.minimum<1||!isCalendarDate(entry.cutoffDate))return age+t("WPU ranking requirements are not complete.");
  return age+(isSinglesKind(kind)?"每位球员":kind==="team"?"每支队伍":"两位搭档各自")+"需在 "+date(entry.cutoffDate)+" 的排名截止日达到 "+entry.minimum+" WPU "+t(rankingTracks[entry.track])+"积分。";
 };
 const newName=(d:Division,existing:readonly Division[])=>locale==="zh-Hans"?nextDivisionName(t(divisionKinds[d.kind].preset)+(d.minimumAge===undefined?"":" "+d.minimumAge+"+"),existing):d.name;
 return {locale,t,date,entry,newName,issue:(s:string)=>creatorIssue(locale,s),game:(rule?:Partial<GameSettings>)=>creatorGameRule(locale,gameRuleLabel(rule),rule)};
}
