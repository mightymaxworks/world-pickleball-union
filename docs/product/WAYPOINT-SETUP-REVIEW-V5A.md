# V5A — correct setup directly from review

The multi-division draft already supports category/age combinations,
shared rules, individual rules and venue-directory reuse. The review formerly
showed validation issues but only offered a generic Back action, requiring a
manual search for a division in a collapsed list.

Review now offers Edit event details, Edit selected divisions and a labelled
Edit rules action per division. The latter opens and keyboard-focuses the
exact division's rules, so a capacity/eligibility/scoring issue can be
corrected without guessing which panels to open. All existing validation,
private draft boundaries, explicit creation, save, publish and registration
rules are unchanged. The visually distinct review actions use at least 48px
touch targets, wrap and do not interfere with the photographic lobby.

Acceptance in the existing isolated Solo browser journey: choose two real
division categories, introduce an invalid capacity, verify that creation is
disabled and that the issue is explained, navigate directly to the correct
open and focused division panel, correct it, verify creation becomes enabled,
return to event details and confirm selections were retained. Check action
geometry and page overflow at 320/390/768/1280px. No API writes during the
review and corrections; all existing tournament checks must still pass.

Release is independent of V4B. Reconcile against actual main and rerun full
exact-head workflows; if the public portrait release moves main, reconcile again. No database changes.
Continue V5 with registered players, captain/official desks and community
event flows before V6 independent accessibility and full fixture/instance QA.
