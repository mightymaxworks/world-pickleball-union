// Locale is presentation, not event timezone, scoring configuration or data.
export type WaypointLocale="en"|"zh-Hans";
export function parseWaypointLocale(value:unknown):WaypointLocale|undefined{
 if(typeof value!=="string")return;
 const code=value.trim().toLowerCase();
 if(code==="en"||/^en-[a-z]{2}$/.test(code))return "en";
 if(["zh","zh-hans","zh-cn","zh-sg","zh-hans-cn","zh-hans-sg"].includes(code))return "zh-Hans";
}
export function resolveWaypointLocale(preference:unknown,defaultLocale:unknown):WaypointLocale{
 return parseWaypointLocale(preference)??parseWaypointLocale(defaultLocale)??"en";
}
export function formatWaypointNumber(value:number,locale:WaypointLocale,options?:Intl.NumberFormatOptions){
 return new Intl.NumberFormat(locale,options).format(value);
}
export function formatWaypointDate(date:string,locale:WaypointLocale){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
 const instant=new Date(date+"T00:00:00.000Z");
 if(!Number.isFinite(instant.getTime())||instant.toISOString().slice(0,10)!==date)return;
 return new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeZone:"UTC"}).format(instant);
}
