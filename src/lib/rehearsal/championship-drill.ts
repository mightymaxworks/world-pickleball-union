import {division,playerName,type Fixture} from "./fixture.ts";
import {eligibleStandings,playersOnLine,type Result} from "./draw.ts";
import {absolute,clock,scanConflicts,type Slot} from "./schedule.ts";
import {createRehearsal,projection,replaceSettings,resultsFor,runAll,scoreRehearsalMatch,startRehearsalMatch,type Rehearsal} from "./session.ts";
import {lineupIssues,manshiRules,newFixture,suggestLineup,type Player} from "../team-events/fixture.ts";
import {publicRun,type Match,type RunState,type PublicPool,type Outcome} from "../tournaments/round-robin.ts";
import {calculateProvisionalAwards,verifiedPlacements} from "../tournaments/sporting-record.ts";
import {startRecoveryIssue,type CourtBooking} from "../scheduling/shared-courts.ts";

export type Mode="clean"|"disrupted";
export type Drill="championship"|"match-day";
export type Step="register"|"partner"|"waitlist"|"captain"|"checkIn"|"courts"|"overrun"|"prepareDelay"|"applyDelay"|
  "poolScores"|"reviewQualifiers"|"lockDraw"|"startKnockout"|"blockCorrection"|"scoreConflict"|"finish"|"verify"|"publish"|"correct"|"republish"|"complete";
type Role="Player"|"Partner"|"Captain"|"Organiser"|"Official";
export type Command={type:Exclude<Step,"complete">};
export type Revision={number:number;winners:{division:string;name:string}[];awards:{entry:string;player:string;points:number;place:number}[];records?:{division:string;player:string;place:number}[]};
type Move={id:string;label:string;before:Slot;after:Slot};
type DelayPlan={lab:Rehearsal;moves:Move[];played:Slot;closedCourt?:number;restCheck:string;player:{name:string;move:Move};streamMove?:Move};
type QualifierReview={lab:Rehearsal;match:string;before:string[];after:string[]};
const people=(n:number,count:number)=>Array.from({length:count},(_,i)=>i+n);
const substituteId=121;
const courtName=(id:number)=>"Court "+id;

export const controls:Record<Step,{label:string;task:string;role:Role;section:string}>={
 register:{label:"Register from practice Passport",task:"Enter the same fictional player in singles and doubles. The doubles entry waits for their partner.",role:"Player",section:"Entries"},
 partner:{label:"Confirm doubles partnership",task:"Accept the pending doubles invitation as the partner.",role:"Partner",section:"Entries"},
 waitlist:{label:"Process withdrawal and promote next entry",task:"A singles player withdrew before check-in. Give the opening to the next eligible player.",role:"Organiser",section:"Entries"},
 captain:{label:"Submit eligible lineup",task:"Review the five lines before submitting the team sheet.",role:"Captain",section:"Entries"},
 checkIn:{label:"Check in field and lock entries",task:"Confirm the field is ready before you schedule matches.",role:"Organiser",section:"Entries"},
 courts:{label:"Generate championship schedule",task:"Schedule all five divisions across seven shared courts and two days.",role:"Organiser",section:"Courts"},
 overrun:{label:"Log Court 2 overrun and Court 5 closure",task:"Court 2 is running 15 minutes late. Court 5 becomes unavailable. Keep the match already in play in place.",role:"Official",section:"Courts"},
 prepareDelay:{label:"Preview court recovery",task:"Check the proposed moves and see how the delay affects players in other divisions. This does not change the schedule.",role:"Organiser",section:"Courts"},
 applyDelay:{label:"Apply to rehearsal schedule",task:"Approve the reviewed schedule. The affected player should now see their revised start time.",role:"Organiser",section:"Courts"},
 poolScores:{label:"Simulate all pool matches",task:"Record the pool scores across the championship and work out who advances.",role:"Official",section:"Draw and scoring"},
 reviewQualifiers:{label:"Review corrected pool score",task:"A signed scorecard disagrees with the recorded result. Compare the qualifiers before accepting it.",role:"Official",section:"Draw and scoring"},
 lockDraw:{label:"Lock qualifiers and seed knockout",task:"Confirm the qualifying field and lock the draw. If a correction was reviewed, apply it now.",role:"Organiser",section:"Draw and scoring"},
 startKnockout:{label:"Start first knockout match",task:"Put the affected knockout match in play before the late correction arrives.",role:"Official",section:"Draw and scoring"},
 blockCorrection:{label:"Check late qualification correction",task:"A second correction would alter the draw after knockout play has started. It must not silently redraw.",role:"Organiser",section:"Draw and scoring"},
 scoreConflict:{label:"Run two-official score conflict",task:"Replay two submissions from the same revision, followed by a retry of the accepted score.",role:"Official",section:"Draw and scoring"},
 finish:{label:"Simulate remaining matches",task:"Finish the knockout rounds and team ties without replacing any accepted score.",role:"Official",section:"Draw and scoring"},
 verify:{label:"Verify results",task:"Check that all played matches are accounted for before publishing.",role:"Organiser",section:"Results"},
 publish:{label:"Publish practice results",task:"Send the verified rehearsal edition to the practice results, Passport, and provisional rankings.",role:"Organiser",section:"Results"},
 correct:{label:"Correct championship final score",task:"Review a corrected mixed doubles final score. The published result should stay as it is until you republish.",role:"Official",section:"Results"},
 republish:{label:"Verify and republish correction",task:"Replace the earlier edition in results, Passport, rankings and export. Never award points twice.",role:"Organiser",section:"Results"},
 complete:{label:"Complete",task:"Review the championship record and export the practice results.",role:"Organiser",section:"Results"},
};

