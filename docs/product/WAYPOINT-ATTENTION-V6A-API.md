# V6A — read-only attention evidence API

`GET /api/event-studio/run?event=<event-id>&view=attention` uses the existing organiser scope and published programme. Unpublished programme returns 409; unauthenticated and unrelated accounts cannot read the desk. A programme revision change during the read asks the caller to refresh.

The pure adapter requires exact per-division run revision, fixture count and unique match IDs before it emits a task. Upcoming and in-play matches don't count as missing scores. Explicit official report/flag, Awaiting score, a ready unbooked fixture and authoritative draw/correction/publication review have distinct reasons. No aggregate missing-score inference, no participant details, no score or event writes. The existing signed closeout basis is untouched.

Coverage is deliberately limited: teams, unsupported setups, missing rows and revision mismatches are surfaced as unknown. Conflict coverage is explicitly not checked until validated court conflict evidence is integrated. This is not a scheduling clearance or a complete team event view. No UI or deployment yet; the next slice connects tasks to exact match panels with existing guarded actions.

Validation: pure classifier + snapshot adapter tests; authenticated synthetic HTTP acceptance checks scope, normal scheduled fixtures, finished match, official report and read-only closeout. Further mobile/desktop UI and large-event acceptance required before production.
