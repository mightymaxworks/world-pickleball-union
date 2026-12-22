// Fixed application copy only. Event/division names and unknown validation
// details are deliberately never passed through a machine translation layer.
import {formatWaypointDate,type WaypointLocale} from "./locale.ts";
const zh:Readonly<Record<string,string>>={
 "Finish your draft":"完成赛事草稿","Open event settings":"打开赛事设置",
 "Prepare your entries":"准备参赛名单","Your draft is private. Prepare entries before opening registration; publish only when you are ready to share.":"草稿尚未公开。开放报名之前先准备参赛名单；确认可以分享后再发布。","Prepare entries":"准备参赛名单",
 "Checking registration":"正在检查报名情况","We’re checking the saved state of this event.":"正在检查赛事已保存的状态。",
 "Review the division setup":"检查组别设置","This division isn’t ready for Passport entries.":"本组别尚未准备好使用球员护照报名。",
 "Publish the latest event details":"发布最新赛事详情","Entries are still closed. Publish the saved event changes before opening registration.":"报名尚未开放。请先发布已保存的赛事更改，再开放报名。","Review & publish":"审核并发布",
 "Open free registration":"开放免费报名","The page is live and registration settings are saved. Confirm opening so players can enter.":"赛事页面已公开，报名设置已保存。确认开放报名后，球员即可报名。","Review opening":"审核报名开放设置",
 "Entries are paused":"报名已暂停","New entries are paused, but the deadline still applies. Resume entries if you’re ready to take more players.":"新报名已暂停，但报名截止时间不变。准备好接受更多球员后，可以恢复报名。","Manage entries":"管理报名",
 "Invite players and wait for entries to close":"邀请球员并等待报名截止","Share the event link":"分享赛事链接",
 "Set up free registration":"设置免费报名","Your page is live. Add an entry deadline and public organiser contact before players can enter.":"赛事页面已公开。请设置报名截止时间和主办方公开联系方式，球员才能报名。","Set up registration":"设置报名",
 "Checking match-day progress":"正在检查比赛日进度","We’re checking your saved draw, courts and results.":"正在检查已保存的签表、场地安排和赛果。",
 "Tournament signed off":"赛事已完成签核","Your verified results are public and the signed receipt is ready.":"已核实的赛果已公开，签核凭证已就绪。","View results and receipt":"查看赛果和凭证",
 "Check in players and lock the draw":"球员签到并锁定签表","Entries are closed. Mark the players who are present, save check-in, then lock the roster and generate the draw.":"报名已截止。标记到场球员并保存签到，再锁定参赛名单并生成签表。","Open live check-in":"打开正式签到",
 "Schedule the matches":"安排比赛","The roster is locked. Assign each match a court and start time before going live.":"参赛名单已锁定。开始正式比赛前，为每场比赛分配场地和开始时间。","Open live courts":"打开正式场地看板",
 "Check live readiness":"检查比赛日准备情况","The rehearsal status couldn’t be read here. Open Live to see what’s still needed.":"暂时无法读取演练状态。打开比赛日工作台，查看尚需完成的事项。","Open Live readiness":"检查比赛日准备事项",
 "Rehearse your tournament":"演练赛事","Review the practice draw and courts, and enter a practice score. Nothing you do in Rehearse changes the real event.":"检查演练签表和场地安排，并录入一个练习比分。演练不会改变正式赛事。","Open Rehearse":"打开演练",
 "Review Go Live":"审核正式开赛","The draw, courts and rehearsal are ready. Go Live allows match starts and scoring. It doesn’t start any match by itself.":"签表、场地和演练已就绪。确认正式开赛后，可开始比赛和计分，但不会自动开始任何比赛。",
 "Run matches and verify scores":"进行比赛并核实比分","Open live matches":"打开正式比赛",
 "Prepare the knockout bracket":"准备淘汰赛签表","Pool scores are in. Confirm who advances, lock the knockout bracket and schedule its matches.":"小组赛比分已录入。确认晋级名单，锁定淘汰赛签表并安排比赛。","Open Live Draw":"打开正式签表",
 "Review and publish the correction":"审核并发布更正","The previous results are still public. Review the corrected scores before publishing a new edition.":"之前的赛果仍然公开。请在发布新版本之前审核更正后的比分。","Open Live Results":"打开正式赛果",
 "Publish verified results":"发布已核实的赛果","All match results are recorded. Review them before you share the results with players.":"所有比分已录入。请在向球员分享赛果之前完成审核。",
 "Finish the remaining divisions":"完成其他组别","This division’s results are public. Switch the guide to another division or check Event closeout to see what’s left.":"本组别赛果已公开。切换至其他组别，或在赛事收尾页面查看剩余事项。","Check Event closeout":"检查赛事收尾",
 "Sign off the tournament":"完成赛事签核","Verified results are public. Review Event closeout and sign off to create the receipt.":"已核实的赛果已公开。检查赛事收尾事项并签核，生成凭证。","Open Event closeout":"打开赛事收尾",
 "Show tournament guide":"显示赛事指南","Tournament guide":"赛事指南","Finish the event":"完成赛事","Next step":"下一步","Guide division":"指南组别",
 "Run the team division":"管理团体组别","Couldn’t check match-day progress":"无法检查比赛日进度","Use the team desk for the format, captains, lineups, courts and verified team results.":"在团体工作台管理赛制、队长、阵容、场地和已核实的赛果。","Refresh the guide or use the Live tools as usual. Your event hasn’t changed.":"刷新指南，或照常使用比赛日工具。赛事没有发生更改。",
 "Open team desk":"打开团体工作台","Refresh guide":"刷新指南","Open Players":"打开球员页面","See the full walkthrough":"查看完整流程",
 "Prepare privately; publish the page when ready":"私下准备，确认就绪后发布赛事页面","Set up and open entries":"设置并开放报名","Invite players":"邀请球员","Check in players, lock the draw and schedule courts":"球员签到、锁定签表并安排场地",
 "Rehearse and confirm Go Live":"演练并确认正式开赛","Sign off and download the receipt":"完成赛事签核并下载凭证","Hide guide for this visit":"本次访问隐藏指南",
 "Event details and divisions":"赛事详情与组别","Changes not yet saved":"更改尚未保存","Draft details saved":"赛事草稿已保存",
 "Set up venue courts":"设置场地","Court hours saved":"场地使用时段已保存","Add court names and hours":"添加场地名称与开放时段","Court hours not verified":"场地时段尚未核实",
 "Prepare teams":"准备参赛队伍","Review team rosters in the team desk":"在团体工作台核对队员名单","Entry setup or roster started":"报名设置或参赛名单已开始准备","Add players or prepare registration":"添加球员或准备报名","Entry setup not verified":"报名设置尚未核实",
 "Preview the draw":"预览签表","Check the competition format and matchups":"检查赛制与对阵安排","Open court board privately":"打开私密场地看板","Plan the courts and review match times":"规划场地并检查比赛时间","Practise without changing real scores":"练习操作，不会修改正式比分",
 "Event readiness":"赛事准备情况","Prepare your event privately":"私下准备赛事","Work through these steps in any order. Nothing here publishes your event or opens registration.":"可以按任意顺序进行以下步骤。这里的操作不会发布赛事或开放报名。","Suggested next step":"建议的下一步","Preparation steps":"准备步骤","Preview draw":"预览签表","Edit details":"编辑详情",
 "Ready to share?":"准备好分享了吗？","Review the public page before publishing. Registration and Go Live remain separate decisions.":"发布前审核公开赛事页面。开放报名与正式开赛仍是两项独立操作。",
 "Get your event ready":"做好赛事准备","Event details, venue and officials":"赛事详情、场地与裁判","Venue setup":"场地设置","Public page artwork":"公开页面图片","Officials":"裁判","Share the event":"分享赛事","Test event · Shared by link only. No official WPU ranking points.":"测试赛事 · 仅通过链接分享，不计入 WPU 官方排名积分。",
 "Learn how doubles and team events work":"了解双打和团体赛流程","Run free singles, doubles or mixed doubles in the same test event. Choose Round robin, Round Robin + Knockout, or Single elimination per singles or doubles division. Add one team division and choose its format in the team desk. Double elimination stays in Rehearse.":"可在同一测试赛事中举办免费单打、双打或混合双打。单打和双打组别可选择循环赛、循环赛加淘汰赛或单败淘汰赛。添加一个团体组别后，在团体工作台选择赛制。双败淘汰赛仅限演练。",
 "How to set up doubles":"如何设置双打赛事","Pick a doubles division, set the pair limit and decide who can enter.":"选择双打组别，设置参赛组合数量上限及参赛资格。","Publish the event page and open registration. A player invites a partner, and the partner confirms through WPU Passport before the pair is confirmed.":"发布赛事页面并开放报名。球员邀请搭档，搭档通过 WPU 球员护照确认后，组合才正式成立。","Check in complete pairs, lock the draw, and schedule courts. Watch for shared-player clashes if people play in multiple divisions.":"为完整组合签到，锁定签表并安排场地。关注多组别参赛球员的时间冲突。","Rehearse, run the matches, verify and publish results, and sign off.":"完成演练、进行比赛、核实并发布赛果，最后签核赛事。",
 "How to set up a team event":"如何设置团体赛事","Choose a team format and the matches that make up a team tie. Decide what happens if the tie is level.":"选择团体赛制及每轮团体对抗的单场比赛，并确定平局处理规则。","Add teams and captains. Set roster and lineup deadlines, select eligible players and reserves, and agree how substitutions are approved.":"添加队伍和队长，设置名单与阵容截止时间，选定符合资格的球员和替补，并确定换人审批规则。","Captains submit lineups in the separate Captain Desk. The organiser checks eligibility, approves substitutions, and locks the draw.":"队长在独立的队长工作台提交阵容。主办方检查参赛资格、审批换人并锁定签表。","Rehearse the ties and shared courts. Verify each tie result before publishing team standings and signing off.":"演练团体对抗及共享场地安排。在发布团体排名和完成签核前，核实每轮对抗的赛果。",
 // Exact validation messages produced by registrationStage / unavailableReason.
 "Set a future entry deadline.":"请设置未来的报名截止时间。","Add a valid public contact email.":"请添加有效的公开联系邮箱。","Set an entry fee of at least 0.50.":"报名费至少为 0.50。","Add cancellation terms for paid entries.":"请添加付费报名的取消条款。","Check the deadline, fee and contact details.":"请检查报名截止时间、费用及联系方式。","Entries must close on or before the event date.":"报名必须在赛事日期当天或之前截止。","Paid entries can’t open until card checkout is connected.":"连接银行卡支付之前，不能开放付费报名。",
 "Private individual player list. Online registration is not enabled.":"使用私密个人球员名单。尚未启用线上报名。","Online team registration isn’t available.":"暂不支持团体线上报名。","Online registration for ranking-gated divisions isn’t available.":"暂不支持有排名门槛的组别线上报名。","Online registration for starting-score handicaps isn’t available.":"暂不支持设有起始比分让分规则的组别线上报名。",
};
export function pilotGuideText(locale:WaypointLocale,text:string):string{
 return locale==="zh-Hans"&&Object.hasOwn(zh,text)?zh[text]:text;
}
export function pilotEntryDeadline(locale:WaypointLocale,seconds:number,timezone:string){
 return new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-Hans":"en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:timezone}).format(new Date(seconds*1000))+" ("+timezone+")";
}
export function pilotOpenDetail(locale:WaypointLocale,confirmed:number,deadline?:string){
 if(locale==="zh-Hans")return (deadline?"报名截止时间："+deadline+"。":"")+confirmed+" 名球员已确认参赛。报名截止后可锁定参赛名单。";
 return (deadline?"Entries close "+deadline+". ":"")+confirmed+(confirmed===1?" confirmed player.":" confirmed players.")+" The roster can be locked after the deadline.";
}
export function pilotScoreDetail(locale:WaypointLocale,missing:number,total:number){
 return locale==="zh-Hans"?total+" 场比赛中，还有 "+missing+" 场需要录入赛果。":missing+" of "+total+" match results still need to be recorded.";
}

export function pilotEventDate(locale:WaypointLocale,date:string,englishDisplay:string){
 return locale==="zh-Hans"?formatWaypointDate(date,locale)??englishDisplay:englishDisplay;
}
