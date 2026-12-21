import type {WaypointLocale} from "./locale.ts";
const en={
 studio:"Event Studio",workspaces:"Workspaces",language:"Language preference (preview)",allEvents:"All events",
 overview:"Overview",players:"Players",entries:"Entries",checkIn:"Check-in",draw:"Draw",courts:"Courts",courtBoard:"Court board",results:"Results",
 prepare:"Prepare",rehearse:"Rehearse",eventDay:"Event day",getReady:"Get ready",privatePractice:"Private practice",
 eventMode:"Event mode",tournamentStage:"Tournament stage",progress:"Tournament progress",view:"View",switchDivision:"Switch division",division:"Division",quickDivision:"Quick division switch",
 options:"Event options",settings:"Event settings",openPractice:"Open private practice",askNewton:"Ask Newton",
 previewPage:"Preview event page",reviewPublish:"Review & publish",publicPage:"View public event page",deleteEvent:"Delete event",passport:"Player Passport",
 setupRehearsal:"Set up rehearsal",venueSetup:"Venue setup",goCourt:"Go to court board",practiceOnly:"Practice only",
};
type StudioKey=keyof typeof en;
const zh:Record<StudioKey,string>={
 studio:"赛事工作台",workspaces:"工作空间",language:"语言偏好（预览）",allEvents:"所有赛事",
 overview:"总览",players:"球员",entries:"报名",checkIn:"签到",draw:"签表",courts:"场地",courtBoard:"场地看板",results:"赛果",
 prepare:"准备",rehearse:"演练",eventDay:"比赛日",getReady:"赛事准备",privatePractice:"私下演练",
 eventMode:"赛事模式",tournamentStage:"赛事阶段",progress:"赛事进度",view:"视图",switchDivision:"切换组别",division:"组别",quickDivision:"快速切换组别",
 options:"赛事选项",settings:"赛事设置",openPractice:"打开私下演练",askNewton:"询问 Newton",
 previewPage:"预览赛事页面",reviewPublish:"审核并发布",publicPage:"查看公开赛事页面",deleteEvent:"删除赛事",passport:"球员护照",
 setupRehearsal:"设置演练",venueSetup:"场馆设置",goCourt:"前往场地看板",practiceOnly:"仅演练",
};
export function studioMessages(locale:WaypointLocale):Readonly<Record<StudioKey,string>>{return locale==="zh-Hans"?zh:en;}
// Stable terminology for later message-catalogue passes; user-authored names
// and existing scoring enum values are never translated.
export const competitionGlossary={pool:"小组赛",knockout:"淘汰赛",rotationalDoubles:"轮转双打",official:"裁判",court:"场地",standing:"排名",rewards:"奖励积分"} as const;
