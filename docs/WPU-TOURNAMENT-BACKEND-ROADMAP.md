# Tournament backend and completion plan

For current launch sequencing and evidence, use the [WPU tournament launch pipeline](product/WPU-TOURNAMENT-LAUNCH-PIPELINE.md). This document retains the detailed engineering and pilot history.

## Current coverage

Discipline and draw format are separate dimensions. Registration and a visible rehearsal are not proof that a format can run live.

| Discipline | Setup and entries | Verified live run coverage |
| --- | --- | --- |
| Open, men’s and women’s singles | Setup and Passport entries for supported open entry rules | Round robin and pools + knockout tested end to end through the default-off singles API. The Live desk uses the singles API on enabled events. |
| Open, men’s, women’s and mixed doubles | Setup, Passport entry and partner confirmation | Live run service supports eligible pools + knockout and free round robin. Straight single and double elimination are not live paths. |
| Team | Setup and fictional rehearsal. Private pilot API adds Passport rosters, captain submissions and organiser operations for one six-team format | No public team entry, team result publication, or ranking awards yet. |

Eligibility and payments have their own restrictions. Setup exposing a candidate format, ranking cutoff or handicap rule does not make it operational.

## Singles backend acceptance

The same tournament run, fixtures, standings, qualification, court and publication code serves singles and doubles. The locked entrant represents one verified event entry. A singles entrant has a single Passport player and no partner, while a doubles entrant uses the confirmed pair. Stable participant IDs drive the shared court and rest checks. Existing `pairs` fields are retained as compatibility names for the workspace and older saved runs.

For the isolated test environment, set `WPU_SINGLES_RUN_ENABLED=true`. Authenticated organiser reads and commands use `entrantKind=singles` on the existing Run API (query string for GET, JSON for POST). Requests without the selector behave exactly as the existing doubles workspace. Public result verification and explicit republication use the existing workflow. Singles results produce no provisional ranking points. Disabling the organiser pilot does not retract results that were already published.

Run `npm run build` then `npm run solo:tournament -- --verify-singles`. The sandbox covers open, men’s and women’s registration, category and age checks, shared court scheduling, both supported formats, corrected standings and finalists, Passport records and result republication. It reopens the saved database before confirming corrections. No schema migration is required.

## First organiser rollout

The existing Event Studio desk now discovers both singles and doubles when singles is enabled. For the first real pilot, set the Worker variable `WPU_LIVE_SINGLES_EVENT_ID` to the approved event ID. This enables one event, without requiring the global QA flag. Standalone knockout and the private team pilot remain separate. Free pools into knockout is the recommended first live format.

In **Prepare → Courts**, save the venue's event days, court names and opening hours in the first plan. **Live → Courts → All divisions** shows bookings by date for the eligible singles and doubles divisions and has an assignment queue for matches without a court. Choose **Assign court** or **Move match**, pick a day, a venue court and a start time, then preview and confirm. The booking stores the court's venue ID separately from its display name and the exact local date. The board and players' next-match cards resolve a renamed court by ID. A venue court with live bookings cannot be removed or replaced with a different ID. Older name-only bookings still display on their original event date. A rename that would detach them is blocked until they are linked to a venue court through the shared schedule.

**Prepare → Courts → Preview schedule** opens a private Rehearse run for the selected saved court plan using expected entries. No setup step is required. Use **Change inputs and rerun** for confirmed entrants or a fictional overlap stress test. Edit the match length and minimum rest in whole minutes and set venue availability directly in **Prepare → Courts**. The default preview applies the entered timing to all divisions. Saved division timing is optional, and day/time constraints still apply. The preview shows which timing each division used. The preview uses one allocator for all divisions, respects reservations and division windows, checks shared-player rest, and labels provisional knockout slots. Use fictional overlap to stress-test without registrations or confirmed entries to check known players. A possible clash is not a confirmed booking. Matching round-robin pins keep their time; a pin for a different field is held as a court reservation in the preview only. The older editor remains available for previously saved round-robin placements.

