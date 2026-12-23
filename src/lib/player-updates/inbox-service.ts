import {isEventId,isEventSlug,parseDraft} from "../events/model.ts";
import {withAcceptanceDisplayCopy,localizedDivisionName,localizedEventField} from "../events/display-copy.ts";
import {isFirstEndToEndAcceptanceEvent} from "../events/tournament-test-event.ts";
import {inboxRows} from "./inbox-source.ts";
import {isInboxKind,isNoticeId,type InboxFeed,type InboxNotice} from "./inbox-model.ts";
export async function readInbox(account:string):Promise<InboxFeed>{
 const notices:InboxNotice[]=[];
 for(const row of await inboxRows(account)){
  if(!isNoticeId(row.id)||!isInboxKind(row.kind)||!isEventSlug(row.slug)||!isEventId(row.division_id)||!Number.isFinite(Date.parse(String(row.occurred_at))))continue;
  const parsed=parseDraft(JSON.parse(String(row.published_json))?.programme);
  if(!parsed)throw Error("published event unavailable");
  const draft=withAcceptanceDisplayCopy(parsed,isFirstEndToEndAcceptanceEvent(String(row.event_id)));
  const division=draft.divisions.find(d=>d.id===row.division_id);
  if(!division)continue;
  notices.push({id:row.id,kind:row.kind,eventKey:row.slug,occurredAt:String(row.occurred_at),read:row.read===1,previous:row.previous===1,
   event:{en:localizedEventField(draft,"title","en"),"zh-Hans":localizedEventField(draft,"title","zh-Hans")},
   division:{en:localizedDivisionName(division.name,"en",draft.displayCopy,division.id),"zh-Hans":localizedDivisionName(division.name,"zh-Hans",draft.displayCopy,division.id)}});
 }
 return {version:1,notices,unread:notices.filter(n=>!n.read).length};
}
