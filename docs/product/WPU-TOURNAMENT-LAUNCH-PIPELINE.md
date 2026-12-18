# Waypoint Event Management System launch pipeline

**Powered by OurOwn**

**Delivery order for self-serve tournament hosting and shared platform releases.** The existing backend, team and public rollout documents remain the detailed specifications and test history.

## Competitive development pipeline

This is the shared Waypoint delivery plan. WPU is the first instance and supplies the original free-pilot gates and evidence below. The [full product and technical blueprint](WPU-TOURNAMENT-MANAGEMENT-BLUEPRINT.md) defines the product scope. Start with staffed club tournaments and complex team days, especially in the Asian markets served by the WPU pilot.

Each phase closes with a linked test plan, test data and roles, expected outcomes, evidence from the exact revision, a written decision and remaining limits. Record automated, staging, independent venue and production evidence separately. Publish a release recap with exact steps to reproduce the acceptance run. Numbers marked as targets are proposed acceptance thresholds.

| Phase | Build | Release gate |
| --- | --- | --- |
| 0. Establish the baseline | Inventory capabilities by event type and release scope. Run the current suite and catalogue gaps. Use the same repository, PR workflow and evidence format for all platform teams and tools. | A clean checkout reproduces the suite on isolated fixtures. Record the code SHA, configuration scope and results. Benchmark comparable tasks and field sizes on the applicable incumbent. Start the shared platform inventory alongside this work. |
| 1. Prove free hosting and venue recovery | Complete Gate D. Make setup, entry, check-in and closeout readable without coaching. Improve the shared venue timeline and exception queue. Add court-call delivery and acknowledgement, staff permissions and tested recovery. | Two independent approved hosts at different venues complete fresh, unlisted events and sign off. On a mixed-division day, simulate a court loss and shared-player conflict. Preview, approve and apply a repair with zero started matches moved, double bookings or rest violations. Player, captain, referee and spectator views agree. Resubmit a stale change and check that it is rejected. |
| 2. Paid registration and finance | Use Stripe test mode on isolated HTTPS staging. Add standard division fees, waivers, receipts, waitlist/payment holds, a unified finance ledger, refunds, disputes, reconciliation and organiser settlement. Expand bundled and team checkout after the basic flow reconciles. | Complete, expire and retry payments. Replay and reorder provider notifications. Exercise full and partial refunds, cancellations, limited capacity, one payment for a pair, and a failed payout recovery. Compare registration, receipts and balances with the provider. Require zero duplicate charges or places and an explained balance for every transaction. An owner approves the merchant and refund model, launch countries, support runbook and paid release scope. |
| 3. Full officiating | Build a Head Referee Desk with recruitment, credentials, availability, shifts, breaks, replacements and workload. Add referee practice, a pre-match setup with a frozen ruleset, incidents, penalties and review. Harden offline scoring and handoff. | Assign, replace and reassign officials independently of organiser setup. Exercise a wrong tap, disconnect, stale device, handoff and reconnect through team and standard play. Confirm zero duplicate or lost confirmed points, no scoring by an unauthorised or released device, and verified advancement only after the correct approval. Record and resolve an incident. Review credential and rule scope with WPU officiating leads. |
| 4. Live streaming and broadcast | Add public Watch, external stream assignment, camera-to-court mapping and a read-only fixture score overlay. Pilot OBS on one featured court. Then add multi-court production, health, stale states, sponsor graphics, recording and replay mapping. Add clips and distribution after operator acceptance. | A signed-out spectator finds the right live match and replay. Move a featured match and verify that the camera stays on its physical court, the public page shows the match’s new coverage and the overlay switches only to an authorised fixture. Interrupt video and scoring independently. Check readable recovery states, no unpublished data, no public access to stream keys, and no incorrect score or player names after handoff. Prove one court before multiple courts. |
| 5. Team tournaments and multi-venue operations | Open captain-led team registration with roster eligibility, reserves and imports. Add reusable presets, configurable tie and clinch rules, approved deciding formats, role-specific communications and larger fields. Improve shared scheduling across venue days and multiple venues. | Run a multi-division team day with overlapping players, blind lineups, a deadline, a substitution, a deciding line and a closure. Prove that rules, court allocations, referee assignments, results, exports and sign-off agree. Test the supported size boundary for each preset before advertising it. |
| 6. Federation records and integrations | Approve sanction criteria, cutoff snapshots, ranking rules and reversals. Build versioned award processing, correction propagation, migration and partner data contracts. Keep ratings separately labelled in line with WPU policy. | Refresh a cutoff and ensure open entries still use their frozen edition. Replay a published correction and prove each player, team and partner sees the correct final edition with zero duplicate awards. Confirm fictional events never enter the official ledger. Obtain governance approval before official ranking rollout. |
| 7. Prove the competitive claim | Run equivalent club, mixed-division weekend and staffed team championship scenarios. Assess onboarding, recovery, account and roster migration, cost and operational support. Expand provider and regional coverage where the evidence supports it. | Use the same roles, tasks and field sizes across tools. Report measured outcomes and methodology. Require wins on the workflows WPU plans to market, with no critical integrity or accessibility failures. Revisit any claim where the comparison is incomplete. |

