# Rotational doubles — Waypoint Event Management System

Approved 20 December 2026; first solver slice only. This format is not selectable in production until integration, test and release gates are complete.

## Rules

- Division-level, individual entries, two players per side. Unlike fixed doubles, each player has a personal standing.
- An unordered partnership may occur only once within the competition session, including manually adjusted fixtures and replacements. Never silently relax this constraint.
- Opponent variety is a soft goal: maximise distinct opposition; show unavoidable or residual repeats. Balance appearances, byes and courts; respect shared player identity, rest, venue hours and other divisions through the existing scheduling service.
- For 12 players and three courts, six rounds produce 18 matches, six unique partners and six appearances per player. At most 11 rounds with everyone playing. Each player faces 12 opponent slots over six rounds but only 11 other players exist, so repeat opposition cannot be eliminated.
- The initial pure solver uses deterministic seeded one-factorisation for full attendance and bounded greedy search for uneven/court-limited fields. It reports appearance spread and opponent-repeat metrics; it does not prove global optimality. Search exhaustion is distinct from mathematically proven infeasibility. It accepts 4–48 players, 1–12 courts, and 1–64 rounds; effective concurrent matches are limited by players. Range and scale extensions need separate evidence.
- A later integration must preserve played/started fixtures, prevent repeated partners transactionally, account for withdrawn/replacement players, and regenerate only eligible future fixtures. Do not re-seed completed matches.
- Keep practice data and public data separate. Apply existing private organiser access and publication lifecycle. Do not create official WPU rankings or Passport sporting records for this format until ranking policy is approved.

## Subsequent implementation gates

1. Add an explicit division format and individual entry cardinality without changing existing singles, fixed doubles or team semantics. Existing stored formats remain backward compatible.
2. Persist round IDs, pair identities, match IDs and versioned fixture constraints; map to shared court and score contracts. Apply revision checks before any future-round mutation.
3. Add individual standings (wins, losses, points for/against, configurable tie-break), correct edited scores with an audit record, use win percentage or per-match averages for unequal participation where selected.
4. Add the guided setup, preview, private schedule, current round and personal match card. Public projection only after explicit publication. Test narrow screens, enlarged text, keyboard and unaided 8/88 paths.
5. Verify score/fixture persistence, multi-division player conflicts, late arrivals, withdrawals, official handover, public privacy and no-ranking policy using synthetic tests on both configured brands. Deploy only after exact revision checks and verify live WPU without modifying Manshi Cup or Harbour.


### Personal standings foundation

The pure standings calculator derives personal wins/losses, games and points from confirmed scores mapped to exact round and ordered sides, ignoring court changes and teammate order. It rejects duplicate/unknown scores, tied matches and malformed game values. Corrections are represented by replacing the confirmed score in the caller's immutable/revisioned fixture ledger, not adding another result. Equal sporting metrics share a rank; participants with no completed match remain unranked.

Proposed default for unequal participation is win rate, point difference per played match, then points scored per played match. Organisers can instead select wins and total points/difference; the integration must expose the rules plainly before play and preserve the chosen configuration. This is an internal league ranking only, not an approved WPU points policy. Persistent match IDs, score validation against the configured format, result audit, withdrawals, official scoring, publication and user acceptance still need integration.

### Revisioned private run and storage (C9 development slice)

The private model now allocates stable match IDs (round and slot, never court), locks matches on first final score or explicit start, validates the entire schedule before any future-round change, and requires a correction reason for completed scores. It reuses WPU match scoring for one game, best of three and best of five. A planned round may be rearranged while its matches are unstarted; a started round is immutable. Match scoring and corrections recompute personal standings; no official points are generated.

The isolated draft repository uses a new additive table and transactional audit triggers, compare-and-swap revisions, verified organisation-scoped organiser permission and an exact explicit rotational-doubles division. Existing event formats cannot be written by this service, and existing tournament tables are untouched. A changed event revision blocks further draft writes until an explicit reconciliation policy is designed. This slice is internal only, with no public API, schema deployment or format selection. Next gates: registration/individual entry cardinality, shared court and conflict integration, official and withdrawal rules, private preview and publish projection, full UI and synthetic journeys. Walkovers are deliberately rejected until the rotation-specific policy is approved.