The selected rehearsal court plan, entry mode, expected counts, match duration, rest, stress test and timing override preferences are remembered per event in the same browser. A refresh can return to setup with those values filled in; practice scores and individual moves are not saved. Use **Keep settings in the private court plan** to save supported venue and timing settings to the event draft for use on other devices.

The draft preview does not write bookings or publish anything. For real fixtures, use **Live → Courts → All divisions → Rehearse across divisions** to privately stage and apply a reviewed batch. A simulated draw is never imported as the real draw.

A delay still moves only the selected court's affected block on that day. It can offer checked alternatives when blocked. Conflicting bookings, court closures, player overlaps or insufficient rest, out-of-order rounds, and stale reviews cannot apply. Started and scored matches stay locked. Bulk generation remains per division and can target a chosen event day. The shared board does not automatically build a full multi-day draw. Private team fixtures still use their existing separate controls.

The pilot does not create or publish a real event on deployment. Choose a WPU organiser and real event before setting the variable or opening entries.

## Standalone single elimination

Opt in only in the test environment with `WPU_STANDALONE_KNOCKOUT_ENABLED=true`. The Run API requires `format=single-elimination` and the registered division must use that format. Free fields of 2–64 entrants are supported. Singles additionally needs the singles flag and `entrantKind=singles`. Existing Event Studio discovery stays unchanged.

At roster lock supply `confirmed: true` and `seedOrder` with each checked-in entry ID exactly once, ranked strongest first. The server records the draw, distributes byes in seed order, and schedules and scores only real matches. Walkovers advance the winner, corrections to earlier rounds are blocked once a later round starts, and the current public result changes only when the corrected edition is republished. No ranking awards are issued for this pilot.

After building, run `WPU_QA_NATIVE_D1=1 WPU_QA_KNOCKOUT=1 npm run solo:tournament -- --verify-singles`. This uses the local Cloudflare D1 runtime with temporary, reopenable storage, never the production database. Native D1 is also exercised by the private team journey using `WPU_QA_NATIVE_D1=1 npm run solo:tournament -- --verify-private-team`.

## Private pilot API

No Event Studio UI change. The flag `WPU_PRIVATE_TEAM_PILOT_ENABLED` is off by default. Apply `database/wpu-private-team-tournament-v1.sql` only to the intended test database before enabling it there. The pilot does not require production schema or data changes.

The authenticated endpoint is `/api/event-studio/private-team`. GET takes `event`, an existing draft ID. Mutation commands use same-origin JSON with `event`, `action`, and expected `revision`. Start with revision 0. Joining by secret does not require a read of the private event or an expected revision. Commands still commit against the revision loaded by the service, so a competing join can retry after a conflict.

- Organiser creates the run against an unpublished draft with an event date. It starts with the six practice team labels. Generate a team invitation and distribute it to the intended players. The invite is returned once, stored only as a digest, replaced on rotation, and removed at roster lock.
- Authenticated players join with verified Passports. The organiser appoints a registered captain and checks in each team. Roster lock verifies every team can fill the fixed five match slots. Captain permissions are tracked at the team level and are checked on every submission.
- The organiser locks both lineups, books courts, starts matches, enters scores and verifies fixtures. A conservative pilot scheduler reserves non-overlapping fixture windows, including player rest. It is not an optimiser or a multi-division scheduler.
- Six verified pool fixtures unlock crossover semifinals. A correction to a locked pool score first records the old and proposed draw for organiser approval. If it would change the draw after knockout play has started, it remains blocked for review. The pilot permits dismissing the proposal, not overriding a started bracket.
- Saved state is an append-only, revision-checked edition. It never publishes through the tournament results or rankings routes.
- An organiser may set, replace or clear one HTTPS watch URL for each of the three pilot courts. Stream links are private organiser metadata. The backend does not fetch, embed, or validate playback of a stream.

Acceptance command after building locally:

```sh
npm run build
npm run solo:tournament -- --verify-private-team
```

This exercises real authenticated HTTP handlers with test Passports against a temporary, disk-backed SQLite database using the application's D1 query shape. It reopens the database mid-run and after the final. Tests cover role boundaries, private visibility, concurrent edits, court reservations, correction that changes qualification, the downstream lock, stream metadata and a verified final.

