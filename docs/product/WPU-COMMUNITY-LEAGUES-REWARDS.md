# Community leagues and rewards — C12 working implementation contract

Approved workstream: #264, parent #218. This is not an official ranking policy, a live programme or a release approval. C9, C10 and C11 remain independent prerequisites for broad deployment. Existing community clinic/social/festival attendance is the authoritative pilot to extend rather than replace. Use verified Passport identity and existing organiser scope; no name-only linkage.

## Data boundaries

- Programme belongs to an organisation, with explicit instance binding and optionally an approved venue. Member enrolment is explicit and scoped; no bulk legacy migration or award backfill.
- A season records dates, IANA time zone, programme and immutable policy edition. Event and division attachment freezes its policy; calendar generation creates drafts only. Late corrections use the original edition, not current configurable rules.
- Official WPU ranking, community season standings, and spendable wallet are independent. Welcome/referral/attendance bonuses and reward redemptions do not affect competitive standings. A verified competition can propose both season and wallet credits but never official points from this module.
- Use immutable ledger receipts keyed by programme, season, event/result edition and award subject, with transactional compare-and-swap and reconciliation. Corrected results do not issue another full set of points: compute and audit deltas; retain previous history. Negative corrected wallet balances (if credits already spent) need an explicit approved recovery policy, never silently revoke used services.
- Count participation once per event/player across divisions; derive actual completed matches and verified placement from the published result edition, never trust a browser's aggregate count. Walkover/cancelled games do not earn match wins. Decide tie, no-show, withdrawal, multi-division and team treatment before enabling. Frozen eligibility cutoff is based on season standings, not current wallet.
- Private wallet and referral history; public sporting leaderboard uses only approved sporting identity projections. No ordinary user may see another person's wallet or participation history beyond authorised public sporting results.
- Redemption requires named reward, terms, capacity/quota, cost, expiry, and atomic reservation/issue/cancel/use state; no real payment or official ranking integration. Use existing venue/coaching/registration adapters once supported and authorised.

## Metazone template

| Tier | Fee CNY | Participation | Per win | Champion / runner-up / third |
|---|---:|---:|---:|---:|
| Weekly | 15 | 10 | 5 | 30 / 20 / 15 |
| Monthly | 30 | 20 | 10 | 50 / 25 / 10 |
| Half-yearly | 30 | 30 | 50 | 150 / 80 / 30 |

Welcome 200 wallet points, no loss deduction; new player first visit +30 and first three visits +10 each; referrer +20 after second verified newcomer visit; four/eight week attendance +20/+40, exact stacking/recurrence not yet committed. Rewards 50/100/150/200/300; eligibility and availability require operator terms. Fees represented in CNY minor units (not authorisation to charge). Keep welcome points, incentive rewards, and redemption separate from competitive standings.

## C12A/B first slice

`src/lib/community-rewards/policy.ts` parses and copies a versioned ruleset; the Metazone example is returned anew on every call, including pending match-win caps. `preview.ts` is a simulation-only single-division points calculator for fictional singles/doubles/rotational doubles. It validates unique player/match IDs, attendance, completed match shape, optional win cap and placement eligibility. It deliberately does not award real points, handle teams, confirm a podium, evaluate tie policy, grant newcomer/referral/streak incentives, mutate a ledger, publish or connect to Event Studio. A supplied placement is illustrative, not sporting proof. The preview always reports releaseEligible false. Participation is played-match based in the preview; a wider attendance rule must be agreed before activation. The reward values are configuration only: no coupon issued.

Run `node --test tests/community-rewards-foundation.test.mjs`. Future gates: programme and season persistence with per-instance organiser authorization, private workflow, immutable rule attachment, verified result and cross-division adapter, idempotent transactional ledger and correction tests, incentives, Passport, voucher/booking integration, accessible 8/88 UX, both-instance isolated acceptance, then main live WPU fictional programme only. Never modify Manshi Cup/Harbour, their publication or any official ranking record. No change in production from this slice.

### Private season calendar preview

