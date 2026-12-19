// These original sporting illustrations are decorative defaults, not verified
// portraits. Never infer an athlete's demographic identity from their name.
export const sportingAvatars=Object.freeze([
  "/player-avatars/waypoint-1.webp",
  "/player-avatars/waypoint-2.webp",
  "/player-avatars/waypoint-3.webp",
  "/player-avatars/waypoint-4.webp",
] as const);
const localPhoto=/^\/player-photos\/[a-zA-Z0-9_-]+\.(avif|webp|png|jpg|jpeg)$/;
export type PlayerIdentity={name:string;photo?:string;avatar?:string};
export function illustrativeAvatar(position=0){
  return sportingAvatars[Number.isSafeInteger(position)&&position>=0?position%sportingAvatars.length:0];
}
export function playerAvatar(identity:PlayerIdentity,position=0){
  // Only accept a photo from an already-authorized identity projection. This
  // helper never searches for a person or retrieves private profile data.
  if(identity.photo&&localPhoto.test(identity.photo))return identity.photo;
  if(sportingAvatars.some(path=>path===identity.avatar))return identity.avatar!;
  return illustrativeAvatar(position);
}
