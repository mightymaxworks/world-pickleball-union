import type {WaypointLocale} from "./locale.ts";

// Display-only labels. Never rewrite court names, player names, match IDs or rules.
const zh:Readonly<Record<string,string>>={
 "Pool scores locked":"小组赛比分已锁定","Start match":"开始比赛","Correct score":"更正比分","Enter score":"录入比分","Correct a score":"更正比分",
 "Rehearsal match formats":"演练计分赛制","Why is the format locked?":"为何赛制已锁定？","Change rehearsal format":"更改演练赛制","Private rehearsal · Match":"私密演练 · 比赛",
 "Formats are locked for this rehearsal. If you’ve only just started the match, close the scoring panels and use":"本次演练赛制已锁定。如比赛刚开始，请关闭计分面板，使用",
 "Undo last change":"撤销上次更改","before changing the format.":"后再更改赛制。","View updated standings":"查看更新后的排名",
 "Score saved · Standings and progress updated.":"比分已保存 · 排名和进度已更新。","Rehearsal match format updated. Live is unchanged.":"演练比赛赛制已更新，正式比赛不变。",
 "Schedule preview":"赛程预览","Private preview · Nothing goes live":"私密预览 · 不影响正式比赛",
 "Schedule needs attention":"赛程需要处理","Fits with possible player clashes":"赛程可安排，但球员可能有冲突","Schedule fits":"赛程可行",
 "No matches were generated. Check the divisions and entry counts.":"未生成比赛，请检查组别和报名人数。",
 "Some knockout slots need a valid draw. Check Draw before relying on these times.":"部分淘汰赛场次需要有效签表，请先检查签表。",
 "Timing used":"当前时间设置","Day":"比赛日","Show":"显示","Court scope":"场地显示范围","Selected division":"当前组别","All divisions":"所有组别",
 "Schedule tools":"赛程工具","Hide player capacity":"隐藏球员参赛容量","Check player capacity":"检查球员参赛容量",
 "Times are based on one repeatable run. Later rounds can change when different players advance.":"时间基于本次可重复的演练。晋级球员变化时，后续轮次可能调整。",
 "Timeline":"时间轴","Court board":"场地看板","Match list":"比赛列表",
 "Drag a match into a court time block, or use Move.":"将比赛拖到场地时段，或使用移动按钮。",
 "Use Move beside a match to see checked times.":"点击比赛旁的移动按钮，查看经检查的可用时段。",
 "Show match list":"显示比赛列表","Open court board":"打开场地看板","Find a player, division or court":"查找球员、组别或场地","Search this day":"搜索当天比赛",
 "Court":"场地","All courts":"所有场地","Closed court":"场地已关闭","Provisional knockout":"暂定淘汰赛",
 "Move":"移动","More":"更多","Drag":"拖动","Allow time to move":"允许调整时间","Keep this time":"保留此时间","Test a 15-minute delay":"演练延迟 15 分钟",
 "No matches on this day and selection. Try another day or show all divisions.":"当天当前筛选范围内没有比赛。请选择其他日期或显示所有组别。",
 "Schedule issues and checks":"赛程问题与检查","Schedule checks":"赛程检查","Needs attention":"需要处理",
 "No clashes found for the roster and results currently known in this rehearsal.":"按本次演练的已知名单和赛果，未发现冲突。",
 "See affected matches":"查看受影响比赛","Could clash":"可能冲突","Clash":"冲突",
 "Keep settings in the private court plan":"将设置保留在私密场地计划中","Only the settings you choose are copied. Practice matches, draw positions and scores stay here.":"仅复制所选择的设置。演练比赛、签表位置和比分不会被复制。",
 "Save your current court plan in Prepare before replacing its settings.":"请先在准备阶段保存当前场地计划，再替换设置。",
 "Court hours and reservations":"场地开放时间与预订","Division court windows":"组别使用场地的时段","Timing and rest defaults":"比赛时长与休息时间默认值",
 "Saving…":"保存中…","Save selected settings":"保存所选设置","Selected settings saved to the private plan.":"所选设置已保存至私密计划。",
 "Edit court hours or timing":"编辑场地开放时间或比赛时长","Adjust settings":"调整设置","Hide rehearsal settings":"隐藏演练设置","Try a court change":"尝试调整场地",
 "We’ll look for a valid start inside the time block you drop into. If none fits, choose another time. We won’t move a different match to make room.":"系统会在拖入的时段内寻找有效开赛时间。如无法安排，请选择其他时间。不会为此移动其他比赛。",
 "Closed on this day":"当天关闭","Time kept":"时间已保留","Played":"已结束","In play":"进行中","If needed":"如有需要",
};
export function rehearsalCourtText(locale:WaypointLocale,value:string){
 return locale==="zh-Hans"&&Object.hasOwn(zh,value)?zh[value]:value;
}
export function rehearsalSlotSummary(locale:WaypointLocale,placed:number,total:number,divisions:number,days:number){
 return locale==="zh-Hans"?`已安排 ${placed.toLocaleString(locale)}/${total.toLocaleString(locale)} 场次，涵盖 ${divisions} 个组别、${days} 天。不影响正式比赛。`:
 `${placed.toLocaleString("en-GB")} of ${total.toLocaleString("en-GB")} court slots placed across ${divisions} divisions and ${days} ${days===1?"day":"days"}. Nothing goes live.`;
}
export function rehearsalDayOption(locale:WaypointLocale,date:string,count:number){
 const day=new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":"en-GB",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));
 return locale==="zh-Hans"?`${day} · ${count} 场次`:`${day} · ${count.toLocaleString("en-GB")} slot${count===1?"":"s"}`;
}
