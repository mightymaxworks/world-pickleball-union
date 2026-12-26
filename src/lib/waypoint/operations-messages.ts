// App-owned operations copy; do not translate participant names, IDs or user-authored event labels.
import {teamText,teamMessage} from "./team-messages.ts";
import {courtMessage} from "./court-messages.ts";
import {publicCourtName} from "./public-messages.ts";
import type {WaypointLocale} from "./locale.ts";
export const operationLabels:Readonly<Record<string,string>>={
 "Checking…": "正在检查…",
 "Match result": "比赛赛果",
 "Review reported score": "审核已上报比分",
 "Review official flag": "审核裁判标记",
 "Enter finished match score": "录入已结束比赛比分",
 "Review overlapping court bookings": "检查球场预约冲突",
 "Review player overlap": "检查球员比赛时间冲突",
 "Review player rest": "检查球员休息时间",
 "Review referee conflict": "检查裁判时间冲突",
 "Assign court": "分配球场",
 "Review draw": "审核签表",
 "Review result correction": "审核赛果更正",
 "Review results for publication": "审核待发布赛果",
 "Preview one fix": "预览一个解决方案",
 "Event attention": "赛事待办",
 "Checking event tasks…": "正在检查赛事待办…",
 "Needs attention": "待处理",
 "No covered actions detected.": "未发现需要处理的事项。",
 "Planning": "赛程规划",
 "Show fewer tasks": "收起部分待办",
 "Show all tasks": "查看全部待办",
 "Couldn’t check event attention. Refresh to try again.": "无法检查赛事待办，请刷新后重试。",
 "Move saved. Event attention is refreshing.": "已保存调整，正在刷新赛事待办。",
 "Checked confirmed bookings for court, player, rest and referee conflicts. Unlinked players, unscheduled matches and team lines not shown still need separate review.": "已检查确认预约中的球场、球员、休息时间及裁判冲突。未关联球员、未安排的比赛和未显示的团体赛场次仍需单独审核。",
 "Checked identified overlapping court bookings. Players, rest, officials and teams still need separate Court board review.": "已检查发现的球场预约重叠。球员、休息时间、裁判和团体赛仍需在球场总览中单独审核。",
 "Court conflict checks are separate in Court board.": "请在球场总览中检查球场冲突。",
 "No checked booking was returned. Try again.": "未获得已检查的球场预约，请重试。",
 "Couldn’t confirm the booking status. Refresh the schedule before trying again.": "无法确认预约状态，请刷新赛程后再重试。",
 "Move match": "移动比赛",
 "Assign match": "安排比赛",
 "Match day": "比赛日期",
 "Venue court": "场馆球场",
 "Start time": "开始时间",
 "Minutes per match slot": "每场比赛的时段（分钟）",
 "Review booking": "审核预约",
 "Nothing has moved yet.": "尚未移动任何比赛。",
 "Before": "原安排",
 "After": "新安排",
 "Not assigned": "尚未分配",
 "Edit booking": "编辑预约",
 "Confirm booking": "确认预约",
 "Preview booking": "预览预约",
 "No safe move could be checked.": "未能检查出安全的调整方案。",
 "Couldn’t check a later team booking. Try again.": "无法检查稍后的团体赛预约，请重试。",
 "The team schedule changed. Close and review again.": "团体赛赛程已变更，请关闭后重新审核。",
 "Couldn’t confirm the team move. Refresh the schedule before retrying.": "无法确认团体赛调整，请刷新赛程后重试。",
 "Move team match": "移动团体赛场次",
 "Checking one later booking…": "正在检查一个稍后的比赛时段…",
 "Recommended move": "建议调整",
 "Current": "当前安排",
 "New": "新安排",
 "Only this team match will move. Nothing changes until you confirm.": "仅移动这一场团体赛。确认前不会更改任何安排。",
 "Saving…": "正在保存…",
 "Confirm move": "确认调整",
 "Latest pool change": "最近的小组调整",
 "Swap saved": "已保存交换",
 "Move saved": "已保存移动",
 " in rehearsal": "（演练）",
 "to": "至",
 "Review court impact": "查看球场影响",
 "Undo": "撤销",
 "Dismiss": "关闭",
 "Pool view": "查看小组",
 "All pools": "全部小组",
 "Jump to pool": "跳转至小组",
 "Jump to ": "跳转至 ",
 "Final standings": "最终排名",
 "Provisional standings": "暂定排名",
 "Not started": "尚未开始",
 "No scores yet": "暂无比分",
 " scores recorded": " 已记录比分",
 " standings table": " 排名表",
 "standings": "排名",
 "entries": "参赛名额",
 "Place": "名次",
 "Pool points": "小组积分",
 "Pts": "积分",
 "Wins and losses": "胜负场数",
 "W–L": "胜–负",
 "Total point difference": "总净胜分",
 "Move or swap": "移动或交换",
 "Withdrawn": "已退赛",
 "Advances": "晋级",
 "Provisional qualifier": "暂定晋级",
 "Above cut": "暂列晋级线以上",
 "These rules apply to this private rehearsal. Save the competition rules in Prepare or Draw.": "这些规则仅适用于私密演练。正式比赛规则请在准备或签表中保存。",
 "Save rehearsal format": "保存演练赛制",
 "Private ranking preview": "排名预览（仅自己可见）",
 "Mixed Doubles pilot. These test points use the division’s current sanction tier. Nothing here awards points or changes a Passport or public ranking.": "混合双打试点。测试积分使用该组别当前认证等级。此处不授予积分，也不会更改球员护照或公开排名。",
 "Best 10 is simulated per player for this organisation’s eligible Mixed Doubles results in the same calendar year. Unclaimed results don’t count yet.": "模拟每名球员在同一自然年内、本机构符合资格的混合双打最佳十次赛果。尚未认领的赛果不计入。",
 "Refresh ranking preview": "刷新排名预览",
 "Calculating preview…": "正在计算预览…",
 "No estimate yet. This division needs a current sanction tier.": "暂无预计积分。该组别需要有效的认证等级。",
 "Finish scoring every match to preview a result. Nothing needs to be published to see a complete draft.": "录入全部比赛比分即可预览赛果，无需发布即可查看完整草稿。",
 "No estimates for this edition. The preview needs at least four pairs and completed scores with no walkovers.": "本版本暂无预计积分。预览要求至少四对搭档，全部比分已完成，且无弃权晋级。",
 "Current verified edition": "当前已核实版本",
 "Unpublished correction · what would change": "未发布更正 · 预计变化",
 "Complete draft · not published": "完整草稿 · 未发布",
 "Couldn’t load the ranking preview.": "无法加载排名预览。",
 "Counts in preview best 10": "计入模拟最佳十次",
 "Outside preview best 10": "未进入模拟最佳十次",
 "Pending Passport link": "待关联球员护照",
 "Projected WPU points per player.": "每位球员预计获得的 WPU 积分。",
 "Estimates paused because a walkover was recorded.": "已记录弃权晋级，暂停预计积分。",
 "Qualifiers get an estimate once the knockout draw is locked. ": "淘汰赛签表锁定后将显示晋级者的预计积分。",
 "Trial only. No points awarded. Official points require approved rules and post-event verification.": "仅供测试，不授予积分。正式积分须依据已批准的规则及赛后审核。",
 "Projected WPU points": "预计 WPU 积分",
 "pts": "积分",
 "Pool finish": "小组赛结束",
 "If eliminated in pools": "若在小组赛淘汰",
 "Third place": "第三名",
 "Fourth place": "第四名",
 "If fourth": "若获第四名",
 "If third": "若获第三名",
 "Runner-up": "亚军",
 "Champion": "冠军",
 "If runner-up": "若获亚军",
 "If eliminated here": "若在本轮淘汰",
 "If champion": "若获冠军",
 "If they win · minimum": "若获胜 · 最低积分",
 "Refresh": "刷新",
 "Players": "球员"
};
export function operationText(locale:WaypointLocale,text:string){
 return locale==="zh-Hans"?(Object.hasOwn(operationLabels,text)?operationLabels[text]:teamText(locale,text)):text;
}
export function operationError(locale:WaypointLocale,text:string){
 if(locale==="en"||!text)return text;
 const label=operationText(locale,text);if(label!==text)return label;
 const court=courtMessage(locale,text);if(court!==text)return court;
 const team=teamMessage(locale,text);if(team!==text)return team;
 // Unknown technical server detail must not become untranslated UI or reveal data.
 return "暂时无法完成此操作。请刷新，确认最新状态及权限后重试。";
}
export function operationCourt(locale:WaypointLocale,name:string){return publicCourtName(locale,name);}
export function operationPool(locale:WaypointLocale,name:string){
 if(locale==="zh-Hans"){const m=/^(?:Pool|Group) ([A-Z]+|\d+)$/.exec(name);if(m)return m[1]+" 组";}
 return name;
}
export function scoredCount(locale:WaypointLocale,played:number,total:number){
 return locale==="zh-Hans"?`已录入 ${played}/${total} 场比分`:`${played} of ${total} scored`;
}
export function operationRankLabel(locale:WaypointLocale,label:string){
 if(locale==="zh-Hans"){const m=/^Eliminated · top (\d+)$/.exec(label);if(m)return "淘汰 · 前 "+m[1]+" 名";}
 return operationText(locale,label);
}
