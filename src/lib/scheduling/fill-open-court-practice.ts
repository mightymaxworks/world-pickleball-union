import type {FillBoard,FillMatch} from "./fill-open-court.ts";

export const practiceNames:Record<string,string>={ali:"Ali",mei:"Mei",kai:"Kai",ava:"Ava",lin:"Lin",sam:"Sam",ren:"Ren",jo:"Jo",wen:"Wen",zara:"Zara",wei:"Wei",nia:"Nia",cam:"Cam"};
const date="2027-05-08";
export const localClock=(mins:number)=>String(Math.floor(mins/60)).padStart(2,"0")+":"+String(mins%60).padStart(2,"0");
export function openCourtPractice():FillBoard{
  const match=(id:string,label:string,division:string,court:number,start:number,players:string[],rest=10):FillMatch=>({
    id,label,division,date,court:"Court "+court,courtId:"court-"+court,start,publishedStart:start,players,minutes:16,
    lineupSize:players.length,rest,status:"scheduled",
  });
  return {gap:{date,court:"Court 2",courtId:"court-2",from:665,until:690},now:660,lookahead:30,buffer:3,timezone:"UTC",matches:[
    match("ready","Ali / Mei vs Kai / Ava","Doubles",1,685,["ali","mei","kai","ava"]),
    match("rest","Lin vs Sam","Singles",3,680,["lin","sam"],15),
    {...match("next","Nia vs Cam","Singles",2,690,["nia","cam"]),fixed:true},
    match("late","Jo vs Wen","Singles",1,810,["jo","wen"]),
    {...match("finished","Lin vs Ren","Mixed division",4,640,["lin","ren"],25),status:"complete",finishedAt:date+"T10:58:00Z"},
    {...match("playing","Zara vs Wei","Singles",5,652,["zara","wei"]),status:"playing"},
  ]};
}