## Shared courts pilot

Opt in only in the intended test environment with both `WPU_SHARED_COURTS_ENABLED=true` and `WPU_PRIVATE_TEAM_PILOT_ENABLED=true`. This uses existing tournament, schedule and private team storage. No new migration or visible Event Studio changes are included. The shared read model is `run.courtBoard` on the private team endpoint for the organiser. It lists reservations in event-local date/time order, with the current watch link inherited from the assigned court. It does not expose Passport IDs or stream links to captains, players or public pages.

- The same event ID is required. For this pilot, use numbered court names such as Court 1 in singles and doubles. Team courts are Court 1–3. If a division uses a non-numbered label on a day with bookings in both modes, checks fail closed until the courts can be identified. Match court occupancy also includes booked knockout slots before their players are known.
- New bookings, moves, lineup substitutions, match starts and newly resolved knockout entrants are checked against other divisions for court occupancy and shared-player rest. A start also checks for another match still in play. Recorded finishes are handled by the recovery flow below.
- Live schedule, team edition and saved plan revisions protect writes against stale checks. When an organiser sees a conflict, choose a different slot and retry. A team organiser can send an optional `day` (offset) and `start` (local minute) on `schedule`, or send `move-match` with `fixture`, `match`, `court`, `day` and `start` for an upcoming team match. This validates and records moves, but does not automatically reshuffle the day.
- The private team run must first be created on an unpublished event. Normal publication and entry setup may then open the individual divisions on the same event. Team fixtures and streams remain private even then.

Run after building:

```sh
WPU_QA_NATIVE_D1=1 WPU_QA_SHARED_COURTS=1 npm run solo:tournament -- --verify-private-team
```

This extends the private team journey with real local singles and doubles entries in the same event. It checks court and player conflicts across formats, a concurrent slot claim, running-match locks, stream assignment on move, and visibility boundaries.

### Late-court recovery

With shared courts enabled, the first played score for a started match records the server time as its finish. A later correction does not reset the rest clock. Walkovers and older results without a finish are not assigned invented timestamps. When a match is still in play, its court and players remain unavailable even after its scheduled end. The next match checks elapsed rest against the greater of the two divisions’ configured requirements.

For a private team fixture, send `action: "shift-court"` with the first upcoming match, fixture, current team revision and a delay of 1–180 minutes. Set `preview: true` to return the before/after schedule without saving. The preview shifts only that fixture’s upcoming matches on the selected court and day, and validates them against all bookings and actual rest. To apply the same move, send `confirmed: true` and the returned `receipt`. A changed division or venue plan invalidates the receipt. Started and scored matches are never moved. The preview does not automatically rearrange other divisions or notify players.

This is backend only. Finishing is recorded when the score is first saved, so late score entry extends the apparent rest period. Public results do not include the new operational timestamps. The shared native-D1 acceptance command above uses an isolated clock to run through the overrun, rest, and confirmation without a real waiting period.

## External registration bridge (proposed)

After the match-day sign-off, add [external registration import and later claims](product/EXTERNAL-REGISTRATION-AND-CLAIMS.md) as a parallel track before expanding live formats. Ship CSV/manual entry and run a complete event first. Follow with verified Passport claims and a review queue. Add ranking reconciliation and provider integrations only after claims are reliable. Imported players are event entrants, not automatically created accounts.

## Release milestones

Advance on acceptance, not calendar dates. Keep the real Manshi Cup private unless its organiser explicitly chooses to publish or open entries.

