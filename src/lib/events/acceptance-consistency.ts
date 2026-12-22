import type {DrawFormat} from "./competition.ts";

// A deep link/request for one division is never allowed to open or edit the
// registration form for another selected division. Unscoped desks retain
// their existing cross-division navigation behavior.
export function scopedEntryTarget(id:string|undefined,scopeDivision:string|undefined){
 return !scopeDivision||scopeDivision===id?id:undefined;
}

// The team desk owns its format and seeds; this is only the representation
// copied to the public event programme. It does not create or lock a draw.
export function teamProgrammeSummary(format:unknown,count:unknown):{format:DrawFormat;capacity:number}|undefined{
 if(typeof count!=="number"||!Number.isInteger(count)||count<2||count>32)return;
 if(format==="pools-knockout"&&count>=4)return {format:"pools",capacity:count};
 if(format==="single-elimination")return {format,capacity:count};
 if(format==="round-robin"&&count<=16)return {format,capacity:count};
}
