export const eventTypes = ["tournament","league","clinic","social","other"] as const;
export function dateKey(value: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  return !isNaN(date.valueOf()) && date.toISOString().slice(0,10) === value ? value : null;
}
export function externalLink(value:string) {
  if (value.length>500) return null;
  try {
    const url=new URL(value);
    return url.protocol==="https:" && url.hostname.includes(".") && !url.username && !url.password ? url.href : null;
  } catch {return null;}
}
export function field(form:FormData,key:string,max:number) {
  const value=form.get(key);
  return typeof value==="string" && value.trim().length<=max ? value.trim() : "";
}
export const coverLimit=700_000;
export function coverFrom(bytes:Uint8Array) {
  if(bytes.length<12 || bytes.length>coverLimit) return null;
  const b=Buffer.from(bytes);
  const mime=b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?"image/png":
    b[0]===255&&b[1]===216&&b[2]===255?"image/jpeg":
    b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP"?"image/webp":null;
  return mime ? mime+";base64,"+b.toString("base64"):null;
}
import type {EventDisplayCopy} from "../events/display-copy.ts";
export type Listing={displayCopy?:EventDisplayCopy;id:string;title:string;date:string;venue:string;kind:string;link:string;source:"wpu"|"community";open:boolean;compete:boolean;image?:string};
