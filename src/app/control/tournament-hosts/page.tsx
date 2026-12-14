import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { accessEmail,controlConfig } from "@/lib/control/access";
import { signedInAccount } from "@/lib/control/http";
import { canReviewHosts,pendingHosts } from "@/lib/events/host-onboarding";
import ReviewHosts from "./review";
import "../control.css";

export const dynamic="force-dynamic";
export default async function TournamentHosts(){
  const config=controlConfig(),account=await signedInAccount().catch(()=>null);
  const email=config&&accessEmail((await headers()).get("cf-access-jwt-assertion"),config,"page");
  if(!account||!email||!await canReviewHosts({account,email}).catch(()=>false))notFound();
  const items=await pendingHosts({account,email});
  return <main className="wc"><div className="wc-content"><Link href="/control">Back to WPU Control</Link>
    <h1>First-time tournament hosts</h1><p>Approving a host creates a private event. It does not publish it or open entries.</p><ReviewHosts items={items}/></div></main>;
}
