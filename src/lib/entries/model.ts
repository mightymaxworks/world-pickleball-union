import { readTestRankingCutoff, type TestRankingCutoff } from "./test-ranking-cutoff.ts";
import { isCalendarDate, isSinglesKind, type Division } from "../events/competition.ts";
import { liveStartingScores, usesStartingScoreRules } from "../events/starting-score.ts";
import { isEventId, isEventSlug } from "../events/model.ts";

export const pilotKinds=["singles","mens-singles","womens-singles","doubles","mens-doubles","womens-doubles","mixed"] as const;
export type PilotKind=(typeof pilotKinds)[number];
export const isPilotKind=(value:unknown):value is PilotKind=>pilotKinds.some(k=>k===value);
export const canRegisterDivision=(d:Division,managed=false)=>isPilotKind(d.kind)&&(d.entry.mode==="open"||managed)&&
  (!usesStartingScoreRules(d.startingScore)||managed&&d.kind==="doubles"&&liveStartingScores(d.startingScore));
export const isInvite=(value:unknown):value is string=>typeof value==="string"&&/^[a-f0-9]{48}$/.test(value);
export type Currency="SGD"|"USD";
export const isCurrency=(value:unknown):value is Currency=>value==="SGD"||value==="USD";
export const registrationStatus={
 invited:"Waiting for partner",waitlisted:"Waitlisted",offered:"Place available",ready:"Ready to pay",paying:"Checkout in progress",
 confirmed:"Confirmed",withdrawn:"Withdrawn",expired:"Hold expired",
} as const;
export type EntryStatus=keyof typeof registrationStatus;
export type EntryFee={amount:number;currency:Currency};
export type Registration={divisionId:string;external?:boolean;name:string;kind:PilotKind;capacity:number;closesAt:number;
  terms:string;contact:string;accepting:boolean;ended:boolean;fee:EntryFee;counts?:Partial<Record<EntryStatus,number>>};
export type EntryView={id:string;status:EntryStatus;divisionId:string;name:string;eventSlug:string;eventTitle:string;kind:PilotKind;
  holdUntil:number|null;seatHeld:boolean;role:"lead"|"partner";invite?:string;fee:EntryFee;canPay:boolean;terms:string;contact:string};
export type EntryPlayer={id:string;name:string;hasBirthDate:boolean;birthDate?:string;gender:"male"|"female"|null};
export type RegistrationInput={closesAt:number;amount:number;currency:Currency;terms:string;contact:string};
export type RegistrationSetup=Omit<RegistrationInput,"closesAt"|"amount">&{closesAt:number|null;amount:number|null;testCutoff?:TestRankingCutoff};
export type SavedRegistrationSetup={divisionId:string;revision:number;settings:RegistrationSetup};
export type RegistrationSetupChange={divisionId:string;revision:number;settings:RegistrationSetup};
export const formatFee=({amount,currency}:EntryFee)=>amount===0?"Free":new Intl.NumberFormat("en-SG",{style:"currency",currency,currencyDisplay:"code"}).format(amount/100);
export const feeUnit=(kind:PilotKind)=>isSinglesKind(kind)?"per player":"per pair";
export function toMinorUnits(value:string) {
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole,fraction=""]=value.trim().split(".");
  return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}
export function parseRegistrationInput(input:Record<string,unknown>,now=Date.now()) {
  const {closesAt,amount,currency,terms,contact}=input;
  if (typeof closesAt!=="number"||!Number.isSafeInteger(closesAt)||closesAt<=Math.floor(now/1000)||closesAt>253402300799||
      typeof amount!=="number"||!Number.isSafeInteger(amount)||amount<0||amount!==0&&amount<50||amount>9_999_999||!isCurrency(currency)||
      typeof terms!=="string"||terms.length>1200||
      typeof contact!=="string"||contact.length>254||!/^[-+.\w]+@[-.\w]+\.\w{2,}$/u.test(contact.trim())||
      (amount>0&&!terms.trim())) return null;
  return {closesAt,amount,currency,terms:terms.trim(),contact:contact.trim()} satisfies RegistrationInput;
}
// Incomplete and expired values may be saved privately. Opening uses the stricter parser above.
export function parseRegistrationSetup(input:unknown):RegistrationSetup|null {
  if(!input||typeof input!=="object"||Array.isArray(input))return null;
  const {closesAt,amount,currency,terms,contact,testCutoff}=input as Record<string,unknown>;
  if(closesAt!==null&&(typeof closesAt!=="number"||!Number.isSafeInteger(closesAt)||closesAt<0||closesAt>253402300799)||
     amount!==null&&(typeof amount!=="number"||!Number.isSafeInteger(amount)||amount<0||amount>9_999_999)||!isCurrency(currency)||
     typeof terms!=="string"||terms.length>1200||typeof contact!=="string"||contact.length>254) return null;
  const cutoff=readTestRankingCutoff(testCutoff);
  if(testCutoff!==undefined&&!cutoff)return null;
  return {closesAt,amount,currency,terms:terms.trim(),contact:contact.trim(),...(cutoff?{testCutoff:cutoff}:{})};
}
export function validBirthDate(value:unknown,now=Date.now()):value is string {
  return typeof value==="string"&&isCalendarDate(value)&&value<new Date(now).toISOString().slice(0,10);
}
export function canJoinKind(kind:PilotKind,player:EntryPlayer,partnerGender?:EntryPlayer["gender"]) {
  if (!player.hasBirthDate) return false;
  if (kind==="mens-doubles"||kind==="mens-singles") return player.gender==="male";
  if (kind==="womens-doubles"||kind==="womens-singles") return player.gender==="female";
  if (kind==="mixed") return !!player.gender&&(partnerGender===undefined||!!partnerGender&&player.gender!==partnerGender);
  return true;
}
export function meetsMinimumAge(birthDate:string|undefined,eventDate:string,minimumAge:number|undefined) {
  if (minimumAge===undefined) return true;
  if (!birthDate||!isCalendarDate(birthDate)||!isCalendarDate(eventDate))return false;
  const years=Number(eventDate.slice(0,4))-Number(birthDate.slice(0,4))-(eventDate.slice(5)<birthDate.slice(5)?1:0);
  return years>=minimumAge;
}
export function entryReturnPath(slug:unknown,division:unknown,invite:unknown) {
  if (!isEventSlug(slug)||!isEventId(division)||(invite!==undefined&&!isInvite(invite))) return null;
  return "/events/"+slug+"/enter/"+division+(invite?"?invite="+invite:"");
}
