import type { Metadata } from "next";
import {PublicLocaleSurface} from "@/app/public-event-tools/public-locale-surface";
import ClaimIntro from "./claim-intro";
import { signedInAccount } from "@/lib/control/http";
import ResultClaim from "./result-claim";
import "../../join/membership.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Claim a tournament result | WPU Passport",robots:{index:false,follow:false},referrer:"no-referrer"};

export default async function ResultClaimPage(){
  return <main className="membership-shell">
    <PublicLocaleSurface><ClaimIntro/>
    <ResultClaim signedIn={!!await signedInAccount()}/></PublicLocaleSurface>
  </main>;
}