function captainFixture(){
  const side=(offset:number,name:string)=>({name,players:people(offset+1,10).map((id,i):Player=>({
    id,name:playerName(id),age:i%5<3?40:25,gender:i<5?"men":"women",
  }))});
  return (index:number)=>newFixture({...manshiRules(),maxAppearances:1},{a:side(index*10,"Team "+(index+1)),b:side(0,"Practice opponent")});
}

export function championshipFixture(promoted=false):Fixture{
  const side=captainFixture();
  const squads=Array.from({length:6},(_,i)=>{
    const fixture=side(i),lineup=suggestLineup(fixture,"a");
    if(!lineup)throw new Error("Practice lineup unavailable.");
    return fixture.rules.slots.flatMap(slot=>lineup[slot.id]);
  });
  const mixed=people(61,24).flatMap((id,i)=>[id,85+i]);
  return {name:"Hive Championship rehearsal",participants:120,days:["2027-05-08","2027-05-09"],
    courts:people(1,7).map(id=>({id,name:courtName(id),venue:"Hive"})),notes:["Court 1 carries the practice livestream."],
    settings:{courtCount:7,opening:480,closing:1260,minutes:20,rest:15,blocks:[]},
    divisions:[
      division({id:"singles",name:"Open singles",size:40,format:"pools",unit:"singles",poolSize:4,people:[...people(1,39),promoted?substituteId:40]}),
      division({id:"doubles",name:"Open doubles",size:24,format:"pools",unit:"doubles",poolSize:4,people:people(1,48)}),
      division({id:"mixed",name:"Mixed doubles",size:24,format:"pools",unit:"doubles",poolSize:4,people:mixed}),
      division({id:"senior",name:"35+ doubles",size:16,format:"pools",unit:"doubles",poolSize:4,people:people(89,32)}),
      {...division({id:"teams",name:"Club teams",size:6,format:"pools",unit:"teams",poolSize:3,people:squads.flatMap(p=>p.slice(0,8))}),teamLines:5 as const},
    ].map(d=>{
      if(d.id!=="teams")return d;
      const entries=d.entries.map((e,i)=>({...e,players:squads[i]}));
      return {...d,entries,groups:d.groups.map(g=>g.map(e=>entries[e.seed-1]))};
    }),
  };
}

export function matchDayFixture():Fixture{
  return {name:"Match Day Test Cup",participants:16,days:["2027-05-08","2027-05-09"],
    courts:people(1,2).map(id=>({id,name:courtName(id),venue:"Practice courts"})),notes:[],
    settings:{courtCount:2,opening:480,closing:1080,minutes:15,rest:10,blocks:[],
      windows:people(1,2).flatMap(court=>[{court,day:0,start:480,end:725},{court,day:1,start:480,end:1080}])},
    divisions:[
      division({id:"singles",name:"Open singles",size:8,format:"pools",unit:"singles",poolSize:4,people:people(1,8)}),
      division({id:"doubles",name:"Open doubles",size:8,format:"pools",unit:"doubles",poolSize:4,people:people(1,8).flatMap(id=>[id,id+8])}),
    ],
  };
}

