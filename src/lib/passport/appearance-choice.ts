import { sportingAvatars } from "../tournaments/player-avatar.ts";

export const avatarChoices=[1,2,3,4,5,6,7,8,9,10,11,12] as const;
export type AvatarChoice=(typeof avatarChoices)[number]|null;
export type PlayerAppearance={avatarChoice:AvatarChoice;customImages?:true;photoVersion?:string};
export function isAvatarChoice(value:unknown):value is AvatarChoice {
  return value===null||(typeof value==="number"&&avatarChoices.some(choice=>choice===value));
}
export function avatarChoicePath(choice:AvatarChoice,key:string) {
  if(choice!==null)return sportingAvatars[choice-1];
  // Retain the existing deterministic Automatic assignment: no demographic
  // inference, and no surprise changes to existing player appearances.
  let hash=2166136261;
  for(const char of key){hash=Math.imul(hash^char.codePointAt(0)!,16777619);}
  return sportingAvatars[(hash>>>0)%4];
}
export function playerAppearancePath(appearance:PlayerAppearance|undefined,key:string) {
  return appearance?.photoVersion
    ? "/api/passport/photo?v="+encodeURIComponent(appearance.photoVersion)
    : avatarChoicePath(appearance?.avatarChoice??null,key);
}
