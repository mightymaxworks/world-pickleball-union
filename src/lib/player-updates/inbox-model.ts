import type {WaypointLocale} from "../waypoint/locale.ts";
import type {UpdateLabels} from "./model.ts";
export const inboxKinds=["invited","waitlisted","offered","ready","paying","confirmed","withdrawn","expired","schedule-changed","results","results-corrected"] as const;
export type InboxKind=typeof inboxKinds[number];
export const isInboxKind=(v:unknown):v is InboxKind=>typeof v==="string"&&(inboxKinds as readonly string[]).includes(v);
export const isNoticeId=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
export type InboxNotice={id:string;kind:InboxKind;event:UpdateLabels;division:UpdateLabels;eventKey:string;occurredAt:string;read:boolean;previous:boolean};
export type InboxFeed={version:1;notices:InboxNotice[];unread:number};
export const inboxCopy={
 en:{title:"Notification history",intro:"Recorded changes for participating pilot events. Check your current status above before acting on a message.",unread:"Unread",all:"All",filter:"Filter messages",events:"Event",allEvents:"All events",read:"Read",mark:"Mark as read",previous:"Earlier update",refresh:"Refresh messages",unavailable:"Notification history could not be checked. Refresh to try again.",empty:"No matching messages.",loading:"Checking messages…",
 kinds:{invited:"Partner confirmation pending",waitlisted:"Added to waitlist",offered:"Place offered",ready:"Entry status changed — check payment",paying:"Payment status updated",confirmed:"Entry confirmed",withdrawn:"Entry withdrawn",expired:"Entry hold expired","schedule-changed":"Schedule changed — check current schedule",results:"Results published","results-corrected":"Verified results updated"}},
 "zh-Hans":{title:"消息记录",intro:"显示已启用消息记录的测试赛事动态。请以上方最新状态为准，再决定下一步操作。",unread:"未读",all:"全部",filter:"筛选消息",events:"赛事",allEvents:"全部赛事",read:"已读",mark:"标为已读",previous:"较早消息",refresh:"刷新消息记录",unavailable:"暂时无法查看消息记录。请刷新重试。",empty:"暂无符合条件的消息。",loading:"正在查看消息记录…",
 kinds:{invited:"等待搭档确认",waitlisted:"已加入候补名单",offered:"已提供参赛名额",ready:"报名状态已更新，请查看付款",paying:"付款状态已更新",confirmed:"报名已确认",withdrawn:"已退出报名",expired:"报名保留期已过","schedule-changed":"赛程已变更，请查看最新赛程",results:"赛果已公布","results-corrected":"已核实的赛果有更新"}}
} as const satisfies Record<WaypointLocale,{kinds:Record<InboxKind,string>}&Record<string,unknown>>;
