# V6 — evidence-based attention foundation
The existing PR #219 uses aggregate closeout missing-score and missing-court counters.
Those include future fixtures and cannot establish urgency. Existing signed closeout
basis is immutable for this change; changing its JSON shape could invalidate receipts.

This foundation supplies a pure, deterministic classifier with exact match IDs and explicit
coverage. An official report or technical flag, a finished match awaiting a result, and an
authoritatively confirmed scheduling conflict are distinct actionable signals. Unbooked
ready fixtures are planning tasks; ordinary upcoming matches and provisional qualifiers
are not problems. Draw/correction/publication tasks require authoritative closeout
states. Missing/team partial coverage remains visible even when tasks exist.

Integration still required: use organiser-scoped authoritative eventScheduleBoard signals
and readEventCloseout; introduce typed officialReport/officialFlag and conflict evidence
rather than parsing labels. Cross-check division coverage against published programme.
Do not derive a confirmed conflict from estimated slot time or infer result absence merely
from aggregate counters. Mark team coverage partial until fixture/lineup/report state is
authoritative. Route exact match identifiers through existing guarded desk actions; use
division actions only for draw/correction/publication. Reuse the existing workspace,
maintain dirty-state guards, expose stale/unavailable refresh, and keep write commands
behind explicit confirmation. No API, UI, schema or production sporting changes in
this foundation.

Tests include 300 synthetic fixture projection across 32 divisions, but not the required
full 300-player/3-day and 32-team/5-day scheduling journeys. Those, 16-player community,
96-player multi-division, two-instance and independent first-time human 8/88 acceptance
must still be performed in disposable fixtures before closing #218. Preserve real Manshi
Cup and Harbour; verify read-only production samples by deployment.
