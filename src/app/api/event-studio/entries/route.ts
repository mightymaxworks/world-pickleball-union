import { isManagedPilotEvent } from "@/lib/events/tournament-test-event";
import { approvedHostEvent } from "@/lib/events/host-onboarding";
import { controlBody, controlError, controlJson, isSameOrigin, signedInAccount } from "@/lib/control/http";
import { isEventId } from "@/lib/events/model";
import { MAX_DIVISIONS } from "@/lib/events/competition";
import { getEvent, getPublicEvent } from "@/lib/events/service";
import { singlesRunEnabled } from "@/lib/tournaments/entrant";
import {hasMixedRotationProgramme} from "@/lib/tournaments/rotation-division-publication";
import {reviewRotationPublication,changeRotationPublication,publicRotationResultIds} from "@/lib/tournaments/rotation-publication";
import { eventRunChoices, publicResultIds } from "@/lib/tournaments/service";
import { canImportExternalDivision, externalRosterReady, externalSinglesInUse, importExternalRoster, mixedEntryReady, organiserRosterEditingReady, organiserExternalRoster, editExternalRoster, lockedExternalDivisions, privateRosterReady, readExternalRoster } from "@/lib/entries/external-roster";
import { passportClaimsReady } from "@/lib/entries/passport-claims";
import { checkoutConfig } from "@/lib/entries/checkout";
import { canRegisterDivision, parseRegistrationInput, parseRegistrationSetup, type RegistrationSetupChange } from "@/lib/entries/model";
import { entriesReady, managePassportEntry, openRegistration, organiserEntryList, organiserRegistrations, organiserRegistrationSetup, registrationSetupReady, rehearsalRoster, resetUnusedRegistration, saveRegistrationSetups, setRegistrationPaused } from "@/lib/entries/service";
import { organiserPassportSearch } from "@/lib/entries/external-roster";

import {reviewRotationCourts,confirmRotationCourts,activateRotationCourts,reservedRotationDesk,changeReservedRotationMatch} from "@/lib/tournaments/rotation-court-service";
import {parseRotationScoreCommand} from "@/lib/tournaments/rotation-score-desk";
import {releaseUnstartedRotationAllocation} from "@/lib/tournaments/rotation-court-persistence";
import {reviewRotationPlan,confirmRotationPlan} from "@/lib/tournaments/rotation-draft-service";

export const dynamic="force-dynamic";
const unavailable=()=>controlError(503,"Registration is temporarily unavailable.");

