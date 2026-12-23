# V12c foundation — event dispatch proof
This is a development checkpoint, not permission to announce a real fixture.
No production event, score, registration, PA session or role is written. The
proof is private to the server; it must never be serialized to a public feed,
browser state, receipt, telemetry or provider input.

## Guard contract
- Exact, newly provisioned managed pilot event ID; existing acceptance and
  protected historical events excluded. A missing configuration fails closed.
- One correlated SQL expression captures event/publication revision, schedule,
  live/public run revisions, registration and identity mappings, external roster
  person links, launch confirmation, team history, rotation allocation, official
  identity and host grant state. Scope also checks current organiser access,
  verified account/organisation, public event and absence of archive.
- Read a proof before evaluating readiness; re-read after the review. Both must
  match and the review must meet all booking, court, confirmed roster, rest,
  publication and clock rules. Do not use an old proof to substitute for a new
  readiness calculation. Bound the proof size; missing schemas fail closed.
- A future lease claim and playback begin must embed the equality guard and
  scope in their own atomic SQL statement (not a prior SELECT followed by an
  unconditional mutation). Bind event and stable fixture ID independently of
  the public code, court or scheduled time; no automatic replay after a move.
  Preserve stage, terminal identity, expiry and uncertain receipt reconciliation.
- A fresh venue-time eligibility check is mandatory before both operations.
  Verify account-to-person and confirmed native entry policy while reviewing
  the actual fixture. Do not promote a team/rotation occupancy-only record to a
  spoken match without a separate verified identity and readiness contract.

## Evidence
The isolated SQLite synthetic fixture verifies a changed publication/draw,
schedule, registration, roster/Passport mapping, launch confirmation, team
revision, rotation revision, official identity, host grant, archive or revoked
access blocks a stale atomic claim. A court change between claim and begin
blocks begin. A duplicate claim or begin cannot succeed; unrelated fixture
changes leave the proof unchanged. Existing historical acceptance IDs cannot
be opted in. The test's dispatch table exists only in memory.

## Remaining before enabling dispatch
Create a genuinely fresh fictional event, its event-scoped terminal and
persistent fenced dispatch ledger. Connect the proof to the real read-only
review and compare inside both atomic mutations. Add native-D1 HTTP, simultaneous
terminal, restart, score correction, move, check-in withdrawal, network-loss,
manual override, physical PA and bilingual acceptance. No normal event audio
is permitted until the complete gate is passed.
