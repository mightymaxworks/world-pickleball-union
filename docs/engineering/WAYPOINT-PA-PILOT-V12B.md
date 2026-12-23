# V12b — Dedicated venue PA pilot

Scope: a persistent fictional session per authorised organiser account. The new
table references only the owner account; there is no actual event ID, fixture write,
score update, registration, player name or public notification. Manshi Cup,
Harbour and the active first end-to-end acceptance edition remain untouched.
The existing public rehearsal and actual-event read-only readiness view remain available.

## Operator
Open /event-studio/court-calls/pilot?lang=en or zh-Hans, sign in as an organiser.
Choose natural AI speech or visual-only; enable on a device connected to headphones
or a test speaker. An explicit button resumes the local audio context. Confirm
speaker output, advance the fictional clock to 09:30, finish DEMO-01 and advance to
09:40. DEMO-03 should be delivered once. Pause from any authorised account device.
Reload and reconnect; completed receipts persist. When delivery was interrupted or
its 90-second lease expired, reconcile before enabling. Confirm heard or authorise
one intentional retry (at most two retries per code per rehearsal).

## Architecture and evidence
- Server CAS revision and accountable session. A unique device/lease token fences every
  generation, begin, acknowledgement and expiry; only the claiming device can
  deliver the terminal receipt. Other devices can pause. No retry on uncertain delivery.
- Voice input is constructed from fixed fictional codes only. Cloudflare AI
  binding: Deepgram Aura-2 English, MeloTTS Chinese (zh). MP3 output is bounded,
  validated and never retrieved from a model-supplied external URL. Existing
  authenticated rate limiter bounds synthesis; each language requested once per lease.
  No arbitrary text endpoint, new secrets or third-party API key. Missing support,
  rate limit or network failure pauses the session; no silent fallback.
- UI selected language is independent from announcement language; both may be
  deliberately selected. Browser audio is decoded before beginning; pause or
  connectivity loss aborts playback. Device acknowledgement is not acoustic proof.
- Tests: deterministic transition, CAS concurrency, cross-account scope, expired
  lease, retry and provider response validation. Authenticated native-D1 HTTP
  and browser acceptance at mobile/desktop; test provider bytes are synthetic and
  do not prove actual acoustic pronunciation or physical speaker volume.

## Release
New SQL creates only the PA pilot table and is registered by checksum. The WPU
workflow runs the migration only on main, after reviewed PR acceptance. The
route is unavailable if the table is absent. Standalone installations must
include this schema in their own migration, and provide an optional compatible
voice binding; otherwise visual-only is available. Never run the WPU migration
script against partner instances.

## Next gate: live fixture dispatch (V12c)
Connect the durable queue to a new explicitly approved fictional tournament:
revalidate publication, event/draw/booking versions, check-in, schedule, rest,
referee, assigned court and start state atomically before acquire AND before
playback. Use an event-scoped terminal assignment, not an organiser personal
session. Include simultaneous officials, score undo, court moves, stream mapping,
network failures, PA audibility and operator override. Actual event dispatch stays
disabled until this gate is completed and the hardware is accepted.
