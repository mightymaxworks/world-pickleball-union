import { seedPools } from "../rehearsal/pool-draw.ts";

export function balancedGroups<T>(entries:readonly T[],count:number){
  return seedPools(entries,count,"snake","");
}

export function readGroupEdit(raw:unknown,entries:readonly string[],counts:readonly number[],maxSize:number){
  if(!Array.isArray(raw)||!counts.includes(raw.length)||!raw.every(group=>Array.isArray(group)&&group.length>=2&&group.length<=maxSize))return null;
  const ids=raw.flat() as unknown[];
  if(ids.length!==entries.length||new Set(ids).size!==entries.length||!entries.every(id=>ids.includes(id)))return null;
  return raw as string[][];
}

export const groupPairKey=(a:string,b:string)=>JSON.stringify([a,b].sort());

export function groupPairs(groups:readonly (readonly string[])[]){
  return new Set(groups.flatMap(group=>group.flatMap((a,i)=>group.slice(i+1).map(b=>groupPairKey(a,b)))));
}
