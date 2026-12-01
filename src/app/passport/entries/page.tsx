import type { Metadata } from "next";
import Link from "next/link";
import { signedInAccount } from "@/lib/control/http";
import { entriesReady, entryPlayer, playerEntries } from "@/lib/entries/service";
import { WorkspaceStatus } from "../../workspace-ui/workspace";
import { publicResultLinks } from "@/lib/tournaments/service";
import { registrationStatus } from "@/lib/entries/model";
import "../../event-studio/studio.css";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"My tournament entries",robots:{index:false,follow:false}};
export default async function MyEntries(){
  const account=await signedInAccount().catch(()=>null);
  const ready=await entriesReady().catch(()=>false);
  const player=account&&ready?await entryPlayer(account).catch(()=>null):null;
  const entries=player?await playerEntries(player.id):[];
  const results=await publicResultLinks(entries.filter(e=>e.status==="confirmed")).catch(()=>new Set<string>());
  return <main className="es"><div className="es-shell"><section className="es-gate es-entry-loop">
    <Link href="/passport">Player Passport</Link><h1>My tournament entries</h1><p>See what’s confirmed and what needs your attention.</p>
    {!account?<Link className="es-primary" href="/join?mode=login">Sign in to WPU</Link>:
      !ready?<p>Tournament entries are temporarily unavailable.</p>:
      !entries.length?<div><p>No tournament entries yet.</p><Link className="es-primary" href="/competitions">Find a competition</Link></div>:<ul className="es-entry-list">{entries.map(entry=><li key={entry.id}>
        <div><strong>{entry.eventTitle}</strong><p>{entry.name}</p>
          <WorkspaceStatus tone={entry.status==="confirmed"?"ready":entry.status==="invited"||entry.status==="paying"||entry.status==="ready"?"attention":"neutral"}>{registrationStatus[entry.status]}</WorkspaceStatus></div>
        <div className="es-reg-actions">
          <Link className="es-secondary" href={"/events/"+entry.eventSlug+"/enter/"+entry.divisionId}>View status</Link>
          {entry.status==="confirmed"&&results.has(entry.eventSlug+"/"+entry.divisionId)&&
            <Link className="es-primary" href={"/events/"+entry.eventSlug+"/results/"+entry.divisionId}>View verified results</Link>}
        </div>
      </li>)}</ul>}
  </section></div></main>;
}
