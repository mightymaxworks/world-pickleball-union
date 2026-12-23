import type {WaypointLocale} from "../waypoint/locale.ts";
const en={
 title:"Venue announcement pilot",back:"Back to rehearsal",intro:"Use headphones or a test speaker. This is a persistent, fictional session for your organiser account. No real event is connected.",
 language:"Display language",voice:"Announcement language",english:"English",mandarin:"Mandarin",both:"English, then Mandarin",
 output:"Output",natural:"Natural AI speech",naturalUnavailable:"Natural Mandarin speech is being upgraded. Visual-only notifications are available in either display language. For natural speech, choose English.",visual:"Visual only",start:"Enable announcements",connect:"Connect this device",pause:"Pause announcements",reset:"Reset fictional session",
 ready:"Ready to call",log:"Delivery history",none:"Nothing to announce yet.",clock:"Fictional clock",finish:"Finish match on Court 1",advance:"Advance 10 minutes",
 occupied:"Court 1 in play",finished:"Court 1 finished",standby:"Paused",armed:"Enabled",connected:"This device is connected",disconnected:"This device is not connected",
 pending:"A device holds the announcement lease. Do not repeat.",preparing:"Preparing voice",playing:"Playing announcement",checking:"Checking session…",unavailable:"Pilot unavailable. Sign in as an organiser or try again after setup.",
 error:"The session changed or could not complete the request. Refresh before continuing.",voiceError:"Audio did not complete. Review the delivery before retrying.",unresolved:"Delivery uncertain. Was the announcement heard?",heard:"Confirm it was heard",retry:"Authorise one intentional retry",noReplay:"No automatic retry after interruption. Only an operator can authorise another attempt.",
 spoken:"Device playback completed",visualOnly:"Visual notification delivered",interrupted:"Delivery uncertain",retryApproved:"Operator approved retry",confirmed:"Operator confirmed heard",
 speaker:"A device playback receipt is not proof that the venue speakers were audible. Check your physical output.",
 noCalls:"Only fictional match codes are used; real tournament dispatch remains disabled.",waiting:"Waiting for court and player readiness",refresh:"Refresh",
};
const zh:typeof en={
 title:"场馆广播试运行",back:"返回演练",intro:"请使用耳机或测试扬声器。这是为您的赛事组织者账户保存的虚构演练，不连接任何真实赛事。",
 language:"显示语言",voice:"广播语言",english:"英语",mandarin:"普通话",both:"先英语后普通话",
 output:"输出方式",natural:"自然人工智能语音",naturalUnavailable:"普通话自然语音正在升级。英语与简体中文界面均支持文字通知。如需自然语音，请选择英语。",visual:"仅显示文字",start:"启用广播",connect:"连接此设备",pause:"暂停广播",reset:"重置虚构演练",
 ready:"可以广播",log:"广播回执",none:"暂无广播。",clock:"虚构演练时间",finish:"结束 1 号场地比赛",advance:"推进 10 分钟",
 occupied:"1 号场地比赛中",finished:"1 号场地比赛已结束",standby:"已暂停",armed:"已启用",connected:"此设备已连接",disconnected:"此设备未连接",
 pending:"已有设备取得广播权限，请勿重复广播。",preparing:"正在准备语音",playing:"正在播放广播",checking:"正在检查演练…",unavailable:"试运行暂不可用，请以赛事组织者身份登录或稍后再试。",
 error:"演练状态已更改或请求未完成，请刷新后继续。",voiceError:"语音未播放完成，请检查回执后再试。",unresolved:"无法确认广播是否成功。现场听到了吗？",heard:"确认已听到",retry:"授权重播一次",noReplay:"广播中断后不会自动重播，必须由操作人员授权。",
 spoken:"设备播放已完成",visualOnly:"文字通知已发送",interrupted:"无法确认播放结果",retryApproved:"操作人员已授权重播",confirmed:"操作人员已确认听到",
 speaker:"设备播放回执不代表场馆扬声器一定发出了声音，请检查实体音响。",
 noCalls:"仅使用虚构比赛编号，真实赛事广播尚未启用。",waiting:"等待场地和球员就绪",refresh:"刷新",
};
export const paLabels=(locale:WaypointLocale)=>locale==="zh-Hans"?zh:en;
