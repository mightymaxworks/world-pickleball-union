import assert from "node:assert/strict";
import {test} from "node:test";
import {projectDisplayMatches,displayMatch,preferredDisplayDay} from "../src/lib/public-events/display-feed.ts";
import {displayLabels} from "../src/lib/public-events/display-language.ts";
const row={key:"PRIVATE-ID",date:"2027-01-16",time:"09:00",court:"Court 1",division:"Open singles",matchCode:"TEST-1",status:"playing",liveScore:"8–6",liveGames:[[11,9]],servingSide:"a",personalMatchCode:"PRIVATE-PERSONAL",publicLabel:"PRIVATE-OLD-LABEL",referee:"PRIVATE-REFEREE",device:"SECRET"};
const labels={court:x=>"Court "+x,division:x=>x,detail:x=>x};
test("display projection exposes only published score, approved teams, and presentation references",()=>{
 const [match]=projectDisplayMatches([row],labels);
 assert.deepEqual(match,{code:"TEST-1",date:row.date,time:row.time,court:row.court,courtLabel:"Court Court 1",division:"Open singles",status:"playing",score:[8,6],games:[[11,9]],serve:"a"});
 assert.doesNotMatch(JSON.stringify(match),/PRIVATE|SECRET/);
 const [team]=projectDisplayMatches([{...row,publicTeams:["A","B"]}],labels);
 assert.deepEqual(team.teams,["A","B"]);
 assert.equal(projectDisplayMatches([{...row,status:"complete"}],labels)[0].score,undefined);
 assert.equal(projectDisplayMatches([{...row,status:"scheduled"}],labels)[0].score,undefined);
 assert.equal(projectDisplayMatches([{...row,liveScore:"100–1"}],labels)[0].score,undefined);
});
test("ambiguous or missing references fail closed; exact matches never fallback to another court",()=>{
 assert.deepEqual(projectDisplayMatches([row,{...row,matchCode:"test-1",court:"Court 2"}],labels),[]);
 assert.deepEqual(projectDisplayMatches([{...row,matchCode:"?bad"}],labels),[]);
 const matches=projectDisplayMatches([row],labels);
 assert.equal(displayMatch(matches,"TEST-2"),undefined);
 assert.equal(displayMatch(matches,"test-1"),matches[0]);
 assert.equal(preferredDisplayDay(matches,"2027-01-15"),row.date);
 assert.equal(preferredDisplayDay([],"2027-01-15"),"2027-01-15");
});
test("display application labels have Mandarin counterparts",()=>{
 const en=displayLabels("en"),zh=displayLabels("zh-Hans");
 assert.deepEqual(Object.keys(en),Object.keys(zh));
 for(const key of Object.keys(en))assert.match(zh[key],/\p{Script=Han}/u,key);
});