`season.ts` now creates deterministic local-date draft candidates for configurable weekly day, monthly day (short months use the last day), and one explicit championship date inside the season. Candidate keys include organisation, programme, season, level and date; policy version and a copied policy snapshot accompany the preview. Same-day series collisions are surfaced for organiser review rather than silently deleting events or automatically publishing. Calendar arithmetic does not imply venue times or availability. Apply eligibility remains false; future service must verify organiser scope, persisted programme/season and edition, enforce idempotency and venue scheduling, then create only private Event Studio drafts with explicit confirmation. No event is created by this slice. Tests: `node --test tests/community-rewards-season.test.mjs`.

### Scoped private programme and season persistence (C12A)

Additive `database/wpu-community-rewards-drafts-v1.sql` is isolated-only until a separate release review and schema preflight. The internal `draft-service.ts` requires a verified active organiser in the same organisation for every read/write, saves a first policy edition atomically with a new programme, enforces a revision CAS on policy changes and stores an immutable edition for each revision. A season draft pins the exact policy edition and local calendar configuration; overlapping dates within a programme are rejected in the database, including concurrent requests. Reload after a rule change retains the old season's points rules. This is private persistence only, not live programme creation, event generation, registration, a ledger, activation or rewards. No production migration. Tests cover actor scope/revocation, edition snapshots, CAS, concurrent overlap, and no writes to event rows in local SQLite and native isolated D1.


### C12B fictional award reconciliation

The isolated reconciliation planner produces a digest-linked edition receipt from the fictional match calculator, locks the original policy edition, returns only incremental positive/negative season and wallet deltas on correction, and makes same-source replay idempotent. It rejects cross-scope and non-fictional event identifiers, stale receipt tokens and missing correction reasons. A cancelled synthetic event reverses its previous preview awards rather than issuing a duplicate. Hashes are integrity evidence, not authentication. The planner always remains release-ineligible: no durable production ledger, wallet balance mutation, actual event adapter, voucher, payment or WPU ranking action. Future persistence must use a server-derived source, organiser scope and atomic compare-and-swap, not caller-provided receipts. Real result integration still requires approved team/multi-division and negative wallet recovery policies.

### C12B durable fictional ledger

The internal synthetic-only service now loads the authoritative saved season policy and current receipt instead of accepting either from a caller. An append-only receipt schema protects each event's sequential digest chain, pinned rule edition and immutability. The atomic insert rechecks organiser membership, season and previous digest. Identical retries return the current receipt; stale different results conflict. Corrections yield audited incremental deltas and the private season projection sums only the latest receipt per fictional event. All event and player identifiers must use the explicit fictional namespace. No actual event, wallet, voucher, ranking, account, or production record is affected; the ledger is not reachable via any live route and has no production migration workflow. Local SQLite and native isolated D1 use the same fixture with concurrent retry, correction, revised programme rules, cross-organisation/revoked role rejection, immutability, and unchanged existing event row. Real verified-result source binding, award/redemption policy, Passport integration and deployment gates remain separate.

### C12B verified-result read-only adapter (first deliberately narrow slice)

`verified-result-preview.ts` consumes the existing Event Studio verified result and closeout shapes, and calculates a release-ineligible preview for a single signed-off singles or doubles round robin. A future authorised D1 reader must assemble the event/assignment, policy digest, closeout publication, exact signed division revision, locked entrant IDs and their verified Passport persons from the same consistent snapshot. This helper is not an authorisation boundary or a live event reader. It rejects Manshi Cup, Harbour, configured and permanent acceptance IDs, mismatched event/organisation/publication/revision, changed rules even at the same version, unresolved win cap, unlinked or duplicate persons, incomplete fixtures, walkovers and tied podiums. It does not derive identity from display names or accept caller-supplied placement awards. Teams, rotation, knockout, multiple divisions, partial participation and cancellation need separately verified adapter/policy coverage. No production reads/writes, award receipt, wallet balance, official points, or HTTP route. Tests use fictional snapshots and the existing policy calculator.
