import assert from "node:assert/strict";
import test from "node:test";
import {checkCourtEdit} from "../src/lib/tournaments/court-board.ts";
import {defaultPlan} from "../src/lib/scheduling/planner.ts";

test("a stable court ID resolves its current name, and booked hours and player rest apply across midnight",()=>{
 const day="2026-12-08",tomorrow="2026-12-09",plan=defaultPlan(day);
 plan.days=[day,tomorrow];
 plan.courts[0].name="Centre Court";
 plan.timing={minutes:15,rest:15};
 plan.windows=plan.days.flatMap(date=>plan.courts.map(c=>({date,court:c.id,start:0,end:1440})));
 const state={matches:[{id:"target",a:0,b:1,round:1}],pairs:[{id:"target-player"},{id:"person-b"}],courtMinutes:{play:15}};
 const peer={division:"two",day,name:"Open Doubles",state:{...state,pairs:[{id:"same-person-pair"},{id:"person-d"}],
   matches:[{id:"prior",a:0,b:1,round:1,court:"Old name",courtId:"court-1",time:"23:45"}]}};
 const players=new Map([["target-player",["same"]],["same-person-pair",["same"]]]);
 const input={match:"target",court:"Label ignored",courtId:"court-1",date:tomorrow,time:"00:05",shiftLater:false};
 const scope={day,division:"one",plan,peers:[peer],players};
 assert.match(checkCourtEdit(state,input,scope).error,/needs more rest/);
 const valid=checkCourtEdit(state,{...input,time:"00:15"},scope);
 assert.ok(valid.ok);
 assert.deepEqual(valid.changes[0].after,{court:"Centre Court",courtId:"court-1",date:tomorrow,time:"00:15"});
 assert.match(checkCourtEdit(state,{...input,date:"2026-12-10"},scope).error,/available day/);
 assert.match(checkCourtEdit(state,{...input,date:day,time:"23:45"},scope).error,/court is occupied/i);
});