async function organiser(eventId:unknown) {
  const account=await signedInAccount();
  if(!account)return controlError(401,"Sign in to Event Studio.");
  if(!isEventId(eventId))return controlError(400,"Choose an event.");
  if(!await entriesReady())return unavailable();
  const event=await getEvent(account,eventId);
  return event?{account,event}:controlError(404,"Event not available in your workspace.");
}
export async function GET(request:Request) {
  try{
    const q=new URL(request.url).searchParams;
    const user=await organiser(q.get("event"));if(user instanceof Response)return user;
    const {account,event}=user;
    if(q.get("view")==="rotation-publication"){
      const revision=Number(q.get("revision"));
      if(revision!==event.revision)return controlError(409,"The event changed. Reload the current event.");
      const division=q.get("division");
      return controlJson(await reviewRotationPublication(account,event.id,revision,isEventId(division)?division:undefined));
    }
    if(q.get("view")==="rotation-scoring"){
      const division=q.get("division"),revision=Number(q.get("revision"));
      if(!isEventId(division)||!Number.isSafeInteger(revision)||revision<1)return controlError(400,"Choose a saved division.");
      if(revision!==event.revision)return controlError(409,"The event changed. Reload the current division.");
      if(!event.draft.divisions.some(d=>d.id===division&&d.kind==="rotational-doubles"&&d.format===d.kind))return controlError(422,"Choose a rotational doubles division.");
      if(event.publishedRevision!==null&&!await hasMixedRotationProgramme(account,event.id,revision))return controlError(422,"This scoring desk is private only.");
      if(!await privateRosterReady()||!await externalRosterReady(event.id,true))return unavailable();
      const result=await reservedRotationDesk(account,event.id,division,revision);
      return result.status==="ready"||result.status==="unreserved"?controlJson(result):controlError(result.status==="conflict"?409:422,result.reason);
    }
    if(q.get("view")==="rotation-courts"){
      const division=q.get("division"),revision=Number(q.get("revision")),courts=q.getAll("court");
      if(!isEventId(division)||!Number.isSafeInteger(revision)||revision<1||courts.length>12||courts.some(id=>!id||id.length>48))return controlError(400,"Choose a saved division and venue courts.");
      if(revision!==event.revision)return controlError(409,"The event changed. Reload the saved rules and roster.");
      if(!event.draft.divisions.some(d=>d.id===division&&d.kind==="rotational-doubles"&&d.format===d.kind))return controlError(422,"Choose a rotational doubles division.");
      if(!await privateRosterReady()||!await externalRosterReady(event.id,true))return unavailable();
      const result=await reviewRotationCourts(account,event.id,division,revision,courts);
      return result.status==="conflict"?controlError(409,result.reason):controlJson(result);
    }
    if(q.get("view")==="rotation-preview"){
      const division=q.get("division"),revision=Number(q.get("revision"));
      if(!isEventId(division)||!Number.isSafeInteger(revision)||revision<1)return controlError(400,"Choose a saved division.");
      if(revision!==event.revision)return controlError(409,"The event changed. Reload the saved rules and roster.");
      if(!event.draft.divisions.some(d=>d.id===division&&d.kind==="rotational-doubles"&&d.format===d.kind))return controlError(422,"Choose a rotational doubles division.");
      if(!await privateRosterReady()||!await externalRosterReady(event.id,true))return unavailable();
      const result=await reviewRotationPlan(account,event.id,division,revision);
      return result.status==="ready"?controlJson(result):controlError(422,result.reason);
    }
    if(q.get("view")==="passport-search"){
      const division=q.get("division");
      if(!isEventId(division))return controlError(400,"Choose a division.");
      const result=await organiserPassportSearch(account,event,division,q.get("q")??"");
      return result.ok?controlJson(result):controlError(result.status,result.error);
    }
    if(q.get("view")==="rehearsal"){
      const roster=await rehearsalRoster(account,event.id);
      return roster?controlJson({roster,revision:event.revision}):controlError(422,"This roster exceeds the size supported in rehearsal.");
    }
    if(q.get("view")==="external-roster"){
      const division=q.get("division");
      if(!isEventId(division))return controlError(400,"Choose a division.");
      const result=await organiserExternalRoster(account,event,division);
      return result.ok?controlJson(result):controlError(result.status,result.error);
    }
    const [registered,setupReady]=await Promise.all([organiserRegistrations(account,event.id),registrationSetupReady()]);
    const division=q.get("division"), offset=q.get("offset")??"0";
    if(division!==null&&(!isEventId(division)||!registered.some(r=>r.divisionId===division)||!/^\d{1,5}$/.test(offset)))
      return controlError(400,"Choose a division with registration.");
    const cfg=checkoutConfig();
    const singlesLive=singlesRunEnabled(event.id)||await approvedHostEvent(event.id)||registered.some(r=>r.external&&r.kind==="singles")&&await externalSinglesInUse(event.id);
    const [setups,live,publicEvent,results]=await Promise.all([
      setupReady?organiserRegistrationSetup(account,event.id):[],
      event.publishedRevision!==null?eventRunChoices(account,event.id,singlesLive).catch(()=>null):null,
      event.publishedRevision!==null?getPublicEvent(event.slug).catch(()=>null):null,
      event.publishedRevision!==null?Promise.all([publicResultIds(event.slug),publicRotationResultIds(event.slug)]).then(ids=>[...new Set(ids.flat())]).catch(()=>[]):[],
    ]);
    const programme=publicEvent?.programme;
    const legacyImport=await externalRosterReady(event.id)&&await organiserRosterEditingReady();
    const rotationImport=event.draft.divisions.some(d=>d.kind==="rotational-doubles"&&d.format===d.kind)&&await privateRosterReady()&&await externalRosterReady(event.id,true)&&await organiserRosterEditingReady();
    const externalImport=legacyImport||rotationImport;
    const privateEnabled=externalImport&&await privateRosterReady();
    const privateRosters=privateEnabled?(await readExternalRoster(account,event.id)).filter(x=>!registered.some(r=>r.divisionId===x.divisionId)).map(x=>({id:x.divisionId,count:x.entries.length})):[];
    return controlJson({registered,setupReady,setups,externalImport,privateRosters,passportClaims:legacyImport&&await passportClaimsReady(),externalLocked:externalImport?await lockedExternalDivisions(event.id):[],externalDivisions:externalImport?event.draft.divisions.filter(d=>canImportExternalDivision(d,isManagedPilotEvent(event.id))&&(d.kind==="rotational-doubles"?rotationImport:legacyImport)).map(d=>d.id):[],
      live,singlesLive,share:programme?{title:programme.title,date:programme.date,venue:programme.venue,divisions:programme.divisions.map(d=>d.id),results}:null,
      payments:cfg?.host===event.organisation.id&&cfg?.origin===new URL(request.url).origin,
      divisions:event.draft.divisions.filter(d=>canRegisterDivision(d,isManagedPilotEvent(event.id))).map(d=>({id:d.id,name:d.name,kind:d.kind,entry:d.entry})),
      ...(division?{roster:await organiserEntryList(account,event.id,division,Number(offset))}:{})});
  }catch{return unavailable();}
}
export async function POST(request:Request) {
  if(!isSameOrigin(request))return controlError(403,"This request did not come from Event Studio.");
  try{
    const body=await controlBody(request,128000);
    if(!body)return controlError(400,"Choose a division.");
    const user=await organiser(body.event);if(user instanceof Response)return user;
    const {account,event}=user;
    if(body.action==="publish-rotation-results"||body.action==="withdraw-rotation-results"){
      if(body.eventRevision!==event.revision||typeof body.receipt!=="string"||!/^[a-f0-9]{64}$/.test(body.receipt))return controlError(409,"Review the current final results first.");
      const result=await changeRotationPublication(account,event.id,event.revision,body.receipt,body.action==="withdraw-rotation-results",isEventId(body.division)?body.division:undefined);
      return result.status==="conflict"?controlError(409,result.reason):controlJson(result);
    }
    if(body.action==="save-setup"||body.action==="save-setups"){
      if(!await registrationSetupReady())return unavailable();
      const batch=body.action==="save-setups";
      const input=batch?body.setups:[{divisionId:body.division,revision:body.setupRevision,settings:body.settings}];
      if(!Array.isArray(input)||!input.length||input.length>MAX_DIVISIONS)return controlError(422,"Select the divisions to configure.");
      const changes:RegistrationSetupChange[]=[], seen=new Set<string>();
      const eligible=new Map(event.draft.divisions.filter(d=>canRegisterDivision(d,isManagedPilotEvent(event.id))).map(d=>[d.id,d]));
      for(const item of input){
        if(!item||typeof item!=="object")return controlError(422,"Check the registration settings.");
        const {divisionId,revision}=item;
        const settings=parseRegistrationSetup(item.settings);
        if(!isEventId(divisionId)||seen.has(divisionId)||!settings||typeof revision!=="number"||!Number.isSafeInteger(revision)||revision<0)
          return controlError(422,"Check the selected divisions, fees, closing time and contact fields.");
        const division=eligible.get(divisionId);
        if(settings.testCutoff&&(!isManagedPilotEvent(event.id)||division?.entry.mode!=="ranking"||
          settings.testCutoff.track!==division.entry.track||settings.testCutoff.date!==division.entry.cutoffDate))
          return controlError(422,"Use the selected division’s ranking track and cutoff date with a test snapshot.");
        if(isManagedPilotEvent(event.id)&&settings.amount!==0)return controlError(422,"The organiser pilot supports free entries only.");
        if(!eligible.has(divisionId)||body.eventRevision!==event.revision)
          return controlError(409,"Save the latest division rules before updating registration settings.");
        seen.add(divisionId);changes.push({divisionId,revision,settings});
      }
      const setups=await saveRegistrationSetups(account,event.id,event.revision,changes);
      return setups?controlJson(batch?{setups}:{setup:setups[0]}):controlError(409,"A setup changed or registration is already open. No settings were saved. Refresh and try again.");
    }
    if(!isEventId(body.division))return controlError(400,"Choose a division.");
    if(body.action==="rotation-score"){
      const division=body.division,run=body.runRevision,allocation=body.allocationRevision;
      const command=parseRotationScoreCommand(body.command);
      if(body.eventRevision!==event.revision||typeof run!=="number"||!Number.isSafeInteger(run)||run<1||typeof allocation!=="number"||!Number.isSafeInteger(allocation)||allocation<1)
        return controlError(409,"Reload the current match before scoring.");
      if(!command)return controlError(422,"Enter valid scores or a correction reason.");
      if((event.publishedRevision!==null&&!await hasMixedRotationProgramme(account,event.id,event.revision))||!event.draft.divisions.some(d=>d.id===division&&d.kind==="rotational-doubles"&&d.format===d.kind))return controlError(422,"Choose an eligible rotational doubles division.");
      if(!await privateRosterReady()||!await externalRosterReady(event.id,true))return unavailable();
      const result=await changeReservedRotationMatch(account,event.id,division,event.revision,run,allocation,command);
      return result.status==="saved"?controlJson(result):controlError(result.status==="conflict"?409:422,result.reason);
    }
    if(body.action==="release-rotation-courts"){
      const division=body.division,rev=body.activeRevision;
      if(body.eventRevision!==event.revision||typeof rev!=="number"||!Number.isSafeInteger(rev)||rev<1)return controlError(409,"Reload the latest reservation before releasing courts.");
      if(!event.draft.divisions.some(d=>d.id===division&&d.kind==="rotational-doubles"&&d.format===d.kind))return controlError(422,"Choose a rotational doubles division.");
      const released=await releaseUnstartedRotationAllocation(account,event.id,division,event.revision,rev);
      return released?controlJson({status:"released",revision:released}):controlError(409,"The reservation changed or play has started. Reload before trying again.");
    }
    if(body.action==="confirm-rotation-courts"||body.action==="activate-rotation-courts"){
      const division=body.division,revision=body.eventRevision,expected=body.planRevision,receipt=body.receipt,courts=body.courtIds;
      if(typeof revision!=="number"||!Number.isSafeInteger(revision)||revision!==event.revision||
        typeof expected!=="number"||!Number.isSafeInteger(expected)||expected<0||typeof receipt!=="string"||!/^[a-f0-9]{64}$/.test(receipt)||
        !Array.isArray(courts)||!courts.length||courts.length>12||courts.some(id=>typeof id!=="string"||!/^[a-zA-Z0-9_-]{1,48}$/.test(id)))
        return controlError(409,"Review the latest court recommendation before saving.");
      if(!event.draft.divisions.some(d=>d.id===division&&d.kind==="rotational-doubles"&&d.format===d.kind))return controlError(422,"Choose a rotational doubles division.");
      if(!await privateRosterReady()||!await externalRosterReady(event.id,true))return unavailable();
      const result=body.action==="activate-rotation-courts"?await activateRotationCourts(account,event.id,division,revision,courts,expected,receipt):await confirmRotationCourts(account,event.id,division,revision,courts,receipt,expected);
      return result.status==="saved"||result.status==="active"?controlJson(result):controlError(result.status==="conflict"?409:422,result.reason);
    }
    if(body.action==="confirm-rotation"){
      const division=body.division,revision=body.eventRevision,expected=body.planRevision,receipt=body.receipt;
      if(typeof revision!=="number"||!Number.isSafeInteger(revision)||revision!==event.revision||
        typeof expected!=="number"||!Number.isSafeInteger(expected)||expected<0||typeof receipt!=="string"||!/^[a-f0-9]{64}$/.test(receipt))
        return controlError(409,"Review the latest rotation preview before saving.");
      if(!event.draft.divisions.some(d=>d.id===division&&d.kind==="rotational-doubles"&&d.format===d.kind))return controlError(422,"Choose a rotational doubles division.");
      if(!await privateRosterReady()||!await externalRosterReady(event.id,true))return unavailable();
      const result=await confirmRotationPlan(account,event.id,division,revision,expected,receipt);
      return result.status==="saved"?controlJson(result):controlError(result.status==="conflict"?409:422,result.reason);
    }
    if(body.action==="withdraw-entry"||body.action==="replace-partner"){
      if(!isEventId(body.entry)||typeof body.version!=="string"||!/^[a-f0-9]{64}$/.test(body.version))return controlError(422,"Refresh entries, then select a Passport entry again.");
      const result=await managePassportEntry(account,event.id,body.division,body.entry,body.action,body.version);
      return result.status===200?controlJson(result):controlError(result.status,result.error);
    }
    if(body.action==="save-external"||body.action==="remove-external"){
      const result=await editExternalRoster(account,event,body.division,body);
      return result.ok?controlJson(result):controlError(result.status,result.error);
    }
    if(body.action==="preview-external"||body.action==="import-external"){
      const result=await importExternalRoster(account,event,body.division,body.csv,body.receipt,body.action==="preview-external");
      return result.ok?controlJson(result):controlError(result.status,result.error);
    }
    if(body.action==="open"){
      const mixed=await mixedEntryReady();
      if((await organiserRegistrations(account,event.id)).some(r=>r.external&&(!mixed||r.divisionId===body.division))||
        await privateRosterReady()&&(await readExternalRoster(account,event.id,body.division)).length>0)
        return controlError(409,"This division uses organiser entries. Passport registration stays closed for this division.");
      if(!await registrationSetupReady())return unavailable();
      if(event.publishedRevision!==event.revision)return controlError(409,"Publish the current division rules before opening entries.");
      const setup=(await organiserRegistrationSetup(account,event.id)).find(s=>s.divisionId===body.division);
      if(!setup||setup.revision!==body.setupRevision)return controlError(409,"Save or refresh the registration settings before opening entries.");
      const input=parseRegistrationInput(setup.settings);
      if(!input)return controlError(422,"Add a future closing time and a valid contact email. Paid entry also needs a fee of at least 0.50 and cancellation terms.");
      if(isManagedPilotEvent(event.id)&&input.amount!==0)return controlError(422,"The organiser pilot supports free entries only.");
      const cfg=checkoutConfig();
      const state=await openRegistration(account,event.id,body.division,input,cfg?.origin===new URL(request.url).origin?cfg.host:null,setup.revision,setup.settings.testCutoff);
      if(state!=="ok")return controlError(422,state==="payments"?"Paid checkout is not enabled for this organisation.":
        state==="cutoff"?"Save a test ranking snapshot for this division’s track and cutoff date before opening entries.":state==="closing"?"Entries must close on or before the event date.":state==="conflict"?"The settings or event changed, or registration is already open. Refresh before trying again.":
        "This division is outside the singles and standard doubles pilot.");
    }else if(body.action==="pause"||body.action==="resume"){
      if(!await setRegistrationPaused(account,event.id,body.division,body.action==="pause"))
        return controlError(404,"Registration not found in your workspace.");
    }else if(body.action==="reset"){
      if(!await resetUnusedRegistration(account,event.id,body.division))
        return controlError(409,"Pause entries first. Only a registration without entry history can be reset.");
    }else return controlError(400,"Invalid registration action.");
    return controlJson({registered:await organiserRegistrations(account,event.id)});
  }catch{return unavailable();}
}


