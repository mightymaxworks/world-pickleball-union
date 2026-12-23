# Waypoint Event Management System
**Powered by OurOwn**

## Product, operations and technical blueprint

**Blueprint v4 · 15 December 2026 · Verified WPU production baseline c17fd07**

The free approved-organiser pilot connects the core event workflow. This blueprint defines the requirements for paid registration, full officiating operations, live video and verified competitive advantage. It also defines how independently operated platforms will contribute to and deploy the same tournament product. Future phases below are delivery commitments to test, with status and release decisions tracked in GitHub.

### 1. Product direction

**Waypoint Event Management System powered by OurOwn** is the shared product. **World Pickleball Union (WPU)** is the first operating instance and the reference deployment for the tournament workflows in this blueprint. Future instances run Waypoint under their own approved branding and configuration. Product documentation and shared releases use Waypoint. Instance documentation and fixtures identify the host.

Waypoint takes an independent organiser from a verified account and an empty workspace to a signed-off tournament. Event Studio is the organiser's operating desk. On the WPU instance, WPU Passport provides continuity for players. Captain Desk and My matches give captains and officials their own tasks. The public event page and venue display let spectators follow confirmed play without an account.

The competitive opportunity is to make the whole tournament easy to run, especially when things change. A court overrun, a player in two divisions, a late substitution or a corrected result should have an obvious resolution and a traceable record. The other opportunity is team competition. A club should be able to run a routine three-line tie as easily as a larger configured competition. These are product goals to validate with independent organisers.

**The 8/88 rule.** A person aged 8 or 88 should be able to find their next action and tell whether it worked. Use plain labels, large touch targets, visible focus and legible text. Put advanced format and venue controls behind clear disclosures. Test phone, desktop, keyboard and enlarged text. A status needs an explanation and a next action when it blocks progress. **Direct-action rule:** a match, actionable status or outstanding task opens its relevant control in the current workspace on the first activation. A second information-only dialog is not a mandatory gateway. Keep day, court, division and filters on return; expose the current result, the relevant actions and understandable locked reasons. Advanced commands retain their existing preview, permission and confirmation boundaries. Public, captain and official views expose only actions allowed for those roles. Apply this rule to every new and existing operational surface.

### 2. Roles and surfaces

| Role | Primary surface | Responsibility and access |
|---|---|---|
| WPU tournament administrator | Tournament admin | Review applications, request changes, approve or decline, and see active organiser access. Competition enquiries stay separate. Approval resolves duplicate pending requests for the same Passport identity. |
| Organiser | Event Studio | Own the tournament draft, entries, draw, shared courts, official assignments, verification, publication and closeout. Work is scoped to the organiser's workspace. |
| Captain | Captain Desk | Manage their team's lineup, see deadlines, nominate or use eligible reserves through the applicable workflow, and submit substitutions for approval. Opposing picks are hidden before lineup lock. |
| Referee or score reporter | My matches | Open an assigned match, start it when permitted, record points or completed scores, submit to the desk and report court issues. An assignment is match-scoped. |
| Player | WPU Passport and My entries | Register, confirm a doubles partnership, manage an entry or waitlist offer, and follow the next match and court updates. |
| Spectator | Event page and venue court board | See schedules, court status, confirmed live scoring where enabled, and verified published results. |

Organiser access, public page publication, registration, Go Live, result verification, result publication, event closeout and official ranking eligibility are separate decisions. Each control should say what it changes.

### 3. The complete tournament journey

This walkthrough uses the WPU instance. Each host's identity, approval and sporting policy can be configured or integrated under the shared product policy.