Phases 2, 3 and the first broadcast prototype can progress in parallel after the baseline is established. Enable each separately. Public video graphics depend on the confirmed score feed and fixture handoff. An official paid team launch depends on both commerce reconciliation and team roster acceptance. Larger fields and official rankings have separate release decisions.

## Approved WPU design implementation order

This is the design implementation sequence for the WPU instance. It fits within the competitive development gates above.

| Phase | Build | Acceptance |
| --- | --- | --- |
| 1 | [Clinics, socials and festivals](../engineering/WPU-COMMUNITY-EVENTS-PILOT.md) | Publish three fictional events. Complete capacity, walk-in, attendance and programme update tests. |
| 2 | Branded public event page, identities and sharing | A spectator finds a player, follows a venue change, and scans a printed QR to the correct destination. |
| 3 | Tournament setup, venue operations and team flow | A fresh mixed-format event runs through pools, knockout, shared courts, captain lineups and a delay. |
| 4 | Referee tools and results | Verify toss, conduct, scoring, sync, publication, correction and sign-off under the adopted rulebook. |
| 5 | Organiser People, paid registration and broadcast | Prove cross-organisation privacy, fee reconciliation and stream handoffs under separate release gates. |

## Shared platform delivery

Run these gates alongside the competitive feature pipeline. Run human acceptance on the live WPU site using fresh, unlisted test events. When a second live platform is available, run the same acceptance there with its own data bindings and test identities. A second platform earns release approval through the shared platform gates plus the product gates for the capabilities it enables. The current application and [shared product policy](WPU-TOURNAMENT-MANAGEMENT-BLUEPRINT.md#13-one-shared-tournament-product) are the baseline for both.

| Stage | Build | Evidence to advance |
| --- | --- | --- |
| 1. Inventory and boundaries | Inventory WPU and the first partner instance, their operators, integrations and deployed versions. Define shared modules, supported instance settings, provider contracts and the release record. | Both teams agree on shared ownership, approved platform differences and data boundaries. Produce a release record that ties the running WPU build to its source and identifies the expected contract versions. |
| 2. Live instance acceptance | Start with a fresh test event on live WPU. When the next live instance is available, exercise its host configuration, sign-in and provider adapters with separate test data and credentials, using the same source revision. | Run the same unlisted event lifecycle from registration through sign-off on both live instances. Test unaided 8/88 flows on both. Demonstrate that an authorised user in one instance gains no private event, scoring or financial access in the other. Record the WPU result independently while the second instance is pending. |
| 3. Shared contribution and release | Have the partner team contribute a shared tournament logic change and a UI improvement. Have the WPU team contribute a follow-up that also reaches the partner instance. Test, tag, stage and promote each from GitHub. | Both instances pass the same acceptance checks and show each approved change with their respective configuration. The release record shows the target and actual build for both. A rejected adapter check stops promotion to the affected instance and shows who owns the recovery. |
| 4. Upgrade and recovery | Rehearse a schema upgrade with mixed approved versions, one delayed deployment and a recoverable failure. Test a release while a fictional event is already running. | On both instances, verify that confirmed matches, results and event rules survive the rollout, rollback or recovery. Confirm provider retries create no duplicate sporting or financial transactions. Link the health and recovery evidence to both release records. |
| 5. Repeatable onboarding | Document how to register a new instance, run conformance, set rollout windows, track version gaps and respond to failures. | A platform team repeats onboarding from the guide and completes a shared release. Publish the owner and upgrade window for every supported instance. Record and close rollout exceptions. |

After each stage link the revision, release record and environment, list what passed per platform, and give exact human retest steps, blockers and the next gate. A common repository is in use. The independent second instance and automated cross-platform promotion still need their own proof.

### Two-instance rehearsal

Run the [two-instance acceptance](../../.github/workflows/waypoint-instance-proof.yml) check on the PR before provisioning a hosted partner instance. It tests one production-mode Next build under the default WPU configuration and the Waypoint Partner Sandbox configuration. Each process uses its own local D1 store, session credentials and fictional accounts. The partner name appears in the signed-in Event Studio header. The existing identity and registration flows run on both instances using local verification codes.

1. Check out the Waypoint sprint PR revision with Node.js 24. Run `npm ci` and `npx playwright install chromium`.
2. Run `npm run build`, then `node scripts/waypoint-instance-proof.mjs`. Use `WAYPOINT_PROOF_PORT=3220` to choose a different pair of consecutive local ports if needed.
3. Check that both organiser lifecycles reach signed closeout and that both instances accept their own session and reject the other instance's session and event URL. Expect `Two-instance Waypoint acceptance passed.` at the end. All mutations are to freshly seeded loopback fixtures, and each process removes its local D1 store when it exits normally.

This rehearsal verifies application behaviour under two configurations. Human acceptance takes place on the existing live site using a new unlisted test event with free entry, fresh fixtures or consenting testers, and official ranking and payment activity excluded. Keep Manshi Cup and Harbour out of the run. Follow the [role-by-role guide](../engineering/WPU-TOURNAMENT-LAUNCH-TEST-GUIDE.md). For cross-instance acceptance, repeat those steps when a second live operator has its own independently configured deployment, authentication, data and provider credentials. Two events on one deployment provide event-level isolation evidence.

### 8/88 checks at every gate

- Ask a first-time operator to find the next action, explain what it changes and tell whether it succeeded. Run the same check for a player, captain, referee and spectator where the phase affects them.
- Test small-screen use, enlarged text, keyboard navigation, clear focus and readable states without colour. Keep advanced settings available through labelled disclosures and presets.
- Use spotty venue connectivity, multiple authorised devices and real-world disruptions in acceptance. Preserve confirmed records and show what can safely be retried.
- Use fresh fictional or consenting test events. Preserve Manshi Cup and Harbour. The finance sandbox uses test funds, and test sporting records stay outside official rankings.

### What to measure against incumbents

The competitive baseline includes integrated streams and referee services from [Baseline](https://baseline.my/about), dispatch, scoring and finance from [PickleballTournaments.com](https://pickleball.com/docs/en/article/what-is-pt-court-desk-and-how-does-it-work.html), simulation and player operations from [Pickleball Den](https://pickleballden.com/tournament), automated team and recurring formats from [Swish](https://swishtournaments.com/help-center/), and club-native registration from [CourtReserve](https://help.courtreserve.com/en/articles/15887945-beta-status-introducing-courtreserve-tournaments). The specialist benchmarks are [Pickleball Officials](https://pickleballofficials.com/referee-guide), [USAP referee development](https://usapickleball.org/referee/), [PickleBoard broadcast graphics](https://www.pickleboard.cloud/features) and [PlaySight video](https://playsight.com/our-sports/pickleball/).

Capture organiser setup time, unaided task completion, entry completion, settlement discrepancies, interruptions needing staff help, court idle time, minutes to recover from a deliberate disruption, scoring discrepancies, and time to find the correct court or feed. Report the sample size and distinguish published capabilities from observed results. Start with two unaided hosts and a signed-out mobile spectator, then set speed targets from the baseline trials.

## Launch target

A first-time organiser creates a verified WPU account, saves and rehearses a private event, publishes a free tournament after first-host approval, and runs it to verified results without WPU staff driving. Players enter and find their next court, captains manage lineups, a referee scores one match point by point, and spectators follow from one public link without signing in.

Initial format candidates are free singles and doubles round robin or pools into knockout, plus one proven club team pools-into-knockout preset for approved hosts. A format is advertised only after the full lifecycle passes for that format. Initial public access is to event pages, not unrestricted publishing. Hosting access, event publication, opening entries, Go Live, and official ranking eligibility are separate decisions.

## Release order

| # | Workstream | Delivery and completion gate |
| --- | --- | --- |
| 1 | **Preserve Gates A and B** | Keep the shared court board, conflict checks, player and captain updates, public schedule and venue screen. Keep WPU name/Passport search, manual or spreadsheet organiser entry where supported, public Passport entry, doubles partner confirmation, waitlist claims, private captain deadlines and approved reserves, and assigned scoring with safe retries. **Evidence:** Gate A delay verified in live Harbour. Gate B deployed and the complete fresh-event handoff passed in isolation. A rehearsal with invited participants on a fresh live event remains open. |
| 2 | **Gate C — results and closeout** | Verify and publish singles, doubles and the supported team preset in one event. Correct a published score with a reason, preserve the old public edition until explicit republication, block unsafe bracket changes after play begins, reconcile exports and eligible Passport records, and require fresh closeout sign-off. Confirm test events never award official points. **Exit:** public results, advancement, audit and downloads agree after correction. |
| 3 | **Self-serve organiser setup** | Verified WPU account → organiser application → WPU admin approval → organiser dashboard → private draft → setup and rehearsal. Add venue, dates/time zone, courts, division presets, entry windows and capacity, staff invitations and revocation, owner recovery, first-host review in Tournament admin, and a clear next action when blocked. Replace per-event engineering toggles with scoped product permissions as needed for this cohort. **Exit:** a new organiser creates and rehearses without staff help, sees only their events, and cannot accidentally publish, open registration or start play. |
| 4 | **Public event and player journey** | Give each event one shareable mobile page. Before play, lead with entry and event facts. During play, lead with schedule and courts. After play, lead with verified results. Make discovery, venue directions, division eligibility, Passport sign-in return, partner confirmation, waitlist, withdrawal and My next match straightforward. Make confirmed changes consistent across public page, venue display, Passport and Captain Desk. Scope confirmations and urgent changes, and distinguish permission to send from what is visible on the site. **Exit:** a new player enters and finds the correct court, and a signed-out spectator finds the schedule or result without coaching. |
| 5 | **Point-by-point officiating** | One authoritative match record for live rally scoring and completed-game reports. Start with supported singles and doubles rules. Track score, serve, server and service side, side-out or rally scoring as configured, win-by-two, game end and match end. Use match-scoped permissions, one active scorer, visible undo and audit, retry without duplicates, clear local vs synced state, explicit device handover, and desk verification before advancement. Feed public views only confirmed live scores and distinguish those from verified results. **Exit:** a referee completes a doubles match on a phone through a wrong tap, connection loss and device handover, with no missing or duplicate rally. |
| 6 | **Operational readiness** | Rehearse and operate a whole venue across courts, divisions and days. Test shared players and rest, overruns, court closures, concurrent staff edits, no-shows, walkovers, withdrawal or cancellation, substitutions, reconnect, audit, backups and recovery. Give the desk clear blockers and confirmed change previews. Add scoped support tools, monitoring, rollback and a short match-day checklist. **Exit:** recover from an outage or late court without double-booking a player, changing a started match, or needing a database edit. |
| 7 | **Gate D — invited pilot to self-serve hosting** | Run the full workflow with named roles in a fresh, unlisted live test. Then a second organiser at a different venue runs and closes a fresh supported event without coaching. Start with approved hosts and publicly reachable event pages, then widen publication to standard free events when review, abuse handling and support work. **Exit:** a first-time organiser and their staff finish the day unaided, the referee passes the scoring drill, and a spectator follows the event without an account. |
| 8 | **Formats and deeper teams** | Expand verified live formats, including standalone single elimination and double elimination with byes, walkovers and bracket reset. Extend point scoring to lines within team ties, then public team enrolment, team roster imports, configurable divisions and qualifiers, clinch rules, rotating shoot-offs and larger fields. **Exit:** each advertised format, preset and field-size limit works from entry through match day, correction and closeout. |
| 9 | **Paid events, rankings and ecosystem** | Track independently. **Commerce:** payments, receipts, refunds, disputes, reconciliation and organiser payouts. **Official sporting records:** approved sanction tiers and points, audit, correction, reversals and a separate team ledger. **Distribution:** federation and partner integrations, exports, scoped APIs/webhooks, scoreboard overlays, stream links and broadcast. **Optimisation:** better scheduling and advisory automation after measuring real organiser needs. None of these expands hosting or sanctions automatically. |

Gates 2–7 define the first free self-serve release. Interface design for steps 3 and 4 can progress alongside closeout, then ship as a single organiser-to-player journey. Later workstreams do not block the first free launch, and each is released only after its own acceptance. The managed pilot supports multiple free singles and doubles divisions, including mixed doubles, with round robin, round robin plus knockout or standalone single and double elimination, and one configurable team division per test event. Managed test events can run a ranking cutoff against an organiser-entered fictional snapshot. The track and date must match the published cutoff, and both doubles partners must qualify independently. Official eligibility still requires an approved WPU snapshot. In managed Open Doubles, the saved starting-score rule applies at the beginning of every game. The first server starts on the right and the handicap adds no service rotations. Double elimination routes verified winners and losers, and requires a final reset if the losers’ bracket entrant wins the grand final. Assigned referees can score both standalone elimination formats point by point in the managed pilot. The organiser verifies the result before advancement. In managed test events, organisers can assign a referee to each team line and verify each report before verifying the tie. Its share link is unlisted and its results do not enter official sporting records. For the pilot, completed-score reporting remains available and the organiser records any deciding game for a tied fixture.

## First organiser walkthroughs

The approved pilot dashboard starts empty. It never creates a tournament or loads a sample. **Create your first tournament** starts a real private tournament draft. Reopening the tournament brings the organiser to a guide that reads saved publication, entry deadline, draw, courts, rehearsal, scores and sign-off state. The guide points to the real controls and makes no changes itself.

Doubles and team events have separate walkthroughs. The doubles flow supports partner invitations and confirmation. Teams have a separate captain link, roster, deadline, substitution and result-publication flow. Before widening hosting, run that path with independent captains on a fresh unlisted test event. Existing events and format access are unchanged.

## 8/88 acceptance and release discipline

- One obvious next action per role. Use plain labels and large touch targets. Do not rely on colour alone. Check phone, desktop, keyboard, visible focus and large text or zoom.
- Tell people exactly why they cannot continue and what they can do next. Distinguish preview, saved privately, public, running, pending verification and verified.
- Use one source of confirmed schedules and results. The spectator view needs no account and never receives private notes, eligibility details or unpublished lineups.
- Use dedicated fictional or consenting test participants and a fresh acceptance event when the scenario needs it. Never use Manshi Cup as a test fixture. No official points for test events.
- After each step, record what shipped, source or release links, what passed in isolation vs live, exact retest steps, remaining blockers and the next phase. A merge or deploy does not count as an uncoached human pass.

## Acceptance and test instructions

Use the [launch test guide](../engineering/WPU-TOURNAMENT-LAUNCH-TEST-GUIDE.md) for the current isolated checks and the human pilot walkthrough.

## Start here

**Next launch decision is the first invited live rehearsal, step 7.** Gates A–C and the invited first-host and scoring paths have automated evidence in the test guide, but the four-person workflow still needs independent human sign-off. Run a real mixed-division pilot with free singles and doubles, then run independent team acceptance before advertising team publishing. Keep any later format or commerce work scoped separately so it cannot turn on public hosting or official records.

References: [Harbour whole-event evidence](../engineering/WPU-TOURNAMENT-DAY-ACCEPTANCE.md), [Gate B runbook](../engineering/WPU-TOURNAMENT-GATE-B.md), [backend roadmap](../WPU-TOURNAMENT-BACKEND-ROADMAP.md), [team delivery](../WPU-TEAM-TOURNAMENT-DELIVERY.md), [public rollout](PUBLIC-TOURNAMENT-ROLLOUT.md), [official score reporting](../engineering/OFFICIAL-SCORE-REPORTING.md) and [ranking policy](RANKING-POLICY.md).


### Guided setup and scoring acceptance

The guided organiser flow begins in Prepare and hands off to Courts after Go Live. Practice can be opened from court planning. Match scoring presets and per-stage rules are configured with the format and qualification rules. Standard and team match-line scorecards use the selected game target, margin and cap in both completed-game reports and rally capture. For this rally format, the rally winner scores and serves next. The acceptance run must cover private rehearsal, organiser launch, assigned official submission, verification and publication on a new unlisted event. Independent first-time organiser and referee acceptance is a separate gate.


### Get ready and Match day interface acceptance

The managed organiser workspace uses two stages. Its start screen shows the next task and keeps secondary tasks under tools and sharing. Venue setup owns court identities and opening hours. Match-day scheduling uses saved open court IDs, checks division and player conflicts, previews the booking batch and applies only the reviewed plan. The guided organiser pilot adds a single recommended slot, a batch proposal for waiting singles and doubles fixtures, and a shared-player division summary. The scheduler uses saved venue hours and rules, preserves existing batch bookings, and applies changes after confirmation. The managed Schedule workspace keeps court setup, booking and publication together before play, with the same board during Event day. Organisers can publish a provisional division programme before releasing detailed fixtures. The [Schedule workspace acceptance](../engineering/WPU-TOURNAMENT-LAUNCH-TEST-GUIDE.md#schedule-workspace) covers mobile review, Player Passport and spectator visibility. Manshi Cup uses the approved phone and desktop court-board layout with one review action, tap-to-move match details, and a court-level delay preview. Record an independent organiser and referee run from setup through score verification with no coaching before accepting the redesign.


### Court board navigation and knockout controls

The Court board opens from its own workspace tab and from the overview action. Venue setup stays available under More and returns to the board after saving. Validate both routes on phone and desktop. The board keeps the existing schedule, move and delay checks.

For pooled singles and doubles, verify the optional four-pool A–D / B–C crossover and validated manual swaps in random draws. Organisers can save adjustments to a locked opening draw before its fixtures receive bookings or officials. Verify that pool entry labels and knockout place labels have distinct meanings and that match codes survive rescheduling. Team knockout draw adjustments use a separate competition engine and have their own acceptance gate.

The whole-event recommendation runs a bounded search across saved venue days and division windows. It tries more than one fixture order when the first pass cannot cover the event and checks the chosen proposal again before saving. For full pooled singles and doubles brackets, it reserves knockout slots before qualification and conservatively checks potential participants. Entry feedback describes the player's existing entries covered by that proposal. It does not promise additional entries or exhaustive feasibility. The acceptance fixture covers three days, eight courts, four divisions, 94 people and 98 bookings, including an intentionally constrained venue plan.


## Waypoint Experience visual fidelity and venue foundation

See [Experience 2.1 Phase 1B](../engineering/WAYPOINT-EXPERIENCE-2-1-PHASE-1B.md) for the approved staged visual-readability and reusable-venue work, isolated acceptance, and subsequent screen parity gates. Preserve the existing photographic organiser home and real event data; do not treat design-layer styling as complete blueprint implementation.


## Revised Event Day acceptance sequence (2026-12-17)

Keep the graphical Event Studio lobby, WPU instance colours, player avatars and all existing event records/policies. Reuse the existing Waypoint APIs and verification boundaries; no automatic official publication.

1. Unified Event Day: match-level court assignment, scoring, official report review and explicit division publication without required route changes. Start with singles/doubles; preserve existing Results, Draw and Courts as optional views. Follow through with a team and shared-event operation review.
2. Division setup and standalone/pool/team placement-match rules, discoverable before drawing; show bronze playoff cost and actual qualification paths appropriate to each format.
3. Provisional administrator podium and verified public podium/award mode, including correct placement semantics and category publication.
4. Conflict-aware shared scheduling and delay recovery, stable court/day/filter context.
5. Referee, captain and team operator handoffs; verify and correct scores inside the operational workspace.
6. Full desktop/mobile visual parity, overflow/accessibility checks and independent 8/88 trials.
7. Fresh isolated singles/doubles/team/odd-entry/round-robin/multi-division tournaments; record exact-head test evidence and verify WPU deployment before requesting human acceptance. Existing production events are read-only.


### Phase 5A — direct actions and division navigation (2026-12-18)

- Put division selection in a dedicated band before workflow navigation. For two to four divisions, show full-name, one-tap choices, with the current choice indicated visually and programmatically. Larger events use the prominent native selector. A shared court board remains event-wide rather than secretly filtering the programme.
- Event Day publication, registration and scoring status labels are controls: open the publication review, relevant registration management/settings, and the scoring readiness checklist or match desk. Incomplete scores focus the outstanding match list (or the next draw, if qualifiers are pending). Outstanding court assignments open a focused list for the selected division, with explicit return to the full board.
- These navigational actions cannot publish, authorise live play, schedule or save a score; they reuse existing review and revision-protected commands.
- Acceptance: fresh synthetic Harbour and Manshi mobile/desktop journeys test 44px choices, selection synchronization, unchanged workflow context, keyboard focus, safe publication review, locked/live scoring status, and no horizontal overflow. Production deployment and independent organiser acceptance remain separate gates.
- Continue with shared scheduling/delay recovery, officials and captains, full graphical parity/accessibility, then complete fresh-event and independent 8/88 acceptance.

### Phase 5B — shared graphical court board (2026-12-18)

- Use the same graphical **Court cards** presentation wherever the existing all-division/shared schedule is available, regardless of whether the event has the legacy imported-event design flag. The visible court/day selectors and **Detailed timeline** use the same live snapshot and retain selection across views.
- Show saved bookings even without venue opening hours; identify missing hours instead of implying that booked courts are unavailable. In match-day mode open the eligible match desk directly, or select a booking for its code, division, delay and move actions. Use player labels and WPU host colour roles.
- Retain the detailed timeline, advisory/start map, rehearsal, Harbour-only setup controls and manual booking fallback. Suggestion, drag-preview, team-delay and scoring access are still governed by their existing permissions and server validation. No API, data or publication-policy migration.
- Automated gates: fresh synthetic Harbour team and individual bookings, multi-day Manshi-style singles/doubles, imported and managed events, mobile and desktop day/court retention, preview before mutation, no horizontal overflow, and immutable real-event records. Full selected-division screen parity and independent 8/88 acceptance are subsequent gates.

### Phase 6A — referee and captain next actions

A referee with a match in play sees it first. Otherwise a freed court with a score still needed (including a returned report) takes priority over a future assignment. The featured card opens the existing score editor directly, while a saved unsynced report remains the first priority. The referee sees only server-assigned matches. A captain sees unresolved, still-open lineup tasks first, ordered by deadline, with a selected-position count throughout editing. The confirmed schedule remains available when not editing. Use host brand tokens, readable headings, existing player identity labels, and 44px touch targets on the role desks. The existing revision, assignment, lineup visibility, deadline, reserve, scoring receipt, device and verification rules are unchanged. Independent first-time human acceptance remains a release gate separate from isolated tests.

### Phase 6B — organiser match handoff

A scheduled individual match that already permits official controls exposes **Official** alongside Score and Change court in its existing match panel. The same assignment, scorer-device and desk-flag commands are rendered directly, without the collapsed disclosure below the score form; team line controls retain their existing behaviour. When an official report arrives, existing Scores to verify and match review actions open receipt-bound verification or return-to-official in the same workspace. No change to eligibility, launch locks, assignment permissions or scoring/publication policy.

Next visual gate: remove redundant instructional panels and headings from the court workspace while preserving prominently visible live-launch safety and actual next actions. A production Harbour desktop inspection at 1363 × 936 located the first court card at document y=1383; the primary operational controls should become visible much earlier without shrinking touch targets or text. Measure on phones and desktop in both compact and long-name fixtures, retain safe rehearsal and publishing, and make the running release discoverable without relying on memory or browser cache.

### Phase 7A/7B — direct match action across court presentations

- During Event Day, activating a ready booking in either Court cards mode or the detailed timeline opens the existing individual or team match desk immediately. The fixture itself is a keyboard-operable action. In Prepare, a movable booking with available court hours opens the existing placement preview; keep unresolved/locked fallback intact; no implicit launch, draw lock, official assignment, result or publication.
- Show recorded match outcome and scoring format, division, day/court and progress inside the existing individual score/official/court panel. Keep delay and finish estimate directly available where relevant. Match options retains the code, stream, review court move and division actions through the board's existing preview flows. Team lines open their existing desk and show the score editor after authorised start; verification and correction reason remain required.
- Overview, focused pool, official knockout ladder and double-elimination fixture titles open the existing match control. Preserve the mandatory verification and revision-protected server commands. Do not enable edits to locked results.
- Optional Phase 7C slice: Save & next for ordinary scheduled individual scores when another eligible match on the same court/day/stage exists; never start or submit that next match automatically. Plain Save retains existing closeout behaviour. No cross-division, correction or official-receipt automation.
- Continue with full team/role workspace parity, team and cross-division rapid entry, 320px/enlarged-text/keyboard acceptance and the complete fresh-event and independent 8/88 trial before Phase 8 sign-off. Treat CI, running instance revision and human acceptance as distinct evidence.

### Phase 7C — rapid scoring across divisions

The shared Court Board suggests the immediate next unscored booking on the same court and day, including singles, doubles and team lines. Save & next is an opt-in button with the announced opponent/line, division and scheduled time. A successful score is written once through the current desk; then the board is fetched again and the announced target must still be next and eligible. If the schedule changed or could not load, preserve the saved result and stay in the current desk with a clear message. Never bypass an unresolved or referee-owned booking, ambiguous same-time booking, lineup lock, substitution review, correction, custom rules, launch or tie verification. The next match is only opened, never automatically started, scored or published. Plain Save and division-local scoring remain available. Team score queue from a court booking uses exactly the same transition and explicit start gate. No database migration or protected event mutation.

### Phase 7D.1 — captain and referee action-first parity

The referee assignment identity is an actionable card with the shared player avatars and operational data typography. Activating a court-free match without a held scorer device opens the existing result form directly, whether from the recommendation or assignment list; upcoming matches still require explicit start, and receipt/device/permission guards remain unchanged. An eligible captain's tie identity opens the existing lineup editor directly; locked or expired ties remain informational. Retain explicit labelled buttons for discoverability, leave private lineups/substitution permissions intact, and carry WPU-hostable shared colours, visible focus and touch targets into both role pages. Reflow the role score form for narrow/enlarged layouts rather than shrinking names. This is the first visual-parity slice; player/spectator and complete independent 8/88 sign-off remain separate.


### Phase 7D.2a — compact shared court operations

Give Court cards and Detailed timeline one compact, stable board heading and presentation switch. Keep the venue, day and court filter, Plan schedule/Match day, rehearsal and venue tools, actionable scheduling job and textual status legend without a second oversized event header or repeated date. Match day uses the same existing shared schedule and direct match desk. Display the real launch readiness and public page status, retain all blocking guidance, and suppress only repeated actionless court guidance and division-specific progress on the event-wide shared board. Preserve 44px touch targets, flexible text, visible focus and existing preview/confirmation and permission boundaries. This organiser slice precedes player/spectator visual parity; it is not human 8/88 sign-off.

### Phase 7D.2b — direct public match search

On the published match-day schedule and venue court board, allow a spectator to find a booking by its published code, division, court or already-public team label. Search by these visible values only; pass no internal player IDs, internal booking keys or personal schedule history into the client component. Day and court filters appear when there are multiple options. Filtered rows show their actual match state and live-score disclaimer instead of relabelling a later booking as Up next. Clear restores the full board and returns focus to search; refresh keeps the selected filters. No registration, ranking, sporting or publication-policy change. Player Passport personal schedules and its identity permissions stay separate.
