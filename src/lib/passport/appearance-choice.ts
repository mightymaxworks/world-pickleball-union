import { sportingAvatars } from "../tournaments/player-avatar.ts";

export type AvatarChoice=1|2|3|4|null;
export const avatarChoices=[1,2,3,4] as const;
export type PlayerAppearance={avatarChoice:AvatarChoice};
export function isAvatarChoice(value:unknown):value is AvatarChoice {
  return value===null||(typeof value==="number"&&avatarChoices.some(choice=>choice===value));
}
export function avatarChoicePath(choice:AvatarChoice,key:string) {
  if(choice!==null)return sportingAvatars[choice-1];
  // A consistent illustrative default; no demographic inference or profile lookup.
  let hash=2166136261;
  for(const char of key){hash=Math.imul(hash^char.codePointAt(0)!,16777619);}
  return sportingAvatars[(hash>>>0)%sportingAvatars.length];
}
