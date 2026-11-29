import { type Division, type Group } from "./draw.ts";
import { type Fixture } from "./fixture.ts";
import { type Schedule, type Slot } from "./schedule.ts";

type Intent={type:"require-day";division:string;day:number}|{type:"move";ids:string[];day:number;start:number};
const weekdays=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
const dayword=weekdays.join("|");
const normalize=(s:string)=>s.toLowerCase().trim().replace(/[’']/g,"").replace(/\s+/g," ");
function mentionsDay(fixture:Fixture,word:string) {
  const matches=fixture.days.map((d,i)=>({d,i})).filter(({d})=>weekdays[new Date(d+"T00:00:00Z").getUTCDay()]===word);
  return matches.length===1?matches[0].i:undefined;
}
function phraseDivision(text:string,divisions:Division[],fallback?:string) {
  const normalized=normalize(text.replace(/^all\s+/i,"").replace(/\s+matches$/i,"").replace(/^the\s+/i,""));
  if(normalized==="this division")return fallback;
  const exact=divisions.find(d=>normalize(d.name)===normalized);
  if(exact)return exact.id;
  const candidates=divisions.filter(d=>normalize(d.name).startsWith(normalized+" ")||normalized==="seniors"&&normalize(d.name).startsWith("seniors "));
  return candidates.length===1?candidates[0].id:undefined;
}
// Deliberately bounded. The rehearsal doesn't send organiser text to an AI
// service or pretend to understand commands it cannot check.
export function readCommand(input:string,fixture:Fixture,divisions:Division[],groups:Group[],schedule:Schedule,selected:string,shownDay:number):Intent|{error:string} {
  const text=normalize(input).replace(/[.!]$/,"");
  const required=text.match(new RegExp("^(?:finish|keep|put) (.+?) on ("+dayword+")$"));
  if(required){
    const division=phraseDivision(required[1],divisions,selected),day=mentionsDay(fixture,required[2]);
    return division!==undefined&&day!==undefined?{type:"require-day",division,day}:{error:"Use the division’s name and one of this tournament’s days."};
  }
  const move=text.match(new RegExp("^move (group [a-z0-9]+) (?:to |after )?(lunch|[0-9]{1,2}(?::[0-9]{2})?(?: ?[ap]m)?)(?: on ("+dayword+"))?(?:[, ]+ (?:but )?(?:keep|leave) the final(?: where it is| alone| in place)?)?$"));
  if(move){
    const group=groups.find(g=>g.division===selected&&normalize(g.name)===move[1]);
    const day=move[3]?mentionsDay(fixture,move[3]):shownDay;
    const parts=move[2].match(/^(\d{1,2})(?::(\d{2}))? ?([ap]m)?$/);
    const hr=parts?Number(parts[1]):0,min=parts?Number(parts[2]??"0"):0;
    if(parts&&(hr>23||min>59||parts[3]&&(hr<1||hr>12)))return {error:"Use a time such as 1 pm or 13:00."};
    const start=parts?(parts[3]?hr%12+(parts[3]==="pm"?12:0):hr)*60+min:780;
    const matchIds=new Set(group?.games.map(g=>g.id));
    const entrySlots=[...schedule.slots.values()].filter(s=>matchIds.has(s.game)).sort((a:Slot,b:Slot)=>a.day-b.day||a.start-b.start);
    if(group&&day!==undefined&&entrySlots.length===group.games.length*(group.games[0]?.team?3:1))
      return {type:"move",ids:entrySlots.map(s=>s.id),day,start};
    return {error:"Choose the division with that group and give all of its matches a time first."};
  }
  return {error:"Try “Keep Seniors Doubles on Saturday” or “Move Group B to 1 pm”. You can also use the same controls below."};
}
