import assert from "node:assert/strict";
import {test} from "node:test";
import {parseExternalCsv} from "../src/lib/entries/external-csv.ts";

const header="player_id,player_name,team_id\n";
test("external roster accepts quoted names, canonicalises source IDs and requires two distinct players per pair",()=>{
  const normalized=parseExternalCsv("\uFEFF"+header.replaceAll("\n","\r\n")+'B,"Lee, Kai",Pair-1\r\nA,"Lin ""Lily""",pair-1\r\n',"doubles",4,1);
  assert.ok("groups" in normalized);
  assert.deepEqual(normalized.groups,[{team:"pair-1",players:[{reference:"a",name:'Lin "Lily"'},{reference:"b",name:"Lee, Kai"}]}]);
  assert.match(parseExternalCsv(header+"p1,One,x","doubles",4,1).error,/two different/);
  assert.match(parseExternalCsv(header+"p1,One,x\nP1,One,x","doubles",4,1).error,/more than once/);
});
test("external roster rejects contact columns, malformed CSV and over-capacity imports",()=>{
  assert.match(parseExternalCsv("email,player_name\none@example.com,One","singles",4,1).error,/template header/);
  assert.match(parseExternalCsv(header+'p1,"bad",field,extra',"singles",4,1).error,/data row/);
  assert.match(parseExternalCsv(header+"p1,One,\np2,Two,","singles",1,1).error,/capacity/);
  assert.match(parseExternalCsv(header+'p1,"nope,',"singles",4,1).error,/not closed/);
});

test("the organiser template accepts optional ID and DOB, but rejects invalid dates and accidental extra columns",()=>{
  const header="first_name,last_name,gender,date_of_birth,player_id,team_id\n";
  const singles=parseExternalCsv(header+"Kai,Wong,Male,,,","singles",4,1);
  assert.deepEqual(singles.groups[0].players[0],{reference:"~row-1",name:"Kai Wong",details:{firstName:"Kai",lastName:"Wong",gender:"male",birthDate:null}});
  assert.match(parseExternalCsv(header+"Kai,Wong,Male,2001-02-29,,,","singles",4,1).error,/date of birth/);
  const doubles=parseExternalCsv(header+'Kai,Wong,Male,1991-02-28,,pair1\n"Lin, Mei",Wong,Female,,,pair1',"doubles",4,1);
  assert.equal(doubles.groups[0].players[0].details.birthDate,"1991-02-28");
  assert.equal(doubles.groups[0].players[1].name,"Lin, Mei Wong");
});
