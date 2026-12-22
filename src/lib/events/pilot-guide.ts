import {pilotGuideText,pilotOpenDetail,pilotScoreDetail} from "../waypoint/pilot-guide-messages.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";
import type { RegistrationStage } from "../entries/workspace.ts";

export type PilotMatchProgress={
  locked:boolean;total:number;missingCourts:number;missingScores:number;
  rehearsal:"pending"|"complete"|"unavailable";live:boolean;published:boolean;correction:boolean;signed:boolean;anotherDivisionBlocked?:boolean;awaitingKnockout?:boolean;
};
export type PilotGuideAction="setup"|"publish"|"entries"|"share"|"check-in"|"courts"|"draw"|"rehearse"|"live"|"matches"|"results";
type GuideStep={step:number;title:string;detail:string;action?:PilotGuideAction;label?:string};

export function pilotGuide(input:{published:boolean;issue?:string;registration?:RegistrationStage;registrationDetail?:string;
  deadline?:string;confirmed:number;progress?:PilotMatchProgress},locale:WaypointLocale="en"):GuideStep {
  const next=(step:number,title:string,detail:string,action?:PilotGuideAction,label?:string):GuideStep=>({step,title:pilotGuideText(locale,title),detail:pilotGuideText(locale,detail),action,label:label===undefined?undefined:pilotGuideText(locale,label)});
  if(!input.published)return input.issue?next(1,"Finish your draft",input.issue,"setup","Open event settings"):
    next(1,"Prepare your entries","Your draft is private. Prepare entries before opening registration; publish only when you are ready to share.","entries","Prepare entries");
  const stage=input.registration;
  if(!stage)return next(2,"Checking registration","We’re checking the saved state of this event.");
  if(stage==="unavailable")return next(2,"Review the division setup",input.registrationDetail??"This division isn’t ready for Passport entries.","setup","Open event settings");
  if(stage==="saved")return next(2,"Publish the latest event details","Entries are still closed. Publish the saved event changes before opening registration.","publish","Review & publish");
  if(stage==="ready")return next(2,"Open free registration","The page is live and registration settings are saved. Confirm opening so players can enter.","entries","Review opening");
  if(stage==="paused")return next(3,"Entries are paused","New entries are paused, but the deadline still applies. Resume entries if you’re ready to take more players.","entries","Manage entries");
  if(stage==="open")return next(3,"Invite players and wait for entries to close",
    pilotOpenDetail(locale,input.confirmed,input.deadline),"share","Share the event link");
  if(stage!=="closed")return next(2,"Set up free registration",input.registrationDetail??"Your page is live. Add an entry deadline and public organiser contact before players can enter.","entries","Set up registration");
  const p=input.progress;
  if(!p)return next(4,"Checking match-day progress","We’re checking your saved draw, courts and results.");
  if(p.signed)return next(8,"Tournament signed off","Your verified results are public and the signed receipt is ready.","results","View results and receipt");
  if(!p.locked)return next(4,"Check in players and lock the draw","Entries are closed. Mark the players who are present, save check-in, then lock the roster and generate the draw.","check-in","Open live check-in");
  if(p.missingCourts||!p.total)return next(4,"Schedule the matches","The roster is locked. Assign each match a court and start time before going live.","courts","Open live courts");
  if(p.rehearsal==="unavailable"&&!p.live)return next(5,"Check live readiness","The rehearsal status couldn’t be read here. Open Live to see what’s still needed.","live","Open Live readiness");
  if(p.rehearsal==="pending"&&!p.live)return next(5,"Rehearse your tournament","Review the practice draw and courts, and enter a practice score. Nothing you do in Rehearse changes the real event.","rehearse","Open Rehearse");
  if(!p.live)return next(5,"Review Go Live","The draw, courts and rehearsal are ready. Go Live allows match starts and scoring. It doesn’t start any match by itself.","live","Open Live readiness");
  if(p.missingScores)return next(6,"Run matches and verify scores",pilotScoreDetail(locale,p.missingScores,p.total),"matches","Open live matches");
  if(p.awaitingKnockout)return next(6,"Prepare the knockout bracket","Pool scores are in. Confirm who advances, lock the knockout bracket and schedule its matches.","draw","Open Live Draw");
  if(p.correction)return next(7,"Review and publish the correction","The previous results are still public. Review the corrected scores before publishing a new edition.","results","Open Live Results");
  if(!p.published)return next(7,"Publish verified results","All match results are recorded. Review them before you share the results with players.","results","Open Live Results");
  if(p.anotherDivisionBlocked)return next(8,"Finish the remaining divisions","This division’s results are public. Switch the guide to another division or check Event closeout to see what’s left.","results","Check Event closeout");
  return next(8,"Sign off the tournament","Verified results are public. Review Event closeout and sign off to create the receipt.","results","Open Event closeout");
}
