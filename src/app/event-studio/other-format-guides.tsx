"use client";
import {useStudioLocale} from "./studio-locale";
import {pilotGuideText} from "@/lib/waypoint/pilot-guide-messages";
export default function OtherFormatGuides(){
  const {locale}=useStudioLocale(),t=(text:string)=>pilotGuideText(locale,text);
  return <details lang={locale} className="es-pilot-steps es-connected-surface">
    <summary>{t("Learn how doubles and team events work")}</summary>
    <p>{t("Run free singles, doubles or mixed doubles in the same test event. Choose Round robin, Round Robin + Knockout, or Single elimination per singles or doubles division. Add one team division and choose its format in the team desk. Double elimination stays in Rehearse.")}</p>
    <details>
      <summary>{t("How to set up doubles")}</summary>
      <ol>
        <li>{t("Pick a doubles division, set the pair limit and decide who can enter.")}</li>
        <li>{t("Publish the event page and open registration. A player invites a partner, and the partner confirms through WPU Passport before the pair is confirmed.")}</li>
        <li>{t("Check in complete pairs, lock the draw, and schedule courts. Watch for shared-player clashes if people play in multiple divisions.")}</li>
        <li>{t("Rehearse, run the matches, verify and publish results, and sign off.")}</li>
      </ol>
    </details>
    <details>
      <summary>{t("How to set up a team event")}</summary>
      <ol>
        <li>{t("Choose a team format and the matches that make up a team tie. Decide what happens if the tie is level.")}</li>
        <li>{t("Add teams and captains. Set roster and lineup deadlines, select eligible players and reserves, and agree how substitutions are approved.")}</li>
        <li>{t("Captains submit lineups in the separate Captain Desk. The organiser checks eligibility, approves substitutions, and locks the draw.")}</li>
        <li>{t("Rehearse the ties and shared courts. Verify each tie result before publishing team standings and signing off.")}</li>
      </ol>
    </details>
  </details>;
}
