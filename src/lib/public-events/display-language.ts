import type {WaypointLocale} from "../waypoint/locale.ts";
const en={
 screen:"Venue display",overlay:"Broadcast score overlay",live:"Live matches",next:"Up next",finished:"Finished",score:"Live score",awaiting:"Awaiting point score",unverified:"Live score · Not a verified result",
 noMatches:"No published matches on this day.",noMatch:"No live match selected.",notPlaying:"This match is not in play.",noConnection:"Connection interrupted. Scores hidden until refreshed.",
 online:"Connected",refresh:"Refresh now",allCourts:"All courts",court:"Court",day:"Event day",back:"Back to event",fullscreen:"Full screen",exit:"Exit full screen",fullscreenUnavailable:"Full-screen mode is unavailable on this device.",
 openOverlay:"Open score overlay",teamA:"Side A",teamB:"Side B",serve:"Serving",games:"Completed games",language:"Display language",updated:"Last updated",courtScreen:"Open venue display",
 };
const zh:typeof en={
 screen:"赛场大屏",overlay:"赛事直播比分浮层",live:"进行中的比赛",next:"下一场比赛",finished:"已结束",score:"实时比分",awaiting:"等待逐分比分",unverified:"实时比分 · 尚未核实为赛果",
 noMatches:"本比赛日尚无已公布的比赛。",noMatch:"尚未选择进行中的比赛。",notPlaying:"该场比赛尚未开始或已结束。",noConnection:"连接中断。重新连接前暂不显示比分。",
 online:"已连接",refresh:"立即刷新",allCourts:"所有场地",court:"场地",day:"比赛日",back:"返回赛事",fullscreen:"全屏显示",exit:"退出全屏",fullscreenUnavailable:"此设备不支持全屏显示。",
 openOverlay:"打开直播比分浮层",teamA:"A 方",teamB:"B 方",serve:"发球方",games:"已完成局数",language:"显示语言",updated:"最后更新",courtScreen:"打开赛场大屏",
 };
export function displayLabels(locale:WaypointLocale){return locale==="zh-Hans"?zh:en;}
