import assert from "node:assert/strict";
import { test } from "node:test";
import { newDivision } from "../src/lib/events/competition.ts";
import { managedPilotPublishIssues } from "../src/lib/events/managed-pilot.ts";

test("unlisted managed events publish multiple open-entry formats, but never advertise unsupported divisions",()=>{
  const kinds=["singles","mens-singles","womens-singles","doubles","mens-doubles","womens-doubles","mixed"];
  const combinations=kinds.flatMap(kind=>["round-robin","pools"].map(format=>({...newDivision(kind,kind+"-"+format,[]),format,capacity:8})));
  assert.deepEqual(managedPilotPublishIssues(combinations),[]);
  const rr=combinations[0];
  assert.match(managedPilotPublishIssues([])[0],/Add a singles, doubles or team division/);
  const team={...newDivision("team","team",[]),name:"Club Teams"};
  assert.deepEqual(managedPilotPublishIssues([rr,team,{...rr,format:"single-elimination"}]),[]);
  assert.match(managedPilotPublishIssues([team,{...team,id:"second-team"}])[0],/one team division/);
  assert.deepEqual(managedPilotPublishIssues([{...rr,format:"double-elimination"}]),[]);
  assert.match(managedPilotPublishIssues([{...team,format:"double-elimination"}])[0],/rehearsal-only/);
  assert.match(managedPilotPublishIssues([{...rr,entry:{mode:"ranking",track:"mens-singles",minimum:1,cutoffDate:"2026-04-01"}}])[0],/Ranking-gated entry/);
  assert.match(managedPilotPublishIssues([{...rr,capacity:17}])[0],/3 to 16/);
});
