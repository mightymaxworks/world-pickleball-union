import {test} from "node:test";
import assert from "node:assert/strict";
import {verifiedMatchesCsv} from "../src/lib/tournaments/closeout.ts";

test("verified CSV keeps spreadsheet cells inert and excludes private corrections",()=>{
  const csv=verifiedMatchesCsv({division:"Men’s Singles",eventDate:"2030-06-02",timezone:"Asia/Shanghai",verifiedRevision:12,
    verifiedResults:{pairs:[' =HYPERLINK("bad")',"李明"],matches:[{id:"k-1",round:1,a:0,b:1,stage:"knockout",
      date:"2030-06-03",time:"14:00",court:"Court 2",outcome:{kind:"walkover",winner:"b"}}]},
    corrections:[{reason:"PRIVATE"}]});
  assert.ok(csv.startsWith("\uFEFFDivision,Verified revision"));
  assert.match(csv,/"Text:  =HYPERLINK\(""bad""\)","李明","Walkover","李明"/);
  assert.match(csv,/"2030-06-03","14:00","Asia\/Shanghai","Court 2"/);
  assert.doesNotMatch(csv,/PRIVATE/);
});
