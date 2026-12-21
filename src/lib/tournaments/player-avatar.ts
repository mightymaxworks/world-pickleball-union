// These original sporting illustrations are decorative defaults, not verified
// portraits. Never infer an athlete's demographic identity from their name.
export const sportingAvatars=Object.freeze([
  "/player-avatars/waypoint-1.webp",
  "/player-avatars/waypoint-2.webp",
  "/player-avatars/waypoint-3.webp",
  "/player-avatars/waypoint-4.webp",
  "/player-avatars/waypoint-5.webp",
  "/player-avatars/waypoint-6.webp",
  "/player-avatars/waypoint-7.webp",
  "/player-avatars/waypoint-8.webp",
  "/player-avatars/waypoint-9.webp",
  "/player-avatars/waypoint-10.webp",
  "/player-avatars/waypoint-11.webp",
  "/player-avatars/waypoint-12.webp",
] as const);
const localPhoto=/^\/player-photos\/[a-zA-Z0-9_-]+\.(avif|webp|png|jpg|jpeg)$/;
const publicPortrait=/^\/api\/public\/player-portrait\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sportingPhoto=/^\/api\/public\/sporting-profile\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/photo$/;
export type PlayerIdentity={name:string;photo?:string;avatar?:string};
export function illustrativeAvatar(position=0){
  return sportingAvatars[Number.isSafeInteger(position)&&position>=0?position%4:0];
}
export function playerAvatar(identity:PlayerIdentity,position=0){
  // Only accept a photo from an already-authorized identity projection. This
  // helper never searches for a person or retrieves private profile data.
  if(identity.photo&&(localPhoto.test(identity.photo)||publicPortrait.test(identity.photo)||sportingPhoto.test(identity.photo)))return identity.photo;
  if(sportingAvatars.some(path=>path===identity.avatar))return identity.avatar!;
  return illustrativeAvatar(position);
}



