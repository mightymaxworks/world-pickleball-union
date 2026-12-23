# V12a — Court call review and automatic fictional rehearsal

The shared Waypoint tournament workspace links to a read-only court-call review. The
WPU instance and independently skinned installations use the same code. No migration,
score mutation, notification, production announcement or dispatch capability is included.

* The GET review is organiser-scoped, requires an approved host (or managed pilot),
  explicitly published fixtures, launch readiness, current venue day and revision-consistent
  booking coverage. Singles/doubles candidates need checked-in, identifiable participants;
  team/rotation bookings count for conflict avoidance but are not called in this release.
* Only exact published match codes, date, time and court are returned. Real player/referee
  identifiers remain private. Uncertain booking or publication state produces no calls.
* The separate unlisted rehearsal uses fixed fictional fixtures and an artificial clock.
  Start from a user gesture. Court 2 is ready immediately. Court 1 remains blocked until
  it is vacant, the scheduled time is reached, and ten minutes of player rest elapse.
* English, Mandarin or both can be selected for speech independently of UI locale.
  Audio requires a matching installed browser voice. Otherwise use the visual call.
  Pause/hidden tab cancels playback; interrupted calls are not auto-replayed. Manual
  replay is deliberate and only available paused. Browser speech completion is not
  verification of output from a physical loudspeaker.
* V12b must implement durable server-side dispatch leases, fencing tokens, terminal
  acknowledgements, authenticated PA devices, operator pause, uncertain-delivery
  reconciliation and recovery. Real dispatch remains disabled until this is tested with
  actual PA hardware. Then extend eligibility to team and rotational fixtures.

Acceptance: run `node --test tests/court-calls.test.mjs` and the isolated
organiser integration with `WPU_QA_ORGANISER_APPLICATIONS=1`. Browser tests exercise
the fictional route at 320, 390 and 1440px, both UI locales, speech callbacks and
visual-only mode. They use stub voices, not a physical PA. In a real browser use
headphones and verify installed Mandarin/English voices. Never use Manshi Cup or
Harbour for write testing.
