# Waypoint Event Management System powered by OurOwn — Simplified Mandarin administrator release gate

WPU is one configured instance. Translation belongs to the common workspace; language preference is scoped by instance. English remains supported. Names entered by people, player IDs, match IDs, division IDs, rule codes, score values, and sporting records must not be translated or rewritten. An explicitly created division may receive the selected-language default label. Unknown server diagnostics are not suppressed.

| Slice | Acceptance evidence required |
| --- | --- |
| C13a Tournament creator | English and Mandarin single/multi-division wizard, venue entry, categories, age restrictions, scoring, review, switching locale without writing event records. Both instances, 390px/1440px. |
| C13b Court preparation | Private days/courts, timings, restrictions, conflict indicators, autosave states, court timeline, programme/fixture visibility, launch readiness, event-sharing controls. Test locale switching on the isolated privately prepared fixture. Full existing sporting regression. |
| C13c Entries and draw | All labels and statuses for imported/manual/Passport registration, eligibility, teams, pools, seeds, swaps, byes, draw changes, blocking errors and confirmation actions. |
| C13d Live and teams | Scoring, correction and verification, court changes, delays, captain, referee, roster and lineups, live lock, rotation, standings, completion and result publication. |
| C13e Public/operations | Event and spectator pages, player Passport, announcements, notifications, receipts, QR/share kit, brand/instance settings and control; explicit policy for generated/exported content and data names. |

A slice isn't live simply because a PR passes; verify the actual WPU Worker revision. Do not use Manshi Cup or Harbour for writes, even for language checks. Test using fresh or explicitly reserved fictional events with no official ranking points. Add isolated browser checks for each slice, assert language changes do not issue event mutation calls, and verify event records are identical before and after language-switch checks. Native Mandarin review with an organiser is an independent gate before administrator onboarding. Neither a dictionary test nor automatic language detection constitutes a full translation audit.

C13b only covers the court UI modules listed in its PR; remaining server diagnostics, nested rehearsal/timing/board controls and sharing assets must be reviewed under subsequent slices. Do not report full coverage until all user-facing workflows pass.
