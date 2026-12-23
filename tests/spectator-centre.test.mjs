import {test} from "node:test";
import assert from "node:assert/strict";
import {spectatorStage,stageLabels,filterPublicMatches,refreshPublishedSchedule} from "../src/lib/public-events/spectator-centre.ts";
import {publicText,publicMatchDetail,publicTimeZone,publicCourtName} from "../src/lib/waypoint/public-messages.ts";
const a={date:"2027-01-16",court:"Court 1",division:"Open Singles",status:"scheduled",matchCode:"A-1",detail:"A1 vs A2"};
const b={...a,court:"Court 2",division:"Open Doubles",status:"playing",matchCode:"B-1"};
const c={...a,date:"2027-01-17",status:"complete",matchCode:"A-2"};
const base={accepting:false,rows:[],hasWindows:false,hasResults:false};
test("public stage reflects positive publication evidence and never implies the whole event is complete",()=>{
 assert.equal(spectatorStage(base),"announced");
 assert.equal(spectatorStage({...base,accepting:true}),"registration");
 assert.equal(spectatorStage({...base,rows:[a],hasResults:true}),"scheduled");
 assert.equal(spectatorStage({...base,rows:[b],accepting:true}),"live");
 assert.equal(spectatorStage({...base,rows:[c]}),"played");
 assert.equal(spectatorStage({...base,rows:[c],hasResults:true}),"results");
 assert.equal(spectatorStage({...base,hasWindows:true}),"programme");
});
test("published match filters compose without widening exact match-code deep links",()=>{
 const rows=[a,b,c],defaultFilter={query:"",exact:false,day:"",court:"",division:"",status:"all"};
 const name=raw=>raw==="Open Singles"?"公开单打":"公开双打";
 assert.deepEqual(filterPublicMatches(rows,defaultFilter,name),rows);
 assert.deepEqual(filterPublicMatches(rows,{...defaultFilter,query:"公开双打",status:"playing"},name),[b]);
 assert.deepEqual(filterPublicMatches(rows,{...defaultFilter,query:"a-1",exact:true,court:"Court 2"},name),[]);
 assert.deepEqual(filterPublicMatches(rows,{...defaultFilter,query:"Ａ-１",exact:true},name),[a]);
 assert.deepEqual(filterPublicMatches(rows,{...defaultFilter,division:"Open Singles",day:c.date,status:"complete"},name),[c]);
 assert.deepEqual(filterPublicMatches(rows,{...defaultFilter,division:"unpublished"},name),[]);
 assert.deepEqual(filterPublicMatches(rows,{...defaultFilter,query:"2 号场地"},name,raw=>publicCourtName("zh-Hans",raw)),[b]);
});
test("refresh runs only during actual play or a scheduled venue-local day",()=>{
 const now=new Date("2027-01-15T18:00:00Z");
 assert.equal(refreshPublishedSchedule([a],"Asia/Shanghai",now),true);
 assert.equal(refreshPublishedSchedule([a],"UTC",now),false);
 assert.equal(refreshPublishedSchedule([c],"Asia/Shanghai",now),false);
 assert.equal(refreshPublishedSchedule([b],"Asia/Shanghai",now),true);
 assert.equal(refreshPublishedSchedule([a],"Invalid/Timezone",now),false);
 assert.equal(refreshPublishedSchedule([],"Asia/Shanghai",now),false);
});
test("every newly introduced application label has a Mandarin translation",()=>{
 for(const text of [...Object.values(stageLabels),"Competition group","Event announced","Entries are open","Matches announced","Play underway","Verified results available","Match status","All matches","Live matches","Upcoming matches","Completed matches","All competitions","Updates every 20 seconds while this schedule is open.","Find matches","Copy event link","Event link copied.","Event link","Verified results","Results confirmed and published by the organiser.","Event name","Search event name","Organise an event"]) {
  assert.equal(publicText("en",text),text);
  assert.match(publicText("zh-Hans",text),/\p{Script=Han}/u,text);
 }
});

test("generated pool references translate without translating player or team names",()=>{
 assert.equal(publicMatchDetail("zh-Hans","A1 vs B2"),"A1 对阵 B2");
 assert.equal(publicMatchDetail("en","A1 vs B2"),"A1 vs B2");
 assert.equal(publicMatchDetail("zh-Hans","Team A vs Team B"),"Team A vs Team B");
 assert.equal(publicMatchDetail("zh-Hans","Pool B · Round 1"),"B 组 · 第 1 轮");
 assert.equal(publicMatchDetail("zh-Hans","Round 2"),"第 2 轮");
});

test("numbered courts and venue timezone display in the chosen language without rewriting stored identifiers",()=>{
 assert.equal(publicCourtName("zh-Hans","Court 1"),"1 号场地");
 assert.equal(publicCourtName("en","1 号场地"),"Court 1");
 assert.equal(publicCourtName("zh-Hans","Harbour Show Court"),"Harbour Show Court");
 assert.equal(publicTimeZone("en","Asia/Shanghai"),"Asia/Shanghai");
 assert.match(publicTimeZone("zh-Hans","Asia/Shanghai"),/\p{Script=Han}/u);
 assert.equal(publicText("zh-Hans","World Pickleball Union"),"世界匹克球联盟");
});
