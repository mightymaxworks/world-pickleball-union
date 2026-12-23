# V12b — Dedicated venue PA pilot

Scope: a persistent fictional session per authorised organiser account. The new
table references only the owner account; there is no actual event ID, fixture write,
score update, registration, player name or public notification. Manshi Cup,
Harbour and the active first end-to-end acceptance edition remain untouched.
The existing public rehearsal and actual-event read-only readiness view remain available.

## Operator
Open /event-studio/court-calls/pilot?lang=en or zh-Hans, sign in as an organiser.
Choose verified English natural AI speech or visual-only in either display language; enable on a device connected to headphones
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
  binding: Deepgram Aura-2 English. The retired MeloTTS Mandarin model is no longer requested. Natural Mandarin and bilingual speech are blocked until a supported replacement passes a real provider/audio check. MP3 output is bounded,
  validated and never retrieved from a model-supplied external URL. Existing
  authenticated rate limiter bounds synthesis; each language requested once per lease.
  No arbitrary text endpoint, new secrets or third-party API key. Missing support,
  rate limit or network failure pauses the session; no silent fallback.
- UI selected language is independent from announcement language; visual presentation remains available in both languages. Browser audio is decoded before beginning; pause or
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

## WPU production acceptance — 23 December 2026
PR #295, main b7de8160759745d99914f2cd778b359b8c1ecbb5, Cloudflare
51d9ec71, 20 exact-head PR workflows and additive PA schema migration passed.
The authenticated bilingual natural run paused with an uncertain delivery and
did not replay. Cloudflare retired MeloTTS on 20 November 2026
(https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/).
An explicit fictional English-only retry completed the real provider and browser
playback path; its receipt survived switching to Simplified Chinese. Physical
audibility/pronunciation was not assessed. The subsequent safety gate removes the
retired provider and prevents arming unsupported natural voice combinations.
A Mandarin replacement must support actual Mandarin, bounded authenticated audio
retrieval, provider configuration and cost limits before it is enabled. Do not
treat mock audio or an English receipt as bilingual acceptance.

## Next gate: live fixture dispatch (V12c)
Connect the durable queue to a new explicitly approved fictional tournament:
revalidate publication, event/draw/booking versions, check-in, schedule, rest,
referee, assigned court and start state atomically before acquire AND before
playback. Use an event-scoped terminal assignment, not an organiser personal
session. Include simultaneous officials, score undo, court moves, stream mapping,
network failures, PA audibility and operator override. Actual event dispatch stays
disabled until this gate is completed and the hardware is accepted.

## Mandarin provider candidate (V12b.2)
The portable, unconnected diagnostic adapter in `src/lib/scheduling/pa-mandarin.ts`
uses MiniMax Speech 2.8 Turbo via the Cloudflare AI binding and fixed fictional
Mandarin text. The professional announcer voice is an initial choice, not an
acoustic acceptance result. The provider is usage-billed through AI Gateway;
no production playback or spend path is enabled by adding this module.

The documented provider response may contain a URL instead of inline MP3.
Unapproved origins are returned as origin-only diagnostics (never the signed
URL) and are not fetched. An installation operator must independently verify
and configure the exact HTTPS audio origin; no wildcard hosts, redirects or
credentials are accepted. Responses have a ten-second download deadline,
MP3 content type and bounded length/signature checks. Tests inject fake audio,
not a real voice call. Before wiring this adapter into any route, reserve a
persistent one-use diagnostic allowance and verify the real provider output
shape/origin; do not automatically retry. Only then test actual audio playback
and Mandarin pronunciation on independent devices, followed by bilingual
queue and the fresh event-connected test fixture.

Provider references:
- https://developers.cloudflare.com/ai/models/minimax/speech-2.8-turbo/
- https://platform.minimax.io/docs/guides/speech-voice-management

Maintainers may run the manual `WPU Mandarin fictional voice diagnostic` GitHub
Actions workflow on main by entering `FICTIONAL-ONLY`. The first run attempt
only makes one request using the existing Cloudflare account credential,
without increasing permissions or creating a new credential. This diagnostic
prints only HTTP status and validated byte count or an unapproved origin;
an API permission error stops the workflow. It does not inspect event data,
fetch an unverified URL, modify any tournament or enable venue playback.
