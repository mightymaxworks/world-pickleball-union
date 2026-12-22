import type {EventDraft} from "./model.ts";
import type {WaypointLocale} from "../waypoint/locale.ts";

export type DisplayFields={title?:string;venue?:string;description?:string;divisions?:Record<string,string>};
export type EventDisplayCopy=Partial<Record<WaypointLocale,DisplayFields>>;
const limits={title:100,venue:160,description:700} as const;
type Field=keyof typeof limits;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);

// Alternate display text is presentation only. Unknown/stale division IDs are
// dropped when a division is removed. Invalid text never enters a snapshot.
export function parseDisplayCopy(value:unknown,divisionIds:readonly string[]):EventDisplayCopy|undefined|null{
 if(value===undefined)return undefined;
 if(!object(value)||Object.keys(value).some(k=>k!=="en"&&k!=="zh-Hans"))return null;
 const copy:EventDisplayCopy={};
 for(const locale of ["en","zh-Hans"] as const){
  const raw=value[locale];if(raw===undefined)continue;
  if(!object(raw)||Object.keys(raw).some(k=>!Object.hasOwn(limits,k)&&k!=="divisions"))return null;
  const fields:DisplayFields={};
  for(const field of Object.keys(limits) as Field[]){
   const v=raw[field];if(v===undefined)continue;
   if(typeof v!=="string"||v.length>limits[field])return null;
   if(v.trim())fields[field]=v.trim();
  }
  if(raw.divisions!==undefined){
   if(!object(raw.divisions)||Object.keys(raw.divisions).length>128)return null;
   const names:Record<string,string>={};
   for(const id of divisionIds){
    const v=raw.divisions[id];if(v===undefined)continue;
    if(typeof v!=="string"||v.length>100)return null;
    if(v.trim())names[id]=v.trim();
   }
   if(Object.keys(names).length)fields.divisions=names;
  }
  if(Object.keys(fields).length)copy[locale]=fields;
 }
 return Object.keys(copy).length?copy:undefined;
}

const presets=[
 ["Open singles","公开单打"],["Open doubles","公开双打"],["Open teams","公开团体赛"],
 ["Men’s Singles","男子单打"],["Women’s Singles","女子单打"],
 ["Men’s Doubles","男子双打"],["Women’s Doubles","女子双打"],
 ["Open mixed doubles","公开混合双打"],["Mixed doubles","混合双打"],
 ["Rotational doubles","轮换双打"],
] as const;
export function localizedDivisionName(name:string,locale:WaypointLocale,copy?:EventDisplayCopy,id?:string){
 const override=id?copy?.[locale]?.divisions?.[id]:undefined;
 if(override)return override;
 const normalize=(s:string)=>s.replaceAll("'","’").toLowerCase();
 for(const [en,zh] of presets){
  for(const base of [en,zh]){
   if(!normalize(name).startsWith(normalize(base)))continue;
   const suffix=name.slice(base.length);
   if(!/^(?: \d{1,3}\+)?(?: \d+)?$/.test(suffix))continue;
   return (locale==="zh-Hans"?base===zh?name:zh+suffix:base===en?name:en+suffix);
  }
 }
 return name;
}
export function localizedEventField(draft:Pick<EventDraft,"title"|"venue"|"description"|"displayCopy">,field:Field,locale:WaypointLocale){
 return draft.displayCopy?.[locale]?.[field]||draft[field];
}
const acceptanceTitle="[WPU TEST] First End-to-End Acceptance — Fictional Only";
const acceptanceVenue="WPU Fictional Acceptance Courts";
const acceptanceEn="Fictional WPU acceptance rehearsal only. No official rankings, payments or real competition.";
const acceptanceZh="WPU 虚构验收演练，仅供测试，不计正式排名，不收费，不是真实比赛。";
// The reserved fictional fixture predates alternate-language fields. Only its
// exact known copy is projected; never change its saved draft or results.
export function withAcceptanceDisplayCopy(draft:EventDraft,isFirstAcceptance:boolean):EventDraft{
 if(!isFirstAcceptance)return draft;
 const en:DisplayFields={},zh:DisplayFields={};
 if(draft.title===acceptanceTitle){en.title=acceptanceTitle;zh.title="【WPU 测试】首次端到端验收（仅限虚构赛事）";}
 if(draft.venue===acceptanceVenue){en.venue=acceptanceVenue;zh.venue="WPU 虚构验收场地";}
 if(draft.description===acceptanceEn+" / "+acceptanceZh){en.description=acceptanceEn;zh.description=acceptanceZh;}
 return {...draft,displayCopy:{en:{...en,...draft.displayCopy?.en},"zh-Hans":{...zh,...draft.displayCopy?.["zh-Hans"]}}};
}