1. **Apply and get approved.** A verified WPU account can apply to host. The link also handles the account creation path. A WPU administrator reviews the application in Workspaces. The approved organiser lands in their own empty Event Studio, with guidance for singles, doubles and teams.
2. **Prepare.** Create a private draft, set venue and timezone, add courts and operating windows, choose divisions and formats, then set eligibility, capacity, entry windows, seeding and match rules. The guide reads saved state and leads to the next action.
3. **Publish and open entries.** Review the public page, then make it reachable. Open registration separately. Use public Passport registration or an organiser-managed roster for each supported division. Passport doubles use an invitation and partner confirmation. The organiser workflow supports WPU name or Passport ID lookup, manual entry and CSV/XLSX import where enabled. Check eligibility, duplicate identities and shared players. Imported entrants belong to the event and can be linked later through a verified claim.
4. **Check in and lock the draw.** Close entries and resolve outstanding offers. Check in the confirmed field, review seeding, then lock the draw. Show pools and qualification first when the format uses pools. Seeded byes appear in the bracket and consume no court slot.
5. **Rehearse.** Run a private scenario using expected or confirmed entry counts. Test court allocations, rest and shared-player conflicts, late arrivals and knockout dependencies. Organisers can preview court changes from current live fixtures as well. Applying a reviewed batch to live fixtures is a separate command. The Schedule workspace brings venue setup, assignment and publication together. Its public releases can show provisional division windows first and detailed courts and times later.
6. **Go Live.** Confirm readiness deliberately. Event Studio uses one division selector and a shared venue court board across singles, doubles and teams. The captain and referee use their own interfaces with the same underlying schedule.
7. **Run and recover.** Assign matches, check in teams and approve replacements. Preview overruns, delays and court moves with before-and-after times. Apply only the confirmed change. Court availability, start status, round order, player overlap and rest are checked together. A move should appear consistently in the desk, player, captain and spectator views where relevant.
8. **Verify results.** Referees can submit a completed score or a point-by-point report on supported assignments. The desk sees reports awaiting verification. Verified outcomes update standings, advancement and results. Court release and sporting verification have separate states.

For singles and doubles, applying match rules in Event Studio updates upcoming fixtures. Started or scored matches retain their applied format. A tournament desk can enter a finished match without a court booking and record an explicitly confirmed scoring exception with a reason, preserving the score as played and the original and effective rules in the audit. Assigned referees see the applied format and can report a rules mismatch. Pools and single-elimination knockout use separate defaults, with per-round overrides and an optional third-place playoff between semifinal losers. Pool standings update alongside scoring with match records, game records, scoring totals and countback details.
9. **Publish and sign off.** Publish verified division editions, export results and audit information, then issue the event closeout receipt. A correction records a reason. Spectators keep seeing the previous edition until explicit republication. The corrected edition requires a new sign-off. A correction that would invalidate already-started downstream play requires official review.

**Multi-division setup.** The organiser can start with several singles, doubles and team divisions in one private draft. Preview the categories and age brackets, apply common scoring rules, adjust individual draws and capacities, then use the shared venue plan for additional days and courts. Production test events allow one team division. On a public page with four or more divisions across types, visitors can jump to singles, doubles or teams. Publication and registration opening remain separate decisions.

### 4. Competition engine and live pilot coverage

| Area | Managed pilot at this baseline | Expansion |
|---|---|---|
| Singles and doubles | Open, category-specific and mixed disciplines as applicable. Free round robin, pools into knockout, standalone single elimination and double elimination. Current standard bounds are 3–16 entrants for round robin, 4–64 for pools into knockout and 2–64 for standalone elimination, measured in players or pairs. | More configurable qualification, tie-break and seeding policies, with end-to-end limits tested for each preset. |
| Double elimination | Winners' and losers' paths, seeded byes, walkovers and a conditional grand-final reset. Verification controls advancement. A played reset is protected from a correction that would remove it. | Prove the full lifecycle with an independent organiser and real venue conditions. |
| Teams | One configurable team division per managed test event. Team round robin, pools into knockout and seeded single elimination. The private engine supports 2–16 teams for round robin or elimination, 4–16 for the two-pool format, and 3–30 configured lines. A tie contains match lines, lineups, scores and a verified outcome. | Public team enrolment, broader team imports, larger and more varied fields, configurable clinch and qualifier rules, and rotating shoot-offs. |
| Captain workflow | Scoped invitations, lineup deadlines and locking, reserves and reviewed substitutions. Roster eligibility covers the configured line rules and appearance limits. | Test different roster sizes, repeat-player rules, age and gender combinations, deadlines and substitution cases at separate venues. |
| Scoring | Side-out rally capture on supported standard and team-line assignments, completed-score reporting, undo, a saved retry and device handover. A tied team fixture's separate deciding game is recorded by the organiser. | More officiating rules, credentials and delegations, deeper outage recovery and broadcast presentation. |
| Starting scores | Managed Open Doubles can apply configured starting scores at the beginning of each game. The score rule stays consistent across referee, desk, results and exports. | Validate every advertised rule combination with live participants. |
| Ranking eligibility | Managed tournaments can test a fictional frozen cutoff for the published track and date. Both doubles partners must qualify. The snapshot is private and locks when entries open. | Official eligibility needs an approved WPU cutoff snapshot and the official ranking governance path. |
| Payments | Provider simulation covers successful settlement and expiry. Managed events remain free. | Verify hosted Stripe checkout on isolated HTTPS staging, then deliver refunds, reconciliation, disputes and organiser payouts. |