1. **Run one complete event.** The Manshi regression uses a fictional event, eight singles entrants, eight doubles pairs and two shared courts. Both divisions use pools into knockout, with the global singles flag off. It opens entries only in the loopback sandbox, exercises Passport and partner confirmation, blocks early roster lock, checks cross-division court and shared-player conflicts, and finishes both divisions through verified results. The singles path changes a qualifier before the knockout is locked, then corrects a final after publication and verifies the old edition remains public until republished. Browser coverage checks both divisions on the organiser’s court board at phone and desktop widths.
2. **Run tournament day reliably.** Keep the event-wide booking overview, then build stable court identifiers, venue-wide and multi-day scheduling, cross-division delay impact, staff permissions, and safe retries for simultaneous work or unreliable connectivity. The shared Live board now supports identity-stable venue courts, bookings across days, and checked delay alternatives. The private whole-event preview now shares dates and courts across formats. Live bulk generation is still one division at a time. The Live board supports confirming a reviewed batch across divisions. Concurrent staff operations and private team integration remain separate work.
3. **Expand live formats.** Promote standalone single elimination after organiser acceptance. Add double elimination with explicit reset, byes and walkovers. Bring team rosters, captains, substitutions and fixture verification into the live lifecycle. Rehearsal support is not a claim of live support.
4. **Close and audit events.** Align verified results, correction history, operational exports, Passport records, and ranking awards and reversals. Keep payments and public team entry gated until their own full journeys pass.
5. **Redesign Event Studio coherently.** Use one settings editor, a shared Prepare/Rehearse/Live structure, an operations board, mobile scoring and player next-match views. Verify with an uncoached organiser and scorer. Fix confusing locks, save states, and other errors that could affect operations before this redesign.
6. **Expand beyond the pilot.** Prove a different organiser can run and close an event at a different venue before expanding the supported size, payments or disciplines.

### Next release gate: from rehearsal to staffed match day

The organiser’s knockout ladder shows the proposed venue-local date and time, the allocated court, and the recorded start separately. Rehearsal never supplies an actual start. Live displays the server’s existing match-start record in venue time; the future referee interface should use that same authenticated action.

1. **Review and apply one live schedule.** In Live → Courts → All divisions, open **Rehearse across divisions**. Start from the current Live fixtures, assign or move up to 100 upcoming bookings across dates and divisions, then review and apply them together. Court availability, rest and bracket ordering are checked server-side. A stale or conflicting batch cannot partially apply. This does not import simulated entrants, lock draws, or publish results.
2. **Prove the organiser workflow before adding modules.** The organiser runs check-in, draw locks, court delays, scoring, publication and corrections from the existing workspace. Verify exports, Passport records and awarded points, then expand live formats. The referee desk is a later module, not a dependency for this release.
3. **Prove the whole day.** Run singles and doubles across shared courts and more than one venue day using only the organiser workspace. Verify the start displayed in the ladder, publication, score correction and the resulting Passport history before claiming broader live-format support.

For the independent organiser pass, use the fictional [Match Day Test Cup](engineering/MATCH-DAY-SIGNOFF.md). Verified matches CSV and the private organiser audit are available by division after publication. They do not change the public result or rankings.

### Manshi regression command

Run after building. The browser option uses Playwright Chromium. The fixture writes only to temporary local storage and never calls a production WPU endpoint.

```sh
npm run build
npx playwright install chromium
WPU_QA_NATIVE_D1=1 WPU_QA_MANSHI_BROWSER=1 npm run solo:tournament -- --verify-manshi
```

Two setup rules matter for the real pilot. A private event is rehearsable, but the Live desk requires an explicitly published event page and eligible registration setup. Pausing new entries does not move the entry deadline or release active waitlist offers. To lock the live roster, the deadline must have passed and any outstanding offers must be resolved. Schedule the registration deadline with enough lead time for check-in and draw lock.

## Backend capabilities that improve the eventual experience

- Return a role-specific next action and block reasons, with progress counts and the exact roster slot, conflict or dependency involved.
- Add command receipts and idempotency keys for retrying score entry even on unreliable venue Wi-Fi. Keep revision conflicts actionable, with the latest value and actor shown only to authorised staff.
- Add previews for bracket changes, scheduling changes and stream assignment before applying them. Keep an audit timeline readable by an organiser, not just searchable by engineering.
- Keep one Prep/Rehearse/Live experience. Captain and player surfaces should offer only the next task, while organisers use a court timeline and a queue of exceptions.
- Treat streams as court resources with explicit publishing and optional match or session overrides. Start with safe, externally opened Watch links. Only add embeds once privacy and consent rules are agreed.
