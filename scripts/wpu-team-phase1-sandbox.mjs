// Called only by the loopback QA launcher. Every person and event is fictional.
import { randomUUID } from "node:crypto";
import { emptyDraft } from "../src/lib/events/model.ts";
import { newDivision } from "../src/lib/events/competition.ts";
import { clubRules } from "../src/lib/team-events/fixture.ts";

export const phase1Captains={
  "harbour-captain":{name:"Taylor Harbour",index:40},
  "summit-captain":{name:"Morgan Summit",index:41},
};
export async function seedTeamPhase1({request,signIn,organiser,organisation,query}){
  const date=new Date(Date.now()+14*86400000).toISOString().slice(0,10);
  const division={...newDivision("team",randomUUID(),[]),name:"Club Teams",format:"pools",capacity:6};
  const {data:{event}}=await request("/api/event-studio",{cookie:organiser,status:201,body:{action:"create",organisation,
    draft:{...emptyDraft(),title:"Harbour Team Test Cup",date,timezone:"Asia/Singapore",venue:"Practice Courts",divisions:[division]}}});
  let revision=0;
  async function command(action,body){
    const {data}=await request("/api/event-studio/private-team",{cookie:organiser,body:{event:event.id,action,revision,...body}});
    revision=data.revision;
    return data.run;
  }
  const names=["Test Harbour","Test Summit"];
  await command("create",{rules:clubRules(),format:"single-elimination",teamNames:names});
  async function makePassport(alias,name,index){
    await signIn(alias,name,index);
    return (await query(`SELECT p.public_player_code AS code FROM wpu_player_profiles p
      JOIN wpu_accounts a ON a.person_id=p.person_id JOIN wpu_auth_emails e ON e.account_id=a.id
      WHERE e.email_normalized=?`,alias+"@solo.wpu.test"))[0].code;
  }
  async function birth(code){
    await query("UPDATE wpu_persons SET birth_date='1985-03-04' WHERE id=(SELECT person_id FROM wpu_player_profiles WHERE public_player_code=?)",code);
  }
  for(const [i,[alias,player]] of Object.entries(phase1Captains).entries()){
    const team=names[i],passportCode=await makePassport(alias,player.name,player.index);
    await birth(passportCode);
    const run=await command("add-roster-player",{team,passportCode});
    await command("captain",{team,player:run.teams.find(t=>t.name===team).members[0].id});
    for(const [j,lastName] of ["Lee","Tan","Lim"].entries())
      await command("add-roster-player",{team,player:{firstName:i?"Casey":"Sam",lastName,gender:j%2?"female":"male",birthDate:"1985-02-01"}});
  }
  await birth(await makePassport("phase1-search","Darren Practice",42));
  return event;
}