The release options should be managed by event scope and format. A capability visible in a rehearsal, supported by the engine or verified in an automated test has its own readiness level. Keep pilot links unlisted and test results outside official sporting records and rankings. Use fresh test events and preserve Manshi Cup and Harbour.

### 5. Interface and match-day design

- **Event Studio · Prepare / Rehearse / Live.** Use one workspace and one division selector. Keep the organiser's overview focused on the next blocker. Use Players, Draw, Courts and Results for detailed work. Keep connected screens consistent when moving between divisions.
- **Courts.** Keep a venue-local agenda, a multi-day timeline and a queue of unassigned matches. Label estimated and actual times clearly. Use stable court IDs so a court rename preserves its bookings. Surface the specific reason for a rejected change and show safe alternatives when available.
- **Public experience.** Before play, prioritise entry, eligibility, venue and event facts. During play, prioritise next matches, courts, schedule changes and clearly labelled live scores. Afterwards, prioritise verified results. Public pages can be reachable through a shared unlisted link while an event stays outside calendar discovery. The competition calendar, its filters and shared competition navigation honour the same per-instance language preference as Event Studio; dates, counters and accessible control names are localised while authored facts, URLs and filter values remain unchanged.
- **Captain and referee experiences.** Give each role a direct entry point, clear deadlines or assignments, and explicit confirmation of submission. The referee should see the confirmed score, undo controls and which device holds scoring. The captain should see the current approved lineup and substitution status.
- **Privacy.** Keep dates of birth, private eligibility and roster notes, unpublished lineups, audit details and payment credentials out of public surfaces. Publish only the intended public fields. Player claims link a verified Passport without changing draw positions.

### 6. Technical architecture and records

The current system uses Next.js on Cloudflare Workers through OpenNext, with Cloudflare D1 for durable data and schema changes managed in the repository. Event Studio and the role-specific surfaces use server-side tournament, team, entry, scheduling, Passport and public-result services.

| Record | Purpose |
|---|---|
| Organisation, account, Passport and role grant | Establish who may operate an event, manage a team or score an assigned match. |
| Event draft and published programme | Keep private working changes separate from the public event edition. |
| Division configuration and entrant | Freeze operating rules and check-in identities where required. An entrant is a player, a confirmed pair or a team. Stable participant references support cross-division conflict checks. |
| Draw, team tie and match | Store stage dependencies, seeded byes, qualifying places, opponents and a conditional reset. A team tie aggregates verified match lines. |
| Venue, court and booking | Store court identity, day and venue-local slot, plus operational measures such as play duration and rest. |
| Rally stream, score report and verified outcome | Differentiate confirmed point-by-point play, a report awaiting review, and the sporting result used for advancement. |
| Result edition, correction, export and closeout receipt | Preserve a versioned public record tied to organiser verification and explicit event sign-off. |

Maintain server-side permission checks on reads and writes. Use revision checks on live commands, confirmation receipts for schedule edits and duplicate-safe scoring retries. Protect started matches and preserve previous published editions. Keep live scores, verified results and future ranking or payment transactions independently auditable. Proposed partner APIs and broadcast services should consume scoped views of the same records.

### 7. Official sporting records and commerce

**Rankings.** The agreed direction is calendar-year seasons, the best ten eligible results per discipline, five sanction tiers from T1 to T5, and small-field reductions. Each doubles partner receives the full placement award on their individual record. Teams have a separate ledger. Publish the approved cutoff snapshot for any ranking-gated entry and evaluate each partner independently. Exact award tables, tier qualifications, integrity rules, numerical tie-breaks, appeals and corrections still require governance decisions and simulations. Design the ledger around versions and compensating adjustments so a corrected result cannot award twice.

**Commerce.** First prove test-mode checkout on an isolated HTTPS staging host, including completion, expiry, a single payer per doubles entry, and reconciliation after an interrupted checkout. Decide who receives the funds and who can approve refunds before releasing paid hosting. Implement receipts, refunds, disputes, reconciliation and organiser payouts as auditable flows with their own acceptance. Keep commerce and sanctioning decisions separate.

