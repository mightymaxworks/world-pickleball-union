# V12b.3: authenticated one-shot Mandarin voice evidence

**Waypoint Event Management System powered by OurOwn** — WPU is the first instance. The paid-provider REST diagnostic received HTTP 401 from the existing scoped deployment credential; do not broaden it. A private diagnostic Worker preview could not connect, so this candidate uses the existing request-scoped native Workers AI binding, not a public diagnostic Worker URL. Natural Mandarin dispatch is still disabled.

## Installation
Use the separate additive migration, never edit a logged migration. The WPU release script is restricted to its expected D1 database; standalone installations review and apply the SQL to their own DB. No sporting tables are touched. The authenticated route is hidden and unavailable by default. The installation controller may configure, using the deployment environment (not a committed file):
- WPU_PA_PROBE_ACCOUNT: exact verified organiser account UUID.
- WPU_PA_PROBE_GATEWAY: approved AI Gateway identifier.
- WPU_PA_PROBE_EXPIRES: UTC YYYY-MM-DDTHH:mm:ssZ, no more than 30 minutes into the future.
- WPU_PA_PROBE_AUDIO_ORIGIN (optional): independently verified exact HTTPS audio origin. Never trust a provider-returned URL by default.

When approved, sign in as that exact current organiser. Open /event-studio/court-calls/voice-probe?lang=zh-Hans (or lang=en), use headphones, and explicitly click once; no automatic play or retry. The POST reserves the one installation-wide attempt atomically before synthesis, verifies active scope with the insert, and cannot accept arbitrary text or an event identifier. The table contains only the fixed probe key, status and timestamps. The returned audio is private/no-store; no raw URL or audio is persisted. If the provider reports an unapproved origin, only the origin is returned to the authorised operator and no audio fetch occurs. Do not clear the attempt or extend the allowance to retry. If a second attempt becomes necessary, review evidence and approve a separate code-level bounded diagnostic. Clear the configuration after the attempt.

## Acceptance
- Missing/expired config, missing table, signed-out, wrong organiser, revoked organiser, cross-origin POST, arbitrary payload and concurrent requests fail closed. Two simultaneous requests result in at most one provider call, including across Worker isolates.
- Review the exact CI revision, successful native request, player-free sample, actual audible output, native Mandarin review, and English regression before separately approving activation of Mandarin or bilingual PA.
- This is a diagnostic only, not venue dispatch, event enrolment, scoring, or a human acceptance pass. Keep Manshi Cup, Harbour and the existing acceptance fixture untouched. Later live dispatch requires its own new fixture and gates.