### Saved individual roster gate

The isolated repository now derives the player list from the exact event/division's saved organiser roster, not from client-supplied IDs. Entries must be individual, within the 4–48 player capacity, with unique entry and participant keys; duplicate linked Passport identities and identity aliases fail closed. Only opaque keys enter fixtures. The draft pins the roster receipt and SHA-256 of the exact stored JSON; every read and atomic revision write checks that roster still exists and matches. A roster change (including same-receipt content changes) blocks further mutation until a future explicit reconciliation workflow. No private player attributes are copied into the draft. This is still private development only; the common division/registration parser, roster editing and release UX, eligibility, cross-division scheduling, online entries and public projection are not yet enabled for rotation. Existing formats and protected events are unchanged.

### Private Event Studio setup and roster preview

This draft release candidate recognises rotational doubles as its own individual-entry division and format in the standard Event Studio parser. The default is 12 players, six rounds, three courts, rally to 11 (win by two), win-rate standings; organisers can change the round/court/scoring/standings settings. Fixed-pair, team and ordinary singles formats cannot carry rotation rules. Existing private roster import and manual Passport picker are reused with individual cardinality, and online registration, sanctions and publication stay blocked for rotation. A scoped organiser read-only preview generates from saved rules and saved roster only; it reports match/appearance/opponent-repeat counts and round matchups, with placeholder court slots. Preview is not fixture persistence or schedule application. Internal durable run creation also derives configuration from the saved division and cannot accept caller-supplied scoring or round counts. Legacy combined rehearsal fails closed rather than creating incorrect fixed-pair draws. Before merge: check exact-head build, native D1 and full browser regression; before public release: finish private fixture confirmation, roster/event revision reconciliation, shared court allocation, official match desk, verified player/public projections and full acceptance. No migration or production data change in this slice.

### Reviewed private plan confirmation (development candidate)

The standard private roster preview now includes a revision and receipt when the isolated rotation schema is available. The organiser may explicitly save the generated rounds; the backend hashes the exact event revision, roster receipt and content digest, and generated fixture configuration. Confirmation atomically compares the saved inputs and existing run revision, creates an audit row, and returns only plan status/revision. Refreshing a saved plan does not create matches or another audit entry. If saved rules or the roster change, a reviewed replacement is allowed only while every previous fixture is still planned. Replacing a started or completed plan is rejected by the service and database trigger. This supersedes the earlier blanket stale-plan restriction for *unstarted* plans only. The schema remains isolated, not deployed; court booking, official scoring endpoints, publication and ranking points are still blocked.

### Read-only shared-court recommendation

The saved private plan can recommend simultaneous round times on the organiser's selected real venue courts. The existing shared-court rules check reserved activities, cross-division player identity, referee duty, rest, actual finish recovery and ordered rounds. The search chooses earliest feasible starts on those selected courts across event days, and reports a bounded search failure rather than claiming global infeasibility. Other unresolved draft placements block suggestions. The organiser endpoint requires a saved schedule and confirmed current roster/run, loads standard and team peer bookings server-side, compares revisions and both booking reads before returning, and never exposes participant/official identity keys. The phone/desktop panel can change selected courts and navigate directly to venue setup. The suggestion cannot book courts or publish results: atomic application and shared board projection are separate release gates.

### Audited private court plan confirmation

A reviewed recommendation can be explicitly saved and replaced with an additive private-plan record and append-only audit. A receipt includes the exact event, run, venue, peer revisions, roster/entry/registration snapshot and selected court times. The server reconstructs the recommendation and uses the same source snapshot in a single compare-and-swap write. A changed schedule/roster or started rotation cannot silently overwrite the plan. Saved court times remain a planning snapshot, **not live reservations**: other allocation paths do not yet consume them, and a fresh review is required after source changes. Shared court board projection and active reservation promotion must pass reciprocal cross-format conflict gates before release.

The private shared planning-board view reuses the same scoped rotation court plan panel, making saved suggestions accessible from Courts as well as Players; the linked action returns directly to player and round preparation. This is not the active shared allocation board and is hidden for published events.
