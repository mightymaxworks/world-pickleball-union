import { poolLabel } from "../rehearsal/pool-draw.ts";

export function poolEntryLabels(groups: readonly (readonly number[])[] = []) {
  return new Map(groups.flatMap((group,pool)=>group.map((pair,index)=>[pair,poolLabel(pool)+(index+1)] as const)));
}

export function matchReference(eventSlug:string,divisionId:string,fixtureId:string){
  const title=eventSlug.replace(/-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,"");
  const words=title.split("-").filter(Boolean);
  const year=words.find(word=>/^20\d{2}$/.test(word));
  const initials=words.filter(word=>word!==year).slice(0,3).map(word=>word[0]).join("")||"EV";
  const division=divisionId.split("-")[0];
  const fixture=fixtureId.replace(/^pool-(\d+)-/,(_,pool)=>poolLabel(Number(pool))+"-")
    .replace(/^knockout-/,"K-").replace("/",".");
  return (initials+(year?.slice(2)??"")+"-"+division+"-"+fixture).toUpperCase();
}
