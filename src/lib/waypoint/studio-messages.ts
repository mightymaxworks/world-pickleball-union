import type {WaypointLocale} from "./locale.ts";
const en={
 studio:"Event Studio",workspaces:"Workspaces",language:"Language preference (preview)",allEvents:"All events",
 overview:"Overview",players:"Players",entries:"Entries",checkIn:"Check-in",draw:"Draw",courts:"Courts",courtBoard:"Court board",results:"Results",
 prepare:"Prepare",rehearse:"Rehearse",eventDay:"Event day",getReady:"Get ready",privatePractice:"Private practice",
 eventMode:"Event mode",tournamentStage:"Tournament stage",progress:"Tournament progress",view:"View",switchDivision:"Switch division",division:"Division",quickDivision:"Quick division switch",
 options:"Event options",settings:"Event settings",openPractice:"Open private practice",askNewton:"Ask Newton",
 previewPage:"Preview event page",reviewPublish:"Review & publish",publicPage:"View public event page",deleteEvent:"Delete event",passport:"Player Passport",
 setupRehearsal:"Set up rehearsal",venueSetup:"Venue setup",goCourt:"Go to court board",practiceOnly:"Practice only",
 eventStatus:"Event status",shareEvent:"Share event",publicationStatus:"Public event page status",reviewPublication:"Review event publication",separateRegistration:"Registration and Go Live are separate.",nextUp:"Next up",workspaceGuide:"Workspace guide",divisionProgress:"Division progress",atGlance:"Event at a glance",live:"Live",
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
 eventStatus:"赛事状态",shareEvent:"分享赛事",publicationStatus:"公开赛事页面状态",reviewPublication:"审核赛事发布",separateRegistration:"报名与开始正式比赛是两个独立步骤。",nextUp:"下一步",workspaceGuide:"工作台指南",divisionProgress:"组别进度",atGlance:"赛事概况",live:"正式比赛",
};
export function studioMessages(locale:WaypointLocale):Readonly<Record<StudioKey,string>>{return locale==="zh-Hans"?zh:en;}
// Stable terminology for later message-catalogue passes; user-authored names
// and existing scoring enum values are never translated.
export const competitionGlossary={pool:"小组赛",knockout:"淘汰赛",rotationalDoubles:"轮转双打",official:"裁判",court:"场地",standing:"排名",rewards:"奖励积分"} as const;


// Fixed, application-generated status labels only. Unknown text stays unchanged.
// Keep the raw save status for attention logic and translate only the label.
const zhStatus:Readonly<Record<string,string>>={
 "Draft saved":"草稿已保存","Draft not saved":"草稿未保存","Draft needs attention":"草稿需要处理","Saving draft…":"正在保存草稿…","Saving shortly…":"即将保存…","Draft changes pending":"草稿更改待保存","Court plan changes pending":"场地计划更改待保存",
 "Page published":"页面已发布","Page published · draft changes":"页面已发布 · 草稿有更改","Page private":"页面未公开","Page public":"页面已公开","Private draft":"私密草稿",
 "Online registration open":"线上报名已开放","Online registration closed":"线上报名已关闭","Court scoring enabled":"场地计分已启用","Court scoring locked":"场地计分已锁定","Scoring status unavailable":"无法获取计分状态","Checking scoring status…":"正在检查计分状态…",
 "Event page · Unsaved":"赛事页面 · 未保存","Event page · Unsaved edits":"赛事页面 · 更改未保存","Event page · Private":"赛事页面 · 未公开","Event page · Published · draft changes":"赛事页面 · 已发布 · 草稿有更改","Event page · Published":"赛事页面 · 已发布",
 "Checked in":"已签到","Draw":"签表","Courts assigned":"已分配场地","Matches scored":"已录入比分","Matches ready":"比赛已就绪","Awaiting matches":"等待生成比赛","Draft saved.":"草稿已保存。","Practice checked":"演练检查完成","Practice only":"仅演练","No times cleared":"未清除时间","No slot changes":"场次无变更","Update pending":"等待更新","Published":"已发布","Private copy of the live division":"正式组别的私密副本","Entries open":"报名已开放","Entries closed":"报名已关闭",
};
export function studioStatusText(locale:WaypointLocale,status:string){
 if(locale!=="zh-Hans")return status;
 if(Object.hasOwn(zhStatus,status))return zhStatus[status];
 // Match only whole, application-generated status strings; don't translate names.
 const practice=status.match(/^(\d+) practice entries · (\d+) pools · (\d+) court issues · (\d+) practice scores$/);
 if(practice)return `演练报名 ${practice[1]} · 小组 ${practice[2]} · 场地问题 ${practice[3]} · 演练比分 ${practice[4]}`;
 const partial=status.match(/^(\d+) practice pools · (\d+) court issues$/);
 if(partial)return `演练小组 ${partial[1]} · 场地问题 ${partial[2]}`;
 const confirmed=status.match(/^(\d+) of (\d+) entries confirmed · (Entries open|Entries closed)$/);
 if(confirmed)return `已确认 ${confirmed[1]}/${confirmed[2]} 个报名 · ${zhStatus[confirmed[3]]}`;
 const pair=status.match(/^(\d+) of (\d+) (assigned|scored)$/);
 if(pair)return `已${pair[3]==="assigned"?"分配":"计分"} ${pair[1]}/${pair[2]} 场`;
 const count=status.match(/^(\d+) (practice|practice issues|practice scores|confirmed|locked|to assign|changes)$/);
 if(count)return count[1]+" "+({"practice":"演练","practice issues":"演练问题","practice scores":"演练比分","confirmed":"已确认","locked":"已锁定","to assign":"待分配","changes":"项变更"} as Record<string,string>)[count[2]];
 return status;
}

