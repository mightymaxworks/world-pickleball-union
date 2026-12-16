import type { LiveProgress, Mode, PracticeProgress, View } from "./workspace.ts";

export type GuideDestination = {view:View; mode?:Mode; setup?:boolean};
export type GuideStep = {title:string; detail:string; action?:string; to?:GuideDestination};
type Input = {mode:Mode;view:View;hasDivisions:boolean;published:boolean;practiceReady:boolean;practice?:PracticeProgress;live?:LiveProgress};
const guide = (input:Input,title:string,detail:string,action?:string,to?:GuideDestination):GuideStep => {
  const view=input.view==="groups"?"draw":input.view;
  return to && (to.mode??input.mode)===input.mode && to.view===view ? {title,detail} : {title,detail,action,to};
};

export function workspaceGuide(input:Input):GuideStep {
  const g=(title:string,detail:string,action?:string,to?:GuideDestination)=>guide(input,title,detail,action,to);
  const v=input.view;
  if(input.mode==="prepare"){
    if(!input.hasDivisions)return g("Get the event ready","Set up the event details and add divisions using Event settings. Draft changes are not published automatically.");
    if(v==="home")return g("Set up each division’s entries","Choose Passport registration or an organiser roster for each division. Publishing the event page is separate from opening registration.","Open Players",{view:"entries"});
    if(v==="entries")return g("Choose how players enter","Use the entry method for each division. Check whether a player appearing in multiple divisions needs a Passport link.","Review the draw",{view:"draw"});
    if(v==="draw"||v==="groups")return g("Review the draw format","Check the format and how players advance before running the event.","Plan court time",{view:"courts"});
    if(v==="courts")return g("Set court and rest times","Court-plan edits save privately. Use Preview schedule on this screen to check your plan before match day.");
    return input.published?g("Find the official results","Prepare does not show official scores. Open Results in Live to see the real event.","Open Live results",{mode:"live",view:"results"}):
      g("Finish preparing the event","There are no real results yet. Use Rehearse to practise scoring without publishing anything.","Open Rehearse",{mode:"rehearse",view:"results"});
  }
  if(input.mode==="rehearse"){
    if(!input.practiceReady)return {title:"Set up a private rehearsal",detail:"Choose your entries and timing to begin. Nothing goes live.",action:"Set up rehearsal",to:{view:v,setup:true}};
    if(v==="results"&&input.practice&&!input.practice.scored)
      return input.practice.blockers?g("Check practice court conflicts","No practice matches are scored. Review the scheduling issues before trying a practice score.","Review court conflicts",{view:"courts"}):
        g("No practice matches scored yet","Enter a sample score to see how it appears here. Nothing is recorded in Live.","Open a practice match",{view:"home"});
    if(v==="results")return g("Review rehearsal results","These scores do not affect the real event or player records.","Back to rehearsal overview",{view:"home"});
    if(v==="courts")return g("Try a court disruption","Preview the effect of new times here. Rehearsal does not move any real match.");
    if(v==="entries")return g("Check practice entries","Use practice entries to check how the event runs, then review the draw.","Open rehearsal draw",{view:"draw"});
    if(v==="draw"||v==="groups")return g("Check the practice draw","Review pools or the bracket, then check court timings.","Open rehearsal courts",{view:"courts"});
    return g("Run a practice match day","Try timings and scoring without changing the live schedule or publishing results.","Open rehearsal courts",{view:"courts"});
  }
  if(!input.published)return g("Prepare the event first","Publish the event page and set up eligible divisions before using Live.","Open Prepare",{mode:"prepare",view:"home"});
  const live=input.live;
  if(v==="results")return g("Review before publishing","Score edits and published results are separate. Use Event closeout to review the whole event after division results are verified.");
  if(v==="courts")return g("Run the live courts","If a court runs late, preview the move and check who is affected before applying it. A match in play stays locked.");
  if(v==="draw"||v==="groups")return g("Check the live draw","Review the current division and its match list before assigning courts.","Open Courts",{view:"courts"});
  if(v==="entries")return g("Check in players","Review the confirmed roster for this division. Once it’s ready, open the draw.","Open Draw",{view:"draw"});
  if(!live)return g("Open the match-day workspace","Choose an eligible division to see its status. Use Players to review entries and check-in.","Open Players",{view:"entries"});
  if(live.correction)return g("Review a result correction","The last published result stays public until the correction is republished.","Review Results",{view:"results"});
  if(!live.matches)return g("Check in players and confirm the draw","This division doesn’t have a match list yet. Start by checking its confirmed entries.","Open Players",{view:"entries"});
  if(live.awaitingKnockout)return g("Review knockout qualifiers","Pool play is complete. Check who advances before locking the knockout draw.","Open Draw",{view:"draw"});
  if(live.published || (live.scored>0&&live.scored===live.matches))return g("Review scores and closeout","Results shows what is ready to verify or publish, and what’s still blocking event closeout.","Open Results",{view:"results"});
  if(live.scheduled<live.matches){
    const missing=live.matches-live.scheduled;
    return g("Assign courts",missing===1?"1 match needs a court and start time.":missing+" matches need courts and start times.","Open Courts",{view:"courts"});
  }
  return g("Run the live courts","See which matches are in play and what’s next. Scores and live schedule updates stay explicit.","Open Courts",{view:"courts"});
}
