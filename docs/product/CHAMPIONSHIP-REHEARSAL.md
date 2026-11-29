# WPU championship rehearsal

The rehearsal opens under **Load sample tournament** in Event Studio, or
**Rehearsal** inside an event draft. It never sends sample lists, scores, or
schedules to the event database. Snapshots and undo live in the browser tab
until the organiser closes the rehearsal. Building the private rehearsal
does not open registration, publish a draw, or issue ranking points.

The repeatable championship uses 1,500 distinct fictional Player IDs, many
with multiple entries across 17 divisions and two venues. The 48-court
example tests a fitting projection, including conditional reset reservations.
The four-court example deliberately overruns capacity. Both share the same
entries and can be tested again with changes to court hours or availability.

A draw defines entries, round-robin groups, qualifiers, and winners/losers
feeds. The practice team format uses three doubles lines and two reserves.
The round-robin tiebreak uses wins, point difference, then sample seed. The
rehearsal does not establish the official policies for tie-breaks, team
formats, qualification or seeding. Those remain separate from scheduling.

Schedule times model one reproducible result path. A possible clash is a
conservative cross-division warning before future entrants are resolved.
A complete projection is not a guarantee for every different set of results.
An invalid kept slot remains visible with a warning. A suggested change is
computed by the scheduler and reviewed before shifting other matches.

Newton translates supported text into a bounded rehearsal action. Deterministic
shortcuts work without model inference. The optional Cloudflare AI inference
receives the request, division/group/court/day labels and current selections.
It receives no entries, scores or match lineups. Only checked in-memory
rehearsal changes can result, and manual controls remain available.

A later release can hand this model to confirmed entries and live operations.
The 8-or-88 usability acceptance still requires an observed first-use session
with younger and older organisers, on phone and computer.

In Schedule, **Check player capacity** compares each fictional player's
entered divisions against allocated court times and the configured rest
period. It shows a compatible combination for the projected run and, where
different, a smaller combination without the advancement risks checked.
Closures and reservations reduce the reported usable court hours. It
recalculates as the rehearsal changes and does not set registration limits.
It does not predict capacity for divisions the player has not entered or
guarantee that a different schedule or outcome would give the same count.