### 8. Delivery plan and definition of done

| Gate | Outcome | Evidence needed to advance |
|---|---|---|
| A and B · Venue and role handoffs | Core inputs, shared schedules and scoped scoring work together. | A confirmed delay reaches relevant views, captain handoff works and a scoring retry creates one confirmed action. |
| C · Results integrity | A complete event can publish, export, correct and sign off. | A correction preserves the previous public edition until republication, with consistent advancement, exports and a fresh receipt. |
| D · Independent hosting | An approved first-time organiser runs a live pilot from an empty workspace. | One organiser completes a fresh unlisted event without engineering assistance. A second organiser repeats the result at a different venue. Verify phone, keyboard, large text, court-delay recovery and a referee device handover. |
| Format and team expansion | Each supported preset works through the same complete lifecycle. | One test per advertised format, with field boundaries, byes, no-shows, corrections, shared courts and first-time captain and referee checks. |
| Paid and sanctioned releases | Payment operations and official sporting records earn separate approval. | Successful Stripe sandbox reconciliation and tested refund and payout procedures. Separately, approved ranking policy, versioned snapshots, reproducible calculations and tested corrections. |
| Federation and ecosystem | Partners can distribute schedules, results and authorised records. | Scoped feeds or webhooks, late and corrected results handled safely, privacy checks, and repeatable integration evidence. |

**Current checkpoint.** The final managed-pilot release was deployed and verified on production. The combined isolated suite passed 224 unit and service tests and six acceptance scenarios. Independent live organiser acceptance remains the next launch decision. Start with one approved organiser, two player testers and a non-playing referee, with the organiser also playing for a three-person singles field. The referee can use a signed-out window for the spectator check. Then run mixed-format and team days with the participant counts their chosen fields require.

**Release recap after every gate.** Record the release link, changes shipped, isolated evidence, live evidence, exact retest instructions, remaining blockers and the next gate. Judge success by whether new organisers finish without help and whether court changes, scoring and results agree across roles. Establish the baseline in the human pilot before setting speed and support targets.

### 9. Paid registration and organiser finance

**Player journey.** Discover the event, select an eligible division or team, confirm any partner, accept the published waiver and cancellation terms, then pay on the host's approved checkout. Show the total fee and terms before payment, including fees the player actually pays. Give one clearly labelled entry status. Treat a successful browser return as a prompt to check confirmation. The provider's verified payment record determines settlement.

**Organiser journey.** Set fees, currency, deadlines and capacity per division. Track paid, pending, expired, refunded and disputed transactions alongside confirmed and waitlisted entries. Release expired holds according to the entry policy. Handle one payer per pair in the first release, then add multi-division checkout and captain-led team payment after the basic reconciliation is proven. Refund permissions, partial cancellation, fee treatment, region and currency support, and the merchant and payout model require an explicit product decision and launch owner.

**Finance controls.** Use separate registration and payment records, stable references and idempotent processing. Reconcile the provider ledger against entries, receipts, refunds and payouts. Keep card data at the payment provider. Show a clear response when a payment is pending or the provider is unavailable. Test completed and expired checkout, interrupted return, duplicate and reordered notifications, refund and payout failures, and concurrent payment for a limited place. Verify on an isolated HTTPS Stripe test host before enabling paid production events.

### 10. Full officiating system

| Layer | Target behaviour |
| --- | --- |
| Recruitment and credentials | Officials use Passport to apply, present credentials, record training and expiry, declare availability and accept assignments. A WPU officiating owner defines recognition, levels, scope and decisions. |
| Head Referee Desk | Recruit and confirm officials by session. Show uncovered courts, credentials, conflicts of interest, breaks, availability, workload and backup officials. A replacement inherits the match assignment and confirmed state through a deliberate handoff. |
| Courtside operation | Freeze the selected rule version for a match. Support the pre-match checklist and applicable serve, side and format setup, then scoring, undo, timeout, pause, incident reporting and finish. Provide practice using the event's rules and the same controls without touching competition records. |
| Match review | Separate an official report, verified outcome, incident decision and later correction. Restrict who can decide each. Preserve the reason and decision history. Include a paper scorecard fallback. |
| Continuity | Show what is saved, synced and awaiting acknowledgement. Use one active scorer with a controlled transfer. Design for queued offline work with conflict handling. The deployed retry covers a bounded saved action. Whole-match offline operation requires its own acceptance. |
| Governance | Treat credentials, assignments and scoring permissions as independent grants. Give human officials authority over penalties, contested decisions, video challenges where enabled, and appeals. Publish only spectator-safe status and scores. |