const matchDayControls:Partial<typeof controls>={
  checkIn:{label:"Lock practice entries",task:"Check in eight singles entrants and eight doubles pairs. Some players are entered in both divisions.",role:"Organiser",section:"Entries"},
  courts:{label:"Generate two-day schedule",task:"Use both courts across the two days without double-booking players.",role:"Organiser",section:"Courts"},
  overrun:{label:"Start a match and log a 15-minute overrun",task:"A match is running late. Keep the match already in play in place and check what needs to move.",role:"Organiser",section:"Courts"},
  correct:{label:"Correct the doubles final",task:"The final score was entered the wrong way round. Check that the earlier published record stays unchanged until you republish.",role:"Official",section:"Results"},
  complete:{label:"Complete",task:"Check both divisions and the player records, then export the practice results and audit.",role:"Organiser",section:"Results"},
};

export const drillControl=(step:Step,drill:Drill)=>drill==="match-day"?matchDayControls[step]??controls[step]:controls[step];

export type Championship={drill:Drill;mode:Mode;step:Step;log:string[];promoted:boolean;pending:boolean;lab?:Rehearsal;
  incident?:{match:string;slot:Slot};delay?:DelayPlan;qualifiers?:QualifierReview;knockout?:string;
  scoring?:{accepted:Outcome;staleWasBlocked:boolean;retryWasIgnored:boolean};published?:Revision;pendingCorrection?:boolean};
const initial=(mode:Mode,drill:Drill="championship"):Championship=>({drill,mode,step:drill==="match-day"?"checkIn":"register",log:[],promoted:false,pending:false});
export const beginChampionship=initial;
const fail=(error:string)=>({error});
const done=(s:Championship,step:Step,message:string,patch:Partial<Championship>={})=>({value:{...s,...patch,step,log:[...s.log,message]}});
const later=(s:Championship,a:Step,b:Step)=>s.mode==="disrupted"?a:b;
const scoreFor=(winnerB:boolean):Outcome=>winnerB?{kind:"score",a:6,b:11}:{kind:"score",a:11,b:6};
function errorInSchedule(lab:Rehearsal){
  return lab.schedule.unplaced.length||scanConflicts(lab.draw,lab.schedule,projection(lab),lab.settings.rest).length;
}
function title(lab:Rehearsal,slot:Slot,results:Map<string,Result>){
  const g=lab.draw.byId.get(slot.game)!,result=results.get(slot.game);
  return lab.draw.divisions.find(d=>d.id===g.division)!.name+" · "+(result?result.a.name+" vs "+result.b.name:g.stage)
    +(g.team?" · Line "+(slot.line+1):"");
}

function prepareRecovery(lab:Rehearsal,incident:{match:string;slot:Slot},drill:Drill):DelayPlan|null{
  const active=incident.slot,closedCourt=drill==="championship"?5:undefined;
  const revised=replaceSettings(lab,{...lab.settings,
    extraMinutes:{...lab.settings.extraMinutes,[active.id]:15},
    blocks:closedCourt?[...lab.settings.blocks,{day:active.day,court:closedCourt,start:active.start,end:lab.settings.closing,name:"Court closure"}]:lab.settings.blocks});
  const held=revised.schedule.slots.get(active.id);
  if(errorInSchedule(revised)||!held||held.start!==active.start||held.court!==active.court||held.minutes!==active.minutes+15)return null;
  const projected=projection(lab);
  const moves=[...lab.schedule.slots.values()].flatMap(before=>{
    const after=revised.schedule.slots.get(before.id)!;
    return before.day!==after.day||before.court!==after.court||before.start!==after.start?[{id:before.id,label:title(lab,before,projected),before,after}]:[];
  });
  if(!moves.length)return null;
  const r=projected.get(active.game)!;
  const participants=[...r.a.players,...r.b.players].filter(id=>lab.draw.divisions.filter(d=>d.entries.some(e=>e.players.includes(id))).length>1);
  if(!participants.length)return null;
  const localFinish=Date.parse(lab.fixture.days[active.day]+"T00:00:00Z")+(held.start+held.minutes)*60000;
  const booking: CourtBooking={id:active.game,division:"overrun",date:lab.fixture.days[active.day],court:courtName(active.court),start:active.start,
    minutes:held.minutes,rest:lab.settings.rest,players:participants.map(String),status:"complete",finishedAt:new Date(localFinish).toISOString()};
  const revisedResults=projection(revised);
  const affected=moves.flatMap(move=>{
    const g=lab.draw.byId.get(move.before.game)!;
    const result=revisedResults.get(g.id);
    if(!result||(drill==="championship"&&g.division===lab.draw.byId.get(active.game)?.division))return [];
    const lineup=[...playersOnLine(result.a,move.after.line,g.team),...playersOnLine(result.b,move.after.line,g.team)];
    const id=participants.find(p=>lineup.includes(p));
    return id?[{id,move,g,lineup}]:[];
  }).sort((a,b)=>absolute(a.move.after)-absolute(b.move.after))[0];
  if(!affected)return null;
  const slot=affected.move.after;
  const target:CourtBooking={id:affected.g.id,division:affected.g.division,date:lab.fixture.days[slot.day],court:courtName(slot.court),
    start:slot.start,minutes:slot.minutes,rest:lab.settings.rest,players:affected.lineup.map(String),status:"scheduled"};
  const result=startRecoveryIssue(target,[booking],new Date(localFinish+5*60000).toISOString());
  return result?{lab:revised,moves,played:held,closedCourt,streamMove:closedCourt?(moves.find(m=>m.before.court===1&&m.after.court!==1)??moves.find(m=>m.before.court!==1&&m.after.court===1)):undefined,player:{name:playerName(affected.id),move:affected.move},
    restCheck:playerName(affected.id)+" could not start another match five minutes after finishing. The rehearsal requires "+lab.settings.rest+" minutes of rest."}:null;
}

