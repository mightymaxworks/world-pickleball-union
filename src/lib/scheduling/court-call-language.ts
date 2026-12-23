import type {WaypointLocale} from "../waypoint/locale.ts";
const en={
  title:"Court announcements",rehearsalTitle:"Court announcements rehearsal",back:"Back to court board",rehearsalLink:"Try automatic announcements",
  fictional:"Fictional rehearsal only",rehearsalHelp:"Use headphones or a test speaker. Only fictional match codes are announced. No real tournament is changed.",
  privateTitle:"Ready-to-call review",privateHelp:"Read-only check of the published draw, venue time, player readiness, court conflicts and rest. Live PA playback is not enabled.",
  language:"Display language",voice:"Announcement language",english:"English",mandarin:"Simplified Chinese",both:"English, then Mandarin",sound:"Play audio",visual:"Visual only",
  start:"Start automatic rehearsal",pause:"Pause",paused:"Paused",running:"Automatic rehearsal running",reset:"Reset rehearsal",
  finish:"Finish fictional match on Court 1",advance:"Advance 10 minutes",clock:"Rehearsal clock",courtOne:"Court 1",courtTwo:"Court 2",playing:"In play",finished:"Finished",
  ready:"Ready to call",waiting:"Not ready to call",empty:"No matches are ready to call.",log:"Announcement history",noHistory:"No announcements yet.",spoken:"Audio completed (device)",visualOnly:"Visual only",interrupted:"Interrupted · review before retry",nowSpeaking:"Announcement in progress",repeat:"Replay test call",voiceMissing:"Selected speech voice is unavailable. The announcement is shown as text.",soundError:"Speech did not complete. Paused; review the device before resuming.",repeatNote:"Replay is intentional and available only while paused.",readyNext:"A ready fictional match is automatically announced when the rehearsal is running.",
  noLive:"Live audio is not available in this release. A server-controlled dispatch lease and delivery acknowledgement must be enabled before a real PA is used.",
  noAccess:"Event not available in this workspace.",refresh:"Refresh readiness",checking:"Checking readiness…",unavailable:"Readiness unavailable. No calls can be made.",status:"Status checked",notPublished:"Publish detailed fixtures before opening the review.",launch:"Complete Go Live before reviewing calls.",incomplete:"The booking coverage could not be verified. No calls are offered.",notDueDay:"No matches are due on the current venue day.",noSchedule:"Save the venue plan first.",
  "not-ready":"Lineup or check-in incomplete","not-published":"Not in the current published fixtures","not-due":"Scheduled start is still ahead","court-unavailable":"Court or venue time unavailable",conflict:"Player, referee, court or rest conflict","finish-unknown":"Previous finish time unknown","earlier-match":"Earlier booking must be resolved",
};
const zh:typeof en={
  title:"场地广播",rehearsalTitle:"场地广播演练",back:"返回场地看板",rehearsalLink:"体验自动广播",
  fictional:"仅限虚构演练",rehearsalHelp:"请使用耳机或测试扬声器。仅广播虚构比赛编号，不会更改任何真实赛事。",
  privateTitle:"待广播比赛检查",privateHelp:"只读检查已公布的对阵、场馆时间、球员就绪状态、场地冲突和休息时间。现场扩音广播尚未启用。",
  language:"显示语言",voice:"广播语言",english:"英语",mandarin:"简体中文",both:"先英语后普通话",sound:"播放语音",visual:"仅显示文字",
  start:"开始自动演练",pause:"暂停",paused:"已暂停",running:"自动演练进行中",reset:"重置演练",
  finish:"结束 1 号场地虚构比赛",advance:"推进 10 分钟",clock:"演练时钟",courtOne:"1 号场地",courtTwo:"2 号场地",playing:"比赛中",finished:"已结束",
  ready:"可以广播",waiting:"暂不能广播",empty:"暂无可以广播的比赛。",log:"广播记录",noHistory:"尚无广播记录。",spoken:"设备语音播放完成",visualOnly:"仅显示文字",interrupted:"已中断 · 请先检查再重播",nowSpeaking:"正在广播",repeat:"重播测试通知",voiceMissing:"所选语音不可用，通知将以文字显示。",soundError:"语音未播放完成。已暂停，请检查设备后继续。",repeatNote:"仅在暂停时可以手动重播测试通知。",readyNext:"自动演练运行时，就绪的虚构比赛将自动广播。",
  noLive:"此版本不支持实时语音广播。使用实际扩音系统前，必须启用服务器控制的派发权限和播放回执。",
  noAccess:"此工作台中没有该赛事。",refresh:"刷新检查",checking:"正在检查就绪状态…",unavailable:"无法检查就绪状态，不能广播。",status:"检查时间",notPublished:"请先公布详细赛程。",launch:"请先完成正式开赛确认。",incomplete:"无法确认完整的场地预订状态，暂不能广播。",notDueDay:"场馆当前比赛日没有待广播的比赛。",noSchedule:"请先保存场地计划。",
  "not-ready":"阵容或检录未完成","not-published":"不在当前已公布赛程内","not-due":"尚未到预约开赛时间","court-unavailable":"场地或可用时段不足",conflict:"球员、裁判、场地或休息时间冲突","finish-unknown":"上一场比赛结束时间未确认","earlier-match":"须先处理较早的比赛",
};
export function courtCallLabels(locale:WaypointLocale){return locale==="zh-Hans"?zh:en;}
