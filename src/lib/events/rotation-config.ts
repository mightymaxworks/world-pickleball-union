import {parseGameSettings} from "./starting-score.ts";
import type {ScoreFormat} from "../tournaments/round-robin.ts";
import type {RotationTieBreak} from "../tournaments/rotation-standings.ts";
export type RotationConfig={rounds:number;courts:number;scoring:ScoreFormat;standings:"win-rate"|"wins"};
export function defaultRotationConfig():RotationConfig {
 return {rounds:6,courts:3,scoring:{bestOf:1,settings:{mode:"rally",target:11,margin:2}},standings:"win-rate"};
}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>=min&&v<=max;
export function parseRotationConfig(raw:unknown):RotationConfig|undefined {
 if(!record(raw)||Object.keys(raw).some(k=>!["rounds","courts","scoring","standings"].includes(k)))return;
 const {rounds,courts,scoring,standings}=raw;
 if(!integer(rounds,1,64)||!integer(courts,1,12)||!record(scoring)||Object.keys(scoring).some(k=>!["bestOf","settings"].includes(k))||
    (scoring.bestOf!==1&&scoring.bestOf!==3&&scoring.bestOf!==5)||(standings!=="win-rate"&&standings!=="wins"))return;
 if(!record(scoring.settings)||Object.keys(scoring.settings).some(k=>!["mode","target","margin","cap"].includes(k)))return;
 const settings=parseGameSettings(scoring.settings);
 if(!settings)return;
 return {rounds,courts,scoring:{bestOf:scoring.bestOf,settings},standings};
}
export function rotationTieBreaks(config:RotationConfig):RotationTieBreak[] {
 return config.standings==="wins"?["wins","point-difference","points-for"]:["win-rate","point-difference-per-match","points-for-per-match"];
}