Acceptance requires an unaided referee using a phone, a head referee covering a late replacement, and a desk reviewer verifying a report. Inject an incorrect tap, lost connection, repeated submit and stale device action. Show an accurate score at recovery, zero duplicate or lost confirmed points and an auditable incident disposition. Run both a standard match and a team line.

### 11. Live video and production

**Today.** Public court views carry schedule and confirmed scores where supported. The organiser's team court tools can store an external stream URL and show a Watch link. Public fixture-aware video, score overlays and broadcast production belong to the following phases.

| Release | Product experience |
| --- | --- |
| Watch | Start with one featured court and an external livestream. Give spectators a public route from event or match to live video or replay. Show when a fixture changes court and whether it still has coverage. |
| Graphics | Provide a read-only OBS browser overlay using the same confirmed score and fixture records as the public board. Show match, names, games, serve indicator where available, team tie context and sponsor placement. Use clear awaiting-update and stale states and scoped producer controls. |
| Multi-court production | Map cameras, court resources and fixture sessions separately. Give production a programme view with stream health, permitted switching, a manual override, privacy controls and recording status. Keep a video outage independent of competition scoring. |
| Media and partners | Attach recordings, replays and highlights to stable fixture and result edition references. Add share tools, rights and consent controls, sponsor reporting and contracted feeds after manual operation is proven. Integrate camera and delivery providers before considering owned video infrastructure. |

Acceptance begins with one featured court and a signed-out fan on a phone. Move the featured fixture after a court closure. Confirm the stream stays with its physical camera unless a producer changes it, the public fixture shows the new coverage, and no old score or player name persists on the next match. Simulate stream failure and score-feed interruption separately. No private lineups, stream keys or pending match reports appear on public surfaces.

### 12. How Waypoint earns the competitive claim

| Market benchmark | What Waypoint must prove |
| --- | --- |
| Baseline · integrated operations, streaming and referee service | A reliable event day with clear role handoffs, strong venue support and a stream that follows the right fixture and scoring state. |
| PickleballTournaments.com and Pickleball Den · mature event desks | Comparable registration, check-in and court calling, plus demonstrably reliable recovery across shared divisions, officials and public displays. |
| Swish and CourtReserve · team formats, recurring play and club membership | An easier move from a club's current workflow and a deeper integrated team competition covering captain entries, lineup locks, reserves, referees, shared courts and verified ties. |
| Pickleball Officials and broadcast specialists | Officials coordination and scoped video integrations that hold up in a real venue. Train and support the people operating them. |

