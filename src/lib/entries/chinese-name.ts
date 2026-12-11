import { pinyin } from "pinyin-pro";
import { isChineseName, type PlayerDetails } from "./external-csv.ts";

export type RosterName={name:string;details?:PlayerDetails;pinyinOverride?:string};
const compounds=new Set("歐陽 欧阳 司馬 司马 上官 諸葛 诸葛 夏侯 令狐 慕容 尉遲 尉迟 皇甫 公孫 公孙 長孫 长孙 東方 东方 司徒 司空 司寇 端木 獨孤 独孤 南宮 南宫 聞人 闻人 百里 公羊 宇文 澹臺 澹台 赫連 赫连 拓跋 呼延 万俟 萬俟 鮮于 鲜于 樂正 乐正 太史".split(" "));
const surnameAliases:Record<string,string>={"單":"单","區":"区","萬俟":"万俟","長孫":"长孙","尉遲":"尉迟","樂正":"乐正","樂":"乐","華":"华"};
const compact=(s:string)=>s.replace(/\s+/gu,"");
const capitalise=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const spell=(parts:string[])=>parts.map((part,i)=>i>0&&/^[aoe]/.test(part)?"'"+part:part).join("");

export function rosterPlayerName(player:RosterName){
  if(!isChineseName(player.name))return {displayName:player.name};
  const parts=player.details;
  const surname=parts?compact(parts.lastName):undefined;
  const original=surname?surname+compact(parts!.firstName):compact(player.name);
  const characters=Array.from(original);
  const firstTwo=characters.slice(0,2).join("");
  const split=surname?Array.from(surname).length:characters.length>2&&compounds.has(firstTwo)?2:1;
  const family=characters.slice(0,split).join(""),given=characters.slice(split).join("");
  const familyParts=pinyin(surnameAliases[family]??family,{toneType:"none",surname:"head",type:"all"});
  const givenParts=given?pinyin(given,{toneType:"none",type:"all"}):[];
  const hasReading=[...familyParts,...givenParts].every(x=>x.isZh&&x.pinyin);
  const suggested=hasReading?[spell(familyParts.map(x=>x.pinyin)),spell(givenParts.map(x=>x.pinyin))].filter(Boolean).map(capitalise).join(" "):"";
  const reading=player.pinyinOverride||suggested;
  return {displayName:reading?original+" ("+reading+")":original,pinyin:reading,suggestedPinyin:suggested};
}
