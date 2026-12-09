import type { Metadata } from "next";
import Link from "next/link";
import { signedInAccount } from "@/lib/control/http";
import ResultClaim from "./result-claim";
import "../../join/membership.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Claim a tournament result | WPU Passport",robots:{index:false,follow:false},referrer:"no-referrer"};

export default async function ResultClaimPage(){
  return <main className="membership-shell">
    <section className="membership-intro">
      <p className="membership-kicker">WPU Player Passport</p>
      <h1>Claim a tournament result</h1>
      <p>Link verified results to your Passport without changing the official tournament record.</p>
      <Link className="membership-back" href="/passport">← Player Passport</Link>
    </section>
    <ResultClaim signedIn={!!await signedInAccount()}/>
  </main>;
}