The first competitive focus is staffed club tournaments and complex team events. Use a controlled comparison at matching field sizes, with a club event, a mixed-division weekend and a staffed team championship. Measure unaided setup and closeout, completed entries, support interventions, court idle time, recovery from a disruption, scoring errors and the time a signed-out spectator needs to find a match and stream. Share the test protocol and scope of the claim. The [development pipeline](https://github.com/mightymaxworks/world-pickleball-union/blob/main/docs/product/WPU-TOURNAMENT-LAUNCH-PIPELINE.md) gives each workstream its release gate and dependency.

### 13. One shared tournament product

Use [mightymaxworks/world-pickleball-union](https://github.com/mightymaxworks/world-pickleball-union) as the common home for the Waypoint Event Management System, product blueprint, launch pipeline, test guide and release decisions. Merged `main` is the canonical development baseline. Each platform instance runs an identifiable approved Waypoint release from that repository. WPU follows the same contribution and release policy as every participating platform. Keep host-specific names, account providers and sporting policy in the instance configuration and integrations.

#### Shared application and platform boundaries

Start with the existing application as the shared deployable tournament product. Keep internal module boundaries so a host integration can reuse the same modules when embedding is needed. Put provider adapters and non-secret configuration in the same repository. Keep production credentials in each deployment's secret store.

| Shared product | What an instance may configure or integrate |
|---|---|
| Event lifecycle, eligibility, registration and payment states, presets, draws, court scheduling, team rules, officiating, scoring, verification, results and corrections | Approved presets, supported providers, regional defaults, currencies, payment merchant and streaming accounts |
| Event Studio, organiser onboarding, player and spectator pages, Captain Desk and referee workflows. Shared navigation, components, design tokens, accessible patterns and translations | Brand tokens, approved layout slots, locale, host navigation around the workspace and how users enter it. Keep shared steps, plain labels and accessibility checks across themes. |
| Role and permission semantics, stable record identifiers, API and event contracts, migrations, release checks and fixtures | Host sign-in, scoped identity mapping, domains, storage, residency, credentials and explicitly approved integrations |

An **instance** is a deployment with a release, configuration and operator. A **tenant** is an organisation within an instance. Enforce organisation scopes in application reads and writes, and isolate deployment data, keys and provider credentials. Use scoped identifiers for any approved exchange. Passport sign-in or a partner integration may link identities subject to an agreed data-sharing policy. An identity link grants no access to another instance's private rosters, payments, roles or unpublished results. Use separate fixtures and provider sandboxes for each acceptance environment.

#### How platform teams contribute

1. Use an issue and a branch from the common baseline. State the affected workflows and platforms, how to reproduce the need, and what a successful change looks like.
2. Open one PR with the change, its tests and any product, UI, API, migration or release implications. Implement fixes and reusable capabilities in the shared product. Use documented configuration or adapters for host differences. Resolve proposed platform workarounds upstream so they have an owner and do not become permanent forks.
3. A shared maintainer reviews common logic or UI changes. An owner from each affected integration reviews its contract or configuration changes. Run the shared suite and the relevant platform checks for both logic and the screens people use. Resolve cross-platform behaviour and priorities in GitHub.
4. Start human, Codex and Claude Code work with the same repository guidance. Codex uses `AGENTS.md` and Claude Code loads it through `CLAUDE.md`. Use GitHub access for each team. Record accepted decisions, the tested SHA, acceptance evidence and release exceptions in GitHub. Align any Library review copy to the repository revision.

#### How approved changes reach each instance

- **Build and track.** Tag an approved source revision. Promote the same tested artifact wherever the runtime supports it. If a host requires a different build, record its artifact and run the same conformance suite from the same source SHA. Record each instance's target and running release, artifact ID, config revision, schema/API versions, health, last verification and operator. Give each release a rollout window and an owner for any exception.
- **Validate and promote.** Test shared flows and adapter contracts in CI, including keyboard, touch and enlarged-text checks on default and partner themes. Promote compatible releases through staging and a limited rollout before wider enablement. Use platform-scoped activation when needed. Coordinate breaking contracts, migrations, payments and busy tournament windows with affected owners. Show which instances are behind, why and when they are expected to catch up.
- **Protect events and recover.** Pin the rules and event policy versions used by open or running tournaments so a new release does not silently change eligibility, brackets, scoring or financial terms. Use version-compatible contracts and staged migrations where old and new versions overlap. Pause a failed rollout and restore the last known-good compatible app and config. For changes that cannot be safely reversed against the new schema, rehearse recovery or a forward fix before approval. Verify preserved match state, unpublished data privacy and single settlement across retries. Use fresh events for drills. Keep Manshi Cup and Harbour out of migration and acceptance fixtures.

See the [shared platform delivery gates](WPU-TOURNAMENT-LAUNCH-PIPELINE.md#shared-platform-delivery) for the two-instance proof and ongoing rollout. This section sets the target architecture and contributor policy. The platform delivery gates track when the release and deployment controls have been built and verified.

### Working links and sources

- [Become a tournament organiser](https://worldpickleball.world/workspaces/organiser-application) · [My Event Studio](https://worldpickleball.world/event-studio?workspace=mine) · [Tournament admin](https://worldpickleball.world/workspaces/tournament-admin) · [My matches](https://worldpickleball.world/event-studio/official) · [My entries](https://worldpickleball.world/passport/entries)
- [Launch pipeline](https://github.com/mightymaxworks/world-pickleball-union/blob/c17fd0723545f30b6fa6d211877bd70093db4a7e/docs/product/WPU-TOURNAMENT-LAUNCH-PIPELINE.md) · [Role-by-role launch test guide](https://github.com/mightymaxworks/world-pickleball-union/blob/main/docs/engineering/WPU-TOURNAMENT-LAUNCH-TEST-GUIDE.md)
- [Team delivery history](https://github.com/mightymaxworks/world-pickleball-union/blob/main/docs/WPU-TEAM-TOURNAMENT-DELIVERY.md) · [Backend roadmap](https://github.com/mightymaxworks/world-pickleball-union/blob/main/docs/WPU-TOURNAMENT-BACKEND-ROADMAP.md) · [Ranking policy](https://github.com/mightymaxworks/world-pickleball-union/blob/main/docs/product/RANKING-POLICY.md) · [Entry and checkout pilot](https://github.com/mightymaxworks/world-pickleball-union/blob/main/docs/product/TOURNAMENT-ENTRY-PILOT.md)
- [Double elimination](https://github.com/mightymaxworks/world-pickleball-union/pull/168) · [Team-line scoring](https://github.com/mightymaxworks/world-pickleball-union/pull/169) · [Open Doubles starting scores](https://github.com/mightymaxworks/world-pickleball-union/pull/170) · [Fictional ranking cutoff and spectator score updates](https://github.com/mightymaxworks/world-pickleball-union/pull/171)

- [Baseline](https://baseline.my/about) · [PT Court Desk](https://pickleball.com/docs/en/article/what-is-pt-court-desk-and-how-does-it-work.html) · [Pickleball Den](https://pickleballden.com/tournament) · [Swish](https://swishtournaments.com/help-center/) · [CourtReserve tournament beta](https://help.courtreserve.com/en/articles/15887945-beta-status-introducing-courtreserve-tournaments)
- [Pickleball Officials](https://pickleballofficials.com/referee-guide) · [USA Pickleball referee development](https://usapickleball.org/referee/) · [PickleBoard graphics](https://www.pickleboard.cloud/features) · [PlaySight](https://playsight.com/our-sports/pickleball/) · [OBS Browser Source](https://obsproject.com/kb/browser-source)

### Match-day court panel: team lines

In a managed integrated event, opening a scheduled team match from the shared court board opens a focused modal for that line; the board, selected court and day remain mounted. Organisers see team/line, players, current booking, substitution and referee controls, start and score actions, with an optional disclosure for all lines in the tie and tie verification once every line is scored. A finished match is reviewable from the board. The existing advanced Draw and Results views remain available. The modal uses the existing authenticated revision-checked team commands; the shared schedule refreshes after success. This slice does not change booking or sport rules, enable courtless team scores or introduce team placement playoffs.


### Operational navigation requirement (2026-12-18)
The selected division is a visible primary work context, separate from workflow navigation. Where the surface covers one division, switching must retain the current task rather than return to an unrelated landing page. The event-wide court board remains explicit. Actionable status and progress indicators open the relevant focused task, not a generic dashboard. Use existing permission, revision and explicit confirmation boundaries, 44px targets, visible selected state and keyboard focus.

### Public tournament experience — spectator-first
The public landing page is driven by published evidence, not organiser workflow labels. Show the current stage, the next useful action, competition-specific schedule access, published results only, and a shareable event URL. Match discovery can filter published matches by status, competition, date and court. Calendar prioritises finding events above organiser acquisition. The 8/88 principle applies to both languages: clear labels, readable status, responsive controls, no private data or speculative results. Future enhancements include personal match journeys, public media/archive, configurable white-label public pages and a grounded public help assistant; release each independently through existing publication and regression gates.

The personal player journey should carry public event context into authenticated Passport and return to the event after sign-in. Only the player's already-authorised entries are filtered. The public archive starts with discoverable past published events, never restoring private archived event records. Use validated instance manifests for public partner styling while retaining WPU sanction and identity semantics. Provide deterministic evidence-based bilingual event help as the foundation for a future grounded Newton assistant; do not imply generative AI or result finality without implementation and proof.



### Player updates and notification authority (V15)
Player Passport provides My Updates for each verified participant, across their authorised event entries and divisions. Use the existing confirmed sporting sources for current-status projection and add durable, idempotent, revision-linked domain events before claiming notification delivery. Broadcast safety and PA readiness are independent gates; acknowledgement is not match start. No external message without channel-specific opt-in and provider approval. Package the inbox and adapters with the complete shared Waypoint product. The phased requirements and acceptance checks are in [V15 player communications](../engineering/WAYPOINT-PLAYER-UPDATES-V15.md).
