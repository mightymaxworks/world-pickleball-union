
import {creatorIssue} from "@/lib/waypoint/creator-messages";
import {useCourtLocale} from "./court-locale";
import DraftPreparation, {type DraftNavigation} from "./draft-preparation";
import { isManagedPilotEvent } from "@/lib/events/tournament-test-event";
import { divisionLiveAvailability } from "@/lib/tournaments/live-availability";
import { registrationStage } from "@/lib/entries/workspace";
import type { EventRecord } from "@/lib/events/model";
import { WorkspaceNext } from "../workspace-ui/workspace";
import { unavailableReason, type EntryWorkspace } from "./entries";

export default function EventLaunch({event,workspace,dirty,issues,liveOnly=false,onReview,onSetup,onEntries,onLive,onFormat,teamDesk,preparation,refresh,busy}:{
  preparation?:DraftNavigation;refresh?:string;busy?:boolean;teamDesk?:(id:string)=>void;event:EventRecord;workspace?:EntryWorkspace;dirty:boolean;issues:string[];liveOnly?:boolean;
  onReview:()=>void;onSetup:()=>void;onEntries:(id?:string)=>void;onLive:(id:string)=>void;onFormat:(id:string)=>void;
}) {
  const {t,locale}=useCourtLocale();
  const isPublic=event.publishedRevision!==null;
  const page={date:event.draft.date,timezone:event.draft.timezone,publishedCurrent:event.revision===event.publishedRevision&&!dirty,payments:workspace?.payments===true};
  const rows=event.draft.divisions.map(d=>{
    const registration=workspace?.registered.find(r=>r.divisionId===d.id);
    const status=registrationStage({live:registration,settings:workspace?.setups.find(s=>s.divisionId===d.id)?.settings,unavailable:unavailableReason(d),page});
    const live=workspace?.live?.find(x=>x.id===d.id);
    const availability=divisionLiveAvailability(d,{singlesLive:workspace?.singlesLive,standalone:isManagedPilotEvent(event.id),
      fee:registration?.fee.amount??workspace?.setups.find(s=>s.divisionId===d.id)?.settings.amount});
    const liveBlocker=availability.status!=="supported"?availability.reason:
      registration&&workspace?.live&&!live?"The saved registration doesn’t match what the Live desk supports. Review the published division setup.":
      !registration?"Set up Passport registration or add an organiser roster before going live.":undefined;
    return {division:d,registration,status,live,liveBlocker,availability};
  });
  const opening=rows.find(r=>r.availability.status!=="rehearsal-only"&&r.availability.fix!=="draw"&&r.status.stage==="ready");
  const setup=rows.find(r=>r.availability.status!=="rehearsal-only"&&r.availability.fix!=="draw"&&["new","incomplete","blocked","saved"].includes(r.status.stage));
  const actionable=opening??setup;
  const complete=rows.find(r=>r.live&&r.registration?.ended&&!r.live.published);
  const active=rows.find(r=>r.live&&r.registration);
  const registered=rows.find(r=>r.registration);
  const next=!isPublic?issues.length?{
    title:"Finish event setup",detail:issues[0],label:"Event settings",action:onSetup,
  }:{
    title:"Publish the event page",detail:"Review what players will see. Registration stays closed until you open it for a division.",label:"Review & publish",action:onReview,
  }:complete?{
    title:complete.live?.started?"Continue in Live":"Check in and lock the roster",detail:complete.division.name+" · "+t("Registration closed"),label:complete.live?.started?"Open live overview":"Open live check-in",action:()=>onLive(complete.division.id),
  }:actionable&&(opening||!active)?{
    title:actionable.status.stage==="ready"?"Open registration":"Get registration ready",
    detail:actionable.division.name+" · "+t(actionable.status.detail??actionable.status.label),
    label:actionable.status.stage==="ready"?"Review opening":"Review registration",action:()=>onEntries(actionable.division.id),
  }:active?{
    title:active.live?.published?"Results published":"Keep track of check-in",detail:active.division.name+" · "+t(active.live?.published?"Verified results are public.":"Lock the roster after the entry deadline."),
    label:active.live?.published?"View live overview":"Open live check-in",action:()=>onLive(active.division.id),
  }:{
    title:"Review registration",detail:registered?.liveBlocker??(rows.length?"Check each division’s setup and entry status below.":"This event doesn’t have any divisions."),
    label:rows.length?"Open Players":"Event settings",action:rows.length?()=>onEntries():onSetup,
  };
  if(!isPublic&&!liveOnly&&preparation)return <DraftPreparation event={event} workspace={workspace} issues={issues} dirty={dirty} refresh={refresh??""} busy={busy} navigation={preparation}/>;
  return <section className="es-event-launch" aria-label={liveOnly?t("Live readiness"):t("Event readiness")}>
    {liveOnly?<WorkspaceNext title={isPublic?t("Get a division ready for Live"):t("Publish the event page first")}
      detail={isPublic?t("No division can run in this desk yet. Check the reasons below."):t("Publishing the page and opening registration are separate steps.")}
      action={<button className="es-primary" type="button" onClick={isPublic?()=>onEntries():onReview}>{isPublic?t("Review registration"):t("Review & publish")}</button>}/>:
      <WorkspaceNext title={t(next.title)} detail={creatorIssue(locale,t(next.detail))} action={<button className="es-primary" type="button" onClick={next.action}>{t(next.label)}</button>}/>}
    {!!rows.length&&<ul className="es-launch-divisions" aria-label={t("Division readiness")}>{rows.map(({division,registration,status,live,liveBlocker,availability})=>(teamDesk&&division.kind==="team"?<li key={division.id}>
      <div><strong>{division.name}</strong><p>{t("Team desk available")}</p><p>{t("Manage rosters, captain check-in and team ties in Event Studio.")}</p></div>
      <button type="button" className="es-secondary" onClick={()=>teamDesk(division.id)}>{t("Open team desk")}</button>
    </li>:<li key={division.id}>
      <div><strong>{division.name}</strong><p>{t(status.label)}{registration?(locale==="zh-Hans"?" · 已确认 "+(registration.counts?.confirmed??0)+" 个":" · "+(registration.counts?.confirmed??0)+" confirmed"):""}</p>
        {liveBlocker&&<p>{availability.status==="rehearsal-only"&&<strong>{t("Rehearsal only ·")} </strong>}{t(liveBlocker)}</p>}
      </div>
      {live&&!liveOnly&&<button className="es-secondary" type="button" onClick={()=>onLive(division.id)}>{live.started?t("Open live overview"):t("Open live check-in")}</button>}
      {availability.fix==="draw"&&<button className="es-secondary" type="button" onClick={()=>onFormat(division.id)}>{t("Review division setup")}</button>}
      {(!live||liveOnly)&&availability.fix!=="draw"&&availability.status!=="rehearsal-only"&&status.stage!=="unavailable"&&<button className="es-secondary" type="button" onClick={()=>onEntries(division.id)}>
        {status.stage==="ready"?t("Review opening"):registration?t("Manage entries"):t("Review setup")}</button>}
    </li>))}</ul>}
  </section>;
}

