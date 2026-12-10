import type {AdvisoryBoard,AdvisoryMatch} from "./court-recommendations.ts";
const day="2027-05-08";
export const practiceCases=[
  {id:"rescue",label:"A court is running late"},
  {id:"early",label:"An early start prevents a later delay"},
  {id:"hold",label:"Keep an open court in reserve"},
] as const;

export function courtAdvisoryPractice(which:string):AdvisoryBoard{
  const match=(id:string,title:string,court:string,start:number,players:string[],extra:Partial<AdvisoryMatch>={}):AdvisoryMatch=>(
    {id,title,court,start,players,day,minutes:16,rest:10,division:"open",divisionName:"Open singles",checked:2,expected:2,state:"upcoming",...extra});
  const courts=[1,2,3].map(i=>({id:"c"+i,name:"Court "+i}));
  const matches=[
    match("active","Ava vs Mei","c1",650,["ava","mei"],{state:"playing",actualStart:656,minutes:28}),
    match("main","Kai vs Ali","c1",675,["kai","ali"],which==="hold"?{checked:1}:{}),
    match("later","Kai vs Ren","c3",which==="early"?697:701,["kai","ren"],{division:"mixed",divisionName:"Mixed division"}),
    match("absent","Wen vs Sam","c3",680,["wen","sam"],{checked:0}),
    match("far","Jo vs Nia","c3",810,["jo","nia"],{checked:0}),
    match("reserved","Pia vs Kit","c2",700,["pia","kit"],{fixed:true}),
  ];
  return {date:day,now:660,matches,plan:{id:"sample",name:"Sample",days:[day],courts,
    windows:courts.map(c=>({date:day,court:c.id,start:630,end:870})),bookings:[],rules:[],placements:[]}};
}
