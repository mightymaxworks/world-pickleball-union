import {generateRotationalDoubles} from "./rotational-doubles.ts";
import {parseRotationRoster} from "./rotation-roster.ts";
import {parseRotationConfig} from "../events/rotation-config.ts";
// Private read-only representation for the organiser. No person IDs, private
// attributes, registration, court assignments, final scores or official points.
export function previewSavedRotation(raw:unknown,capacity:unknown,settings:unknown){
 const roster=parseRotationRoster(raw,capacity),config=parseRotationConfig(settings);
 if(!roster||!config)return {status:"invalid" as const,reason:"Save at least four distinct individual players and valid rotation rules."};
 const entries=JSON.parse(raw as string) as {label?:unknown;players:{key:string;name?:unknown}[]}[];
 const labels=new Map(entries.map((e,i)=>[e.players[0].key,typeof e.label==="string"&&e.label.trim()?e.label:typeof e.players[0].name==="string"&&e.players[0].name.trim()?e.players[0].name:"Player "+(i+1)]));
 const result=generateRotationalDoubles({players:roster.players.map(p=>p.id),courts:config.courts,rounds:config.rounds});
 if(result.status!=="ready")return result;
 const values=Object.values(result.appearances);
 return {status:"ready" as const,playerCount:roster.players.length,matchCount:result.rounds.reduce((n,r)=>n+r.matches.length,0),
   minAppearances:Math.min(...values),maxAppearances:Math.max(...values),opponentRepeats:result.opponentRepeats,
   rounds:result.rounds.map(r=>({number:r.number,matches:r.matches.map(m=>({court:m.court,sideA:m.sideA.map(k=>labels.get(k)!),sideB:m.sideB.map(k=>labels.get(k)!)})),resting:r.resting.map(k=>labels.get(k)!)})),
   applyEligible:false as const};
}
