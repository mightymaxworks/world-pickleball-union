import {drillControl,type Drill,type Step} from "./championship-drill.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";
const controls:Record<Step,[string,string]>={
 register:["从演练护照报名","为同一名虚构选手报名单打和双打。双打需要等待搭档确认。"],
 partner:["确认双打搭档","以搭档身份接受待确认的双打邀请。"],
 waitlist:["处理退赛并递补","一名单打选手在签到前退赛，请让下一名符合条件的候补选手递补。"],
 captain:["提交合格阵容","提交团体名单前检查五场比赛的阵容。"],
 checkIn:["签到并锁定参赛名单","确认参赛选手已就绪，再安排比赛。"],
 courts:["生成赛事赛程","在两天内安排五个组别共同使用七块球场。"],
 overrun:["记录2号球场延误和5号球场关闭","2号球场延误15分钟，5号球场暂不可用。已开始的比赛保持原位。"],
 prepareDelay:["预览赛程调整","检查拟议的调整及其对其他组别选手的影响。此操作不会修改赛程。"],
 applyDelay:["应用到演练赛程","批准已审核的赛程。受影响的选手将看到更新后的开赛时间。"],
 poolScores:["模拟所有小组赛","记录各组别小组赛比分，确定晋级选手。"],
 reviewQualifiers:["审核更正后的小组赛比分","签字计分表与当前比分不一致。接受更正前，请比较晋级名单。"],
 lockDraw:["确认晋级并锁定淘汰赛","确认晋级名单并锁定淘汰赛；如已审核更正，现在应用。"],
 startKnockout:["开始首场淘汰赛","在收到迟到的更正申请前，开始相关淘汰赛。"],
 blockCorrection:["检查迟到的晋级更正","淘汰赛已经开始，第二次更正将改变签表。系统不得自动重新排签。"],
 scoreConflict:["模拟两名裁判同时提交比分","从同一版本提交两个不同结果，再重试已接受的比分。"],
 finish:["模拟剩余比赛","完成淘汰赛及团体对抗，不覆盖已接受的比分。"],
 verify:["核实比赛结果","发布前确认所有已进行比赛都有结果。"],
 publish:["发布演练结果","将已核实的演练版本发布到演练赛果、护照及临时排名。"],
 correct:["更正锦标赛决赛比分","审核混双决赛的更正比分。在重新发布前，公开结果应保持原样。"],
 republish:["核实并重新发布更正","以新版本替换之前的赛果、护照、排名和导出内容。不得重复计分。"],
 complete:["完成","查看锦标赛记录并导出演练结果。"]
};
const matchDay:Partial<typeof controls>={
 checkIn:["锁定演练参赛名单","为八名单打选手和八对双打组合签到。部分选手同时参加两个组别。"],
 courts:["生成两日赛程","两天内使用两块球场，避免选手比赛冲突。"],
 overrun:["开始比赛并记录15分钟延误","一场比赛正在延误。保持已开始的比赛在原位，检查需要调整的场次。"],
 correct:["更正双打决赛比分","决赛比分录入顺序错误。重新发布前，旧版结果应保持不变。"],
 complete:["完成","检查两组赛果和选手记录，然后导出演练结果和审核记录。"]
};
const terms:Record<string,string>={"Entries":"参赛报名","Courts":"球场赛程","Draw and scoring":"签表与比分","Results":"赛果","Player":"选手","Partner":"搭档","Captain":"队长","Organiser":"赛事管理员","Official":"裁判","Open singles":"公开单打","Open doubles":"公开双打","Mixed doubles":"混合双打","35+ doubles":"35岁以上双打","Club teams":"俱乐部团体赛","Final":"决赛","Semifinals":"半决赛","Quarterfinals":"四分之一决赛","Playoffs":"淘汰赛","Knockout":"淘汰赛","Grand final":"总决赛","Winners’ bracket":"胜者组","Losers’ bracket":"败者组","Final reset · if needed":"必要时进行加赛"};
export function rehearsalTerm(locale:WaypointLocale,value:string){return locale==="en"?value:terms[value]??value;}
export function rehearsalControl(locale:WaypointLocale,step:Step,drill:Drill){
 const base=drillControl(step,drill);if(locale==="en")return base;
 const [label,task]=(drill==="match-day"?matchDay[step]:undefined)??controls[step];
 return {...base,label,task,role:rehearsalTerm(locale,base.role),section:rehearsalTerm(locale,base.section)};
}
export function rehearsalLabel(locale:WaypointLocale,value:string){
 if(locale==="en")return value;
 let next=value;
 for(const [en,zh] of Object.entries(terms).sort((a,b)=>b[0].length-a[0].length))next=next.replaceAll(en,zh);
 next=next.replaceAll(/\b[A-Za-z]+ [A-Za-z]+ · (\d+)/g,"演练选手 $1").replaceAll(/\bTeam (\d+)/g,"队伍 $1").replaceAll(/\bCourt (\d+)/g,"$1 号球场").replaceAll(/\bLine (\d+)/g,"第 $1 场").replaceAll(/\bGroup ([A-Z0-9]+)/g,"$1 组").replaceAll(/\bRound of (\d+)/g,"$1 强赛").replaceAll(" vs "," 对阵 ");
 // All names here are generated fictional names, not user-authored identities.
 return next;
}
const logs:Record<string,string>={
 "Practice Passport entered the singles draw and opened a doubles invitation.":"演练护照已报名单打并发出双打邀请。",
 "Partner accepted. Doubles registration confirmed.":"搭档已接受邀请。双打报名已确认。",
 "Singles entry withdrawn. The next waitlisted player took the open place.":"单打选手已退赛，下一名候补选手递补。",
 "Ineligible men’s 35+ lineup refused. Eligible replacement accepted.":"不合格的男子35岁以上阵容已拒绝，合格替补已接受。",
 "Five eligible team lines accepted.":"五场团体比赛的合格阵容均已接受。",
 "Singles and doubles checked in. Entries locked.":"单打和双打已签到，参赛名单已锁定。",
 "120 fictional players checked in. Entries locked.":"120名虚构选手已签到，参赛名单已锁定。",
 "Recovery approved. In-play match stayed on its original court and start time.":"赛程调整已批准。已开始的比赛仍保持原球场及开赛时间。",
 "All pool matches scored. Qualifiers are ready for review.":"所有小组赛已计分，晋级名单等待审核。",
 "Before and after qualification lists compared. Correction has not been applied yet.":"已比较更正前后的晋级名单，更正尚未应用。",
 "Qualifiers confirmed and seeded knockout locked.":"晋级名单已确认，淘汰赛签表已锁定。",
 "Late pool correction blocked. The started knockout and its participants did not change.":"迟到的小组赛更正已阻止；已开打的淘汰赛及参赛者均未改变。",
 "First score saved, stale conflicting score blocked, identical retry ignored.":"首个比分已保存，过期的冲突比分被拒绝，重复提交已忽略。",
 "Both draws completed.":"两个组别的签表均已完成。",
 "All draws and team ties completed.":"所有组别及团体对抗均已完成。",
 "Both divisions verified by the rehearsal organiser.":"演练管理员已核实两个组别。",
 "All five divisions verified by the rehearsal organiser.":"演练管理员已核实全部五个组别。",
 "Edition 1 published to practice results and the practice Passport only.":"版本1仅发布到演练赛果和演练护照。",
 "Edition 1 published to the practice results, Passport and rankings.":"版本1已发布到演练赛果、护照及排名。",
 "Final corrected. Published edition 1 remains unchanged until approval.":"决赛已更正；批准前已发布的版本1保持不变。",
 "Edition 2 replaced edition 1 in practice results and the practice Passport.":"演练赛果及护照的版本2已替换版本1。",
 "Edition 2 replaced edition 1 across all practice outputs. No duplicate points.":"所有演练输出的版本2已替换版本1，没有重复积分。"
};
export function rehearsalLog(locale:WaypointLocale,value:string){
 if(locale==="en")return value;
 if(logs[value])return logs[value];
 let match=value.match(/^(\d+) slots scheduled across (two|seven) courts\.$/);
 if(match)return `已在${match[2]==="two"?"两":"七"}块球场安排${match[1]}个时段。`;
 match=value.match(/^Court (\d+) match is in play and running 15 minutes late\.( A Court 5 closure was reported\.)?$/);
 if(match)return `${match[1]}号球场比赛正在进行，延误15分钟。${match[2]?"已报告5号球场关闭。":""}`;
 match=value.match(/^(\d+) slot moves reviewed\. The original schedule still stands\.$/);
 if(match)return `已审核${match[1]}个拟调整时段。原赛程仍然有效。`;
 if(/^Started .+ in .+\.$/.test(value))return "相关淘汰赛已开始。";
 return "演练记录已更新。";
}
export function rehearsalError(locale:WaypointLocale,value:string){return locale==="en"?value:"当前步骤未能完成，请检查演练条件后重试。";}
