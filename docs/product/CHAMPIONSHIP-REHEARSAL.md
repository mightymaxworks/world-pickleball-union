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

## Rehearse an event you created

Open a saved event draft and choose **Rehearse this tournament**. The existing
Schedule scenarios are the source of dates, court hours, reservations and
division rules. Save at least one schedule first. One day is supported and a
one-day rehearsal never schedules on a second day. If no per-division match
length or rest time is set, confirm a default before running.

Use **Expected entries** to check capacity before registration. The optional
fictional multi-entry stress test is not a real roster check. **Confirmed players**
uses an authorised snapshot of confirmed singles and doubles entries. Pending
entries and incomplete pairs are excluded. Team lineups are not yet supplied by
live registration. Scores, progression and seed order are still simulated.

Choose **Round Robin + Knockout** in a division’s Format selector to rehearse
both stages in the same division. Rehearsal splits the field into balanced
groups of about four, plays a round robin in each, and feeds the top two per
group into a single-elimination bracket. Division windows can be set in
Schedule. The Schedule match list and live tournament runner do not generate
or score this format yet.

The draft path guides the organiser through setup, results, issue review and
choosing settings to keep. Results separate missing court time, clashes in the
simulated run and possible clashes that depend on who advances. Review one
issue at a time, preview a checked fix and undo it if needed. Skipping an issue
only advances the review. It does not remove that issue from the counts.
Schedule, Groups, Draws and Newton are available through **Open schedule tools**
without completing issue review. **Practise with a sample** still opens the
training tools directly after loading a sample.

**Save settings to draft** writes only the selected schedule settings to the
selected existing Schedule scenario. It checks both the event and schedule
revisions. Private draws, entry data, scores, delays and proposed match moves
do not carry over. The live tournament runner is unchanged in this release.