function qualifierRows(lab:Rehearsal,group:string,results=resultsFor(lab)){
  const g=lab.draw.groupById.get(group)!;
  return eligibleStandings(g,results).slice(0,g.qualify).map(r=>r.entry.id);
}
function reviewQualifiers(lab:Rehearsal):QualifierReview|null{
  const played=resultsFor(lab);
  for(const g of lab.draw.games){
    if(!g.group||g.team||g.division==="mixed")continue;
    const previous=played.get(g.id);if(!previous)continue;
    const update=scoreRehearsalMatch(lab,g.id,scoreFor(previous.winner.id===previous.a.id),"Signed practice scorecard");
    if("error" in update)continue;
    const before=qualifierRows(lab,g.group,played),after=qualifierRows(update.state,g.group);
    if(before.every(id=>after.includes(id)))continue;
    const updated=replaceSettings(update.state,update.state.settings);
    if(errorInSchedule(updated))continue;
    const labels=(ids:string[])=>ids.map(id=>lab.draw.entries.get(id)!.name);
    return {lab:updated,match:g.id,before:labels(before),after:labels(after)};
  }
  return null;
}

export function practicePublication(lab:Rehearsal,number:number,drill:Drill="championship"):Revision{
  const played=resultsFor(lab),winners:Revision["winners"]=[],awards:Revision["awards"]=[],records:NonNullable<Revision["records"]>=[];
  for(const division of lab.draw.divisions){
    const games=lab.draw.games.filter(g=>g.division===division.id);
    const final=played.get(games.at(-1)!.id);
    if(!final||games.some(g=>!played.has(g.id)))throw new Error("Every match needs a result before publication.");
    winners.push({division:division.name,name:final.winner.name});
    if(drill==="championship"&&division.id!=="mixed")continue;
    const index=new Map(division.entries.map((e,i)=>[e.id,i]));
    const pairs=division.entries.map(e=>({id:e.id,label:e.name}));
    const groups=lab.draw.groups.filter(g=>g.division===division.id);
    const pools:PublicPool[]=groups.map(g=>({name:g.name,advances:g.qualify,rows:eligibleStandings(g,played).map(({entry,...line})=>({...line,pair:index.get(entry.id)!}))}));
    const matches:Match[]=games.map(g=>{
      const p=played.get(g.id)!;
      return {id:g.id,round:g.round,a:index.get(p.a.id)!,b:index.get(p.b.id)!,stage:g.group?undefined:"knockout",outcome:{kind:"score",a:p.scores[0][0],b:p.scores[0][1]}};
    });
    const seatCount=2**Math.ceil(Math.log2(groups.reduce((n,g)=>n+g.qualify,0)));
    // Only bracket size and played results are used by the practice award calculator.
    const bracket={seats:Array.from({length:seatCount},()=>null),entries:{}};
    const run:RunState={matches,pairs,checkedIn:[],standaloneKnockout:bracket};
    const verified=publicRun(run,pools),edition=drill==="championship"?calculateProvisionalAwards(verified,{tier:"T3",discipline:"mixed-doubles",season:2027}):undefined;
    for(const [i,place] of verifiedPlacements(verified)){
      const entry=division.entries[i],points=edition?.awards[i]?.points??0;
      for(const player of entry.players){
        if(drill==="match-day")records.push({division:division.name,player:playerName(player),place:place.place});
        else awards.push({entry:entry.id,player:playerName(player),points,place:place.place});
      }
    }
  }
  return {number,winners,awards,...(drill==="match-day"?{records}:{})};
}

