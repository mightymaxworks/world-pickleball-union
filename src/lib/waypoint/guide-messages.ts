// Presentation-only Simplified Chinese guide catalogue. These keys are stable
// workflow states, not translations of event names, data, or scoring enums.
export const guideChinese={
 prepareEmpty:["做好赛事准备","在赛事设置中填写赛事详情并添加组别。草稿更改不会自动发布。"],
 prepareHome:["设置各组别的报名方式","为各组别选择球员护照报名或主办方名单。发布赛事页面与开放报名是两个独立步骤。","打开球员页面"],
 prepareEntries:["选择球员报名方式","为每个组别选择报名方式。若球员参加多个组别，请确认是否需要关联球员护照。","查看签表"],
 prepareDraw:["查看赛制和签表","开赛前请检查赛制和晋级规则。","安排场地时间"],
 prepareCourts:["设置场地与休息时间","场地计划仅保存为私密草稿。比赛日前在本页预览赛程，检查安排。"],
 preparePublic:["查看正式赛果","准备模式不显示正式比分。请在比赛日模式打开赛果，查看实际赛事。","打开正式赛果"],
 preparePrivate:["完成赛事准备","目前还没有正式赛果。使用演练模式练习计分，不会发布任何内容。","打开演练"],
 practiceSetup:["设置私密演练","选择参赛名单和时间安排，开始演练。不会影响正式赛事。","设置演练"],
 practiceConflicts:["检查演练场地冲突","还没有录入演练比分。请先检查赛程冲突，再尝试计分。","查看场地冲突"],
 practiceEmpty:["尚未录入演练比分","输入示例比分，查看显示效果。不会计入正式赛事。","打开演练比赛"],
 practiceResults:["查看演练赛果","这些比分不会影响正式赛事或球员记录。","返回演练总览"],
 practiceCourts:["模拟场地安排变化","在此预览调整时间带来的影响。演练不会移动任何正式比赛。"],
 practiceEntries:["检查演练名单","用演练名单检查赛事流程，然后查看签表。","打开演练签表"],
 practiceDraw:["检查演练签表","查看小组赛或淘汰赛签表，然后检查场地时间。","打开演练场地"],
 practiceHome:["模拟比赛日","试验赛程和计分，不会修改正式赛程或发布赛果。","打开演练场地"],
 livePrivate:["请先准备赛事","发布赛事页面并设置符合条件的组别后，才能使用比赛日模式。","打开准备模式"],
 liveResults:["审核后再发布","修改比分和发布赛果是两个独立步骤。各组别赛果确认后，在赛事收尾页面审核整个赛事。"],
 liveCourts:["管理比赛场地","若比赛延误，请先预览调整并确认受影响的人员，再应用更改。进行中的比赛保持锁定。"],
 liveDraw:["检查正式签表","分配场地前，请查看当前组别及其比赛列表。","打开场地"],
 liveEntries:["球员签到","查看当前组别已确认的参赛名单。准备完毕后，打开签表。","打开签表"],
 liveNoDivision:["打开比赛日工作台","选择符合条件的组别以查看状态。在球员页面查看报名和签到情况。","打开球员页面"],
 liveCorrection:["审核赛果更正","上一次发布的赛果保持公开，直到更正后的赛果重新发布。","审核赛果"],
 liveNoMatches:["球员签到并确认签表","本组别还没有比赛列表。请先检查已确认的参赛名单。","打开球员页面"],
 liveKnockout:["审核淘汰赛晋级名单","小组赛已结束。锁定淘汰赛签表前，请确认晋级名单。","打开签表"],
 liveCloseout:["审核比分并收尾","在赛果页面查看哪些赛果可以确认或发布，以及哪些事项仍阻碍赛事收尾。","打开赛果"],
 liveAssign:["分配场地","", "打开场地"],
 liveHome:["管理比赛场地","查看进行中的比赛和接下来的赛程。比分及正式赛程更新均需明确操作。","打开场地"],
} as const;
export type GuideMessageKey=keyof typeof guideChinese;
export function chineseGuideMessage(key:GuideMessageKey,count?:number){
 const [title,detail,action]=guideChinese[key] as readonly [string,string,string?];
 return {title,detail:key==="liveAssign"?`${new Intl.NumberFormat("zh-Hans").format(count??0)} 场比赛需要分配场地和开始时间。`:detail,action};
}
