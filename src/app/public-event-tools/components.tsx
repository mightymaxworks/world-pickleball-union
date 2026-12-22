import Link from "next/link";
import {RoleCopy} from "../event-studio/role-locale";
export function PublicNav(){
  return <nav className="wpe-nav" aria-label="WPU events"><Link href="/">WPU home</Link><Link href="/events">Events calendar</Link><Link href="/passport/entries">My entries</Link><Link href="/officiating">Become a WPU Official</Link></nav>;
}
const notices:Record<string,string>={"recruit-open":"Recruitment opened.","recruit-closed":"Recruitment closed.",saved:"Saved.",submitted:"Sent to WPU for review. It isn’t listed yet.",cancelled:"Listing cancelled and removed from the calendar.",stale:"Nothing changed. Refresh and check the latest version.",invalid:"Check the form and try again.",image:"Choose a JPEG, PNG or WebP no larger than 700 KB.",ai:"Image generation isn’t available right now. Your draft didn’t change. You can upload an image or use the WPU design.",published:"Public page presentation updated.",reviewed:"Decision saved."};
export function Notice({value,localized=false}:{value:unknown;localized?:boolean}){
  return typeof value==="string"&&Object.hasOwn(notices,value)?<p className="wpe-notice" role="status">{localized?<RoleCopy text={notices[value]}/>:notices[value]}</p>:null;
}

