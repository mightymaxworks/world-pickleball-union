import {createHash} from "node:crypto";
import {previewCommunityCompetition} from "./preview.ts";
import {parseCommunityPolicy} from "./policy.ts";

type CompetitionInput=Parameters<typeof previewCommunityCompetition>[0];
type Award={playerId:string;seasonPoints:number;walletPoints:number};
type Scope={programme:string;season:string;event:string};
export type PreviewReceipt={scope:Scope;edition:number;policyVersion:number;policyDigest:string;sourceDigest:string;previousDigest:string|null;reason:string;awards:Award[];deltas:Award[];digest:string;releaseEligible:false};
type Reconciliation={status:"preview";receipt:PreviewReceipt}|{status:"unchanged";receipt:PreviewReceipt}|{status:"invalid"|"conflict";reason:string;releaseEligible:false};
const fail=(status:"invalid"|"conflict",reason:string):Reconciliation=>({status,reason,releaseEligible:false});
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const ordered=(rows:Award[])=>rows.sort((a,b)=>a.playerId<b.playerId?-1:a.playerId>b.playerId?1:0);
function normalizedScope(scope:Scope):Scope|undefined{
 if(!scope||!validId(scope.programme)||!validId(scope.season)||!validId(scope.event)||!scope.event.startsWith("fictional:"))return;
 return {programme:scope.programme,season:scope.season,event:scope.event};
}
function receiptDigest(receipt:Omit<PreviewReceipt,"digest">){return hash(receipt);}
function validReceipt(receipt:PreviewReceipt,scope:Scope){
 if(!receipt||receipt.releaseEligible!==false||!Number.isSafeInteger(receipt.edition)||receipt.edition<1||receipt.edition>10000||
    hash(receipt.scope)!==hash(scope)||!Array.isArray(receipt.awards)||!Array.isArray(receipt.deltas))return false;
 const {digest,...body}=receipt;
 return receiptDigest(body)===digest;
}
// Plan only, never issue real points. Input comes from a fictional competition
// calculator. Persisted service must authenticate the source and previous receipt
// with an atomic compare-and-swap; a hash is not an authorisation credential.
export function reconcileFictionalAwards(scopeInput:Scope,input:CompetitionInput,previous:PreviewReceipt|null,expectedDigest:string|null,reason=""):Reconciliation{
 const scope=normalizedScope(scopeInput);
 if(!scope||typeof reason!=="string"||reason.length>240)return fail("invalid","Use a fictional scoped competition and a short correction reason.");
 if(previous&&!validReceipt(previous,scope))return fail("invalid","The preceding receipt does not match this programme, season or event.");
 if(expectedDigest!==(previous?.digest??null))return fail("conflict","Results changed. Reload the current receipt.");
 const preview=previewCommunityCompetition(input);
 if(preview.status!=="preview")return fail("invalid",preview.reason);
 // Canonical source digest ignores presentation order, not sporting facts.
 const policyDigest=hash(parseCommunityPolicy(input.policy));
 if(previous&&(previous.policyVersion!==preview.policyVersion||previous.policyDigest!==policyDigest))return fail("invalid","Corrections must retain the attached rules edition.");
 const awards=ordered(preview.rows.map(row=>({playerId:row.playerId,seasonPoints:row.seasonPoints,walletPoints:row.walletPoints})));
 const sourceDigest=hash({level:input.level,policyDigest,
   players:[...input.players].map(p=>({id:p.id,attended:p.attended,placement:p.placement??null})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),
   matches:[...input.matches].map(m=>({id:m.id,left:[...m.left].sort(),right:[...m.right].sort(),result:m.result})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)});
 if(previous?.sourceDigest===sourceDigest)return {status:"unchanged",receipt:previous};
 if(previous&&!reason.trim())return fail("invalid","Explain the correction before continuing.");
 if(previous&&previous.edition>=10000)return fail("invalid","Receipt history limit reached.");
 const old=new Map(previous?.awards.map(row=>[row.playerId,row])??[]),next=new Map(awards.map(row=>[row.playerId,row]));
 const deltas=ordered([...new Set([...old.keys(),...next.keys()])].map(playerId=>({playerId,
   seasonPoints:(next.get(playerId)?.seasonPoints??0)-(old.get(playerId)?.seasonPoints??0),
   walletPoints:(next.get(playerId)?.walletPoints??0)-(old.get(playerId)?.walletPoints??0)})).filter(row=>row.seasonPoints!==0||row.walletPoints!==0));
 const body:Omit<PreviewReceipt,"digest">={scope,edition:(previous?.edition??0)+1,policyVersion:preview.policyVersion,policyDigest,sourceDigest,previousDigest:previous?.digest??null,reason:previous?reason.trim():"Initial fictional award preview",awards,deltas,releaseEligible:false};
 return {status:"preview",receipt:{...body,digest:receiptDigest(body)}};
}
