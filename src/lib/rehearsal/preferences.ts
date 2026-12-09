export type RehearsalPreferences={
  plan?:string;
  mode?:"expected"|"confirmed";
  minutes?:number;
  rest?:number;
  counts?:Record<string,number>;
  overlap?:boolean;
  divisionTiming?:boolean;
};

const key=(event:string)=>"wpu:rehearsal-inputs:v1:"+event;
const whole=(value:unknown,min:number,max:number):value is number=>typeof value==="number"&&Number.isInteger(value)&&value>=min&&value<=max;

export function parseRehearsalPreferences(raw:string):RehearsalPreferences {
  try {
    const p=JSON.parse(raw);
    if(!p||typeof p!=="object"||Array.isArray(p))return {};
    const counts=Object.fromEntries(Object.entries(p.counts??{}).flatMap(([id,n])=>/^[\w-]{1,48}$/.test(id)&&whole(n,2,256)?[[id,n] as const]:[]));
    return {plan:typeof p.plan==="string"&&p.plan.length<=48?p.plan:undefined,
      mode:p.mode==="expected"||p.mode==="confirmed"?p.mode:undefined,
      minutes:whole(p.minutes,5,120)?p.minutes:undefined,rest:whole(p.rest,0,240)?p.rest:undefined,counts,
      overlap:typeof p.overlap==="boolean"?p.overlap:undefined,
      divisionTiming:typeof p.divisionTiming==="boolean"?p.divisionTiming:undefined};
  }catch{return {};}
}

export function readRehearsalPreferences(event:string):RehearsalPreferences{
  try{return parseRehearsalPreferences(localStorage.getItem(key(event))??"");}catch{return {};}
}

export function keepRehearsalPreferences(event:string,updates:RehearsalPreferences){
  try{
    const old=readRehearsalPreferences(event);
    localStorage.setItem(key(event),JSON.stringify({...old,...updates,counts:{...old.counts,...updates.counts}}));
  }catch{/* The rehearsal still works when browser storage is unavailable. */}
}
