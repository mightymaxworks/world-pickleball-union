import {defaultPlan,timeText} from "./planner.ts";
import {reviewCourtCalls,type CallBoard,type CallBooking} from "./court-calls.ts";

export const rehearsalDay="2030-01-01";
const start=9*60;
const booking=(id:string,court:number,minute:number,players:string[],status:CallBooking["status"]):CallBooking=>({
  id,division:"fictional",date:rehearsalDay,court:"Court "+court,courtId:"court-"+court,start:minute,minutes:20,rest:10,
  players,ready:true,status,code:"DEMO-"+id
});
export type RehearsalState={minute:number;courtOneFinished?:number};
export const initialRehearsal:RehearsalState={minute:start};
export function rehearsalBoard(state:RehearsalState):CallBoard{
  const plan=defaultPlan(rehearsalDay);
  const bookings=[
    {...booking("01",1,start,["fake-a","fake-b"],state.courtOneFinished===undefined?"playing":"complete"),
      ...(state.courtOneFinished!==undefined?{finishedAt:rehearsalDay+"T"+timeText(state.courtOneFinished)+":00.000Z"}:{})},
    booking("02",2,start,["fake-c","fake-d"],"scheduled"),
    booking("03",1,start+30,["fake-a","fake-e"],"scheduled"),
  ];
  return {plan,bookings,published:bookings.map(b=>({code:b.code!,court:b.court,date:b.date,time:timeText(b.start),status:b.status})),
    now:rehearsalDay+"T"+timeText(state.minute)+":00.000Z",day:rehearsalDay,minute:state.minute};
}
export function rehearsalReview(state:RehearsalState){return reviewCourtCalls(rehearsalBoard(state));}