type ScoreState={revision:number;outcome?:Outcome};
function submitScore(state:ScoreState,revision:number,outcome:Outcome){
  if(JSON.stringify(state.outcome)===JSON.stringify(outcome))return {state,kind:"retry" as const};
  if(revision!==state.revision)return {state,kind:"stale" as const};
  return {state:{revision:revision+1,outcome},kind:"accepted" as const};
}

export function commandChampionship(s:Championship,cmd:Command):{value:Championship}|{error:string}{
  if(cmd.type!==s.step)return fail("Finish the current task first.");
  const lab=s.lab!,matchDay=s.drill==="match-day";
  switch(cmd.type){
    case "register":return done(s,"partner","Practice Passport entered the singles draw and opened a doubles invitation.",{pending:true});
    case "partner":return done(s,later(s,"waitlist","captain"),"Partner accepted. Doubles registration confirmed.",{pending:false});
    case "waitlist":return done(s,"captain","Singles entry withdrawn. The next waitlisted player took the open place.",{promoted:true});
    case "captain":{
      const model=captainFixture()(0),valid=suggestLineup(model,"a")!;
      const invalid={...valid,m1:[...valid.m3]};
      if(!lineupIssues(model,"a",invalid).length||lineupIssues(model,"a",valid).length)return fail("Lineup validation did not pass.");
      return done(s,"checkIn",s.mode==="disrupted"?"Ineligible men’s 35+ lineup refused. Eligible replacement accepted.":"Five eligible team lines accepted.");
    }
    case "checkIn":return s.pending?fail("The doubles partner has not accepted."):done(s,"courts",(matchDay?"Singles and doubles checked in. Entries locked.":"120 fictional players checked in. Entries locked."));
    case "courts":{
      const scheduled=createRehearsal(matchDay?matchDayFixture():championshipFixture(s.promoted));
      if(errorInSchedule(scheduled))return fail("The original fixture did not produce a conflict-free schedule.");
      return done(s,later(s,"overrun","poolScores"),scheduled.schedule.slots.size+" slots scheduled across "+(matchDay?"two":"seven")+" courts.",{lab:scheduled});
    }
    case "overrun":{
      const results=projection(lab);
      const slots=[...lab.schedule.slots.values()].filter(s=>(matchDay||s.court===2)&&s.day===0&&s.start<650&&lab.draw.byId.get(s.game)?.division==="singles");
      for(const slot of slots.sort((a,b)=>absolute(a)-absolute(b))){
        const start=startRehearsalMatch(lab,slot.game);
        if("error" in start||!results.has(slot.game))continue;
        const incident={match:slot.game,slot};
        if(prepareRecovery(start.state,incident,s.drill))return done(s,"prepareDelay",courtName(slot.court)+" match is in play and running 15 minutes late."+(matchDay?"":" A Court 5 closure was reported."),{lab:start.state,incident});
      }
      return fail("Could not find a safe recovery candidate.");
    }
    case "prepareDelay":{
      const delay=prepareRecovery(lab,s.incident!,s.drill);
      return delay?done(s,"applyDelay",delay.moves.length+" slot moves reviewed. The original schedule still stands.",{delay}):fail("No safe revision found.");
    }
    case "applyDelay":return done(s,"poolScores","Recovery approved. In-play match stayed on its original court and start time.",{lab:s.delay!.lab});
    case "poolScores":{
      if(s.incident&&!s.delay)return fail("Approve a safe schedule before recording results.");
      const pooled={...lab,played:new Set(lab.draw.games.filter(g=>g.group).map(g=>g.id))};
      return done(s,matchDay?"lockDraw":later(s,"reviewQualifiers","lockDraw"),"All pool matches scored. Qualifiers are ready for review.",{lab:pooled});
    }
    case "reviewQualifiers":{
      const qualified=reviewQualifiers(lab);
      return qualified?done(s,"lockDraw","Before and after qualification lists compared. Correction has not been applied yet.",{qualifiers:qualified}):fail("No safe qualification-changing correction found.");
    }
    case "lockDraw":return done(s,matchDay?"finish":later(s,"startKnockout","finish"),"Qualifiers confirmed and seeded knockout locked.",{lab:s.qualifiers?.lab??lab});
    case "startKnockout":{
      const source=lab.draw.byId.get(s.qualifiers!.match)!;
      const knockout=lab.draw.games.find(g=>g.division===source.division&&!g.group&&(g.a.type==="qualifier"&&g.a.id===source.group||g.b.type==="qualifier"&&g.b.id===source.group));
      if(!knockout)return fail("The affected knockout match is unavailable.");
      const started=startRehearsalMatch(lab,knockout.id);
      if("error" in started)return fail(started.error);
      return done(s,"blockCorrection","Started "+knockout.stage.toLowerCase()+" in "+lab.draw.divisions.find(d=>d.id===knockout.division)!.name+".",{lab:started.state,knockout:knockout.id});
    }
    case "blockCorrection":{
      const previous=resultsFor(lab).get(s.qualifiers!.match)!;
      const locked=scoreRehearsalMatch(lab,s.qualifiers!.match,scoreFor(previous.winner.id===previous.a.id),"Late scorecard");
      if(!("error" in locked))return fail("A late correction was not correctly blocked.");
      return done(s,"scoreConflict","Late pool correction blocked. The started knockout and its participants did not change.");
    }
    case "scoreConflict":{
      const accepted=submitScore({revision:0},0,scoreFor(false));
      const stale=submitScore(accepted.state,0,scoreFor(true));
      const retry=submitScore(accepted.state,0,scoreFor(false));
      const checked=scoreRehearsalMatch(lab,s.knockout!,accepted.state.outcome!);
      if(stale.kind!=="stale"||retry.kind!=="retry"||"error" in checked)return fail("Concurrent-score exercise did not pass.");
      return done(s,"finish","First score saved, stale conflicting score blocked, identical retry ignored.",{lab:checked.state,scoring:{accepted:accepted.state.outcome!,staleWasBlocked:true,retryWasIgnored:true}});
    }
    case "finish":{
      const played=runAll(lab);
      // Re-evaluate downstream player bookings after an actual result changes a feeder.
      const scheduled=replaceSettings({...lab,manual:played.manual},lab.settings);
      if(errorInSchedule(scheduled))return fail("A match still has a court or rest conflict.");
      if(resultsFor(played).size!==lab.draw.games.length)return fail("One or more matches still need results.");
      return done(s,"verify",matchDay?"Both draws completed.":"All draws and team ties completed.",{lab:{...played,schedule:scheduled.schedule}});
    }
    case "verify":{
      if(resultsFor(lab).size!==lab.draw.games.length)return fail("Not all matches are scored.");
      return done(s,"publish",matchDay?"Both divisions verified by the rehearsal organiser.":"All five divisions verified by the rehearsal organiser.");
    }
    case "publish":return done(s,later(s,"correct","complete"),matchDay?"Edition 1 published to practice results and the practice Passport only.":"Edition 1 published to the practice results, Passport and rankings.",{published:practicePublication(lab,1,s.drill)});
    case "correct":{
      const final=lab.draw.games.filter(g=>g.division===(matchDay?"doubles":"mixed")).at(-1)!;
      const previous=resultsFor(lab).get(final.id)!;
      const checked=scoreRehearsalMatch(lab,final.id,scoreFor(previous.winner.id===previous.a.id),"Corrected final scorecard");
      return "error" in checked?fail(checked.error):done(s,"republish","Final corrected. Published edition 1 remains unchanged until approval.",{lab:checked.state,pendingCorrection:true});
    }
    case "republish":return done(s,"complete",matchDay?"Edition 2 replaced edition 1 in practice results and the practice Passport.":"Edition 2 replaced edition 1 across all practice outputs. No duplicate points.",{published:practicePublication(lab,2,s.drill),pendingCorrection:false});
  }
}

export function championshipCSV(publication:Revision){
  const csv=(values:(string|number)[])=>values.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(",");
  if(publication.records)return [csv(["Edition","Division","Winner"]),...publication.winners.map(row=>csv([publication.number,row.division,row.name])),"",
    csv(["Edition","Division","Player","Place"]),...publication.records.map(row=>csv([publication.number,row.division,row.player,row.place]))].join("\r\n");
  return [csv(["Edition","Division","Winner"]),...publication.winners.map(row=>csv([publication.number,row.division,row.name])),"",
    csv(["Edition","Player","Place","Practice points"]),...publication.awards.map(row=>csv([publication.number,row.player,row.place,row.points]))].join("\r\n");
}
export const slotTime=(lab:Rehearsal,s:Slot)=>lab.fixture.days[s.day]+" · "+clock(s.start)+" · "+courtName(s.court);
