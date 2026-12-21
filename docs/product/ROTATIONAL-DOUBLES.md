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
