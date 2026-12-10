import { venueMinute } from "../scheduling/court-recommendations.ts";
import type { EventCourtLocation } from "./event-court-plan.ts";

type LocalSlot=Pick<EventCourtLocation,"date"|"time">;
const key=(slot:LocalSlot)=>slot.date+"T"+slot.time;

export function retainWalkoverTime(original:LocalSlot,previous?:LocalSlot):LocalSlot{
  return previous&&key(previous)>key(original)?previous:original;
}

export function walkoverTooEarly(floor:LocalSlot|undefined,instant:string,zone:string){
  if(!floor)return false;
  const clock=venueMinute(instant,zone);
  return !clock||clock.date<floor.date||clock.date===floor.date&&clock.minute<Number(floor.time.slice(0,2))*60+Number(floor.time.slice(3,5));
}
