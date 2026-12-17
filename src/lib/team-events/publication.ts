import { fixtureResult,slotName } from "./fixture.ts";
import type { PrivateRun } from "./private-run.ts";
import { competitionPools,stageReady,standings,tournamentWinner,type Stage,type TeamFormat } from "./tournament.ts";
import { outcomeText,outcomeWinner,type Outcome } from "../tournaments/round-robin.ts";
import type { LeagueScoring } from "../tournaments/league.ts";

export type TeamResultEdition={
  revision:number;replaces:number|null;division:string;name:string;
  eventDate:string;timezone:string;format:TeamFormat;champion?:string;scoring?:LeagueScoring;
  standings:{pool:string;rows:{team:string;played:number;wins:number;points:number}[]}[];
  ties:{id:string;stage:Stage;label:string;placement?:"third-place";teams:[string,string];winner:"a"|"b";wins:{a:number;b:number};
    matches:{id:string;label:string;outcome:Outcome;court:number;day:number;start:number}[];decider?:Outcome}[];
};
export type TeamPublicationView={revision:number|null;division:string;slug:string;current:boolean;ready:boolean};
export type TeamCorrection={fixture:string;match:string;previous:Outcome;outcome:Outcome;reason:string;note?:string};

export function buildTeamResult(run:PrivateRun,meta:Pick<TeamResultEdition,"revision"|"replaces"|"division"|"name"|"timezone">):TeamResultEdition|null{
  const t=run.tournament;
  if(!t||run.pending||!t.fixtures.length)return null;
  const winner=tournamentWinner(t);
  if(!winner&&!(t.groupedRoundRobin&&stageReady(t,"pool")))return null;
  const ties:TeamResultEdition["ties"]=[];
  for(const {id,stage,label,placement,state} of t.fixtures){
    const {clinched,wins}=fixtureResult(state);
    if(!state.verified||!clinched||state.rules.slots.some(s=>!state.scores[s.id]||!state.courts[s.id]))return null;
    ties.push({id,stage,label,...(placement?{placement}:{}),teams:[state.sides.a.name,state.sides.b.name],winner:clinched,wins,
      matches:state.rules.slots.map(slot=>{
        const {court,day,start}=state.courts[slot.id];
        return {id:slot.id,label:slotName(slot),outcome:state.scores[slot.id],court,day,start};
      }),...(state.decider?{decider:state.decider}:{})});
  }
  const format=t.format??run.format??"pools-knockout";
  return {...meta,eventDate:run.eventDate,format,...(winner?{champion:winner.name}:{}),...(t.scoring?{scoring:t.scoring}:{}),ties,
    standings:competitionPools(format,t).map(pool=>({pool,rows:standings(t,pool).map(({team,played,wins,points})=>({team:team.name,played,wins,points}))}))};
}

function csvCell(value:string|number){
  const raw=String(value), normalized=raw.normalize("NFKC").replace(/^[\s\p{Cf}\p{Cc}]+/u,"");
  const safe=/^[=+@-]/u.test(normalized)||/^[\p{Cf}\p{Cc}]/u.test(raw)?"Text: "+raw:raw;
  return '"'+safe.replaceAll('"','""')+'"';
}
export function teamResultCsv(result:TeamResultEdition){
  const header="Verified revision,Tie,Stage,Match,Date,Time,Time zone,Court,Team A,Team B,Result,Winner";
  const rows=result.ties.flatMap(tie=>{
    const matches=tie.matches.map(m=>[result.revision,tie.id,tie.placement??tie.stage,m.label,
      new Date(Date.parse(result.eventDate+"T00:00:00Z")+m.day*86400000).toISOString().slice(0,10),
      String(Math.floor(m.start/60)).padStart(2,"0")+":"+String(m.start%60).padStart(2,"0"),result.timezone,m.court,
      ...tie.teams,outcomeText(m.outcome),tie.teams[outcomeWinner(m.outcome)==="a"?0:1]]);
    if(tie.decider)matches.push([result.revision,tie.id,tie.placement??tie.stage,"Deciding game","","",result.timezone,"",
      ...tie.teams,outcomeText(tie.decider),tie.teams[outcomeWinner(tie.decider)==="a"?0:1]]);
    return matches;
  });
  return "\uFEFF"+[header,...rows.map(row=>row.map(csvCell).join(","))].join("\r\n")+"\r\n";
}
