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
groups of about four, plays a round robin in each, and feeds the qualifiers into
a single-elimination bracket. By default, the top two from each pool advance. Division windows can be set in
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

### Pool-to-knockout builder

In a Round Robin + Knockout division, open **Draws**, then **Pool-to-knockout
builder**. Draft rehearsals get a provisional draw automatically. Practice
samples can turn the builder on without changing their published example
figures. Adjust the number of pools, choose a snake or a draw within seed
pots, and select top two or winner only. The first pot keeps seed 1 in the
first group and seed 2 in the last group. Move or swap entries through the
existing Groups controls. Courts and rest are still checked by the existing
scheduler.

Seeded + Random places pool winners in protected positions ordered by frozen
points. Enter a rehearsal copy of discipline points (zero if unranked). The
app does not fetch an official ranking snapshot, and expected-entry points
are fictional. Full Random does not protect WPU seeds. Full Manual takes
qualifier slots and byes, with both click/tap selection and drag-and-drop.
All modes validate duplicate slots, pool-winner bye priority, and potential
rematches in each entry's first played knockout match, including after a
bye. Same-pool qualifiers are separated by half where possible and the
preview reports their earliest possible rematch. The opponent check
reports a lower bound if it reaches its search limit.

Pool matches are played in rehearsal first. Score ties use head-to-head for
two entries and a mini-table for larger ties (wins, point difference capped
at ten per match, recorded lot). Changing draw rules resets this division's
rehearsal results. When the pools are complete, locking the draw records the
qualifiers, rules, slots and draw seed. Locked pool results and slots survive
replaying the knockout. Any repositioning is a new rehearsal scenario and
does not publish anything. A pool-phase withdrawal excludes the affected
games, a withdrawal before lock can promote the next eligible entry from the
same pool, and a withdrawal after lock can be tested as a walkover without
redrawing. This version supports one simulated withdrawal per division and
does not change live scoring, standings, rankings or participant records.

### Timing and draft editing

Open **Schedule → Estimate timing** to check all divisions against the same
courts, venue hours, reservations, and player rest. Expected entries use
fictional rosters and match lengths. With a published event and a confirmed
roster, the same participant is recognised across divisions. Suggested
starts and finishes are given for the whole event and each division. New
days use the last open day's court hours as an assumption. The forecast
does not treat existing manual match pins as fixed forecast matches or
reserve programme activities without court bookings. Using the suggestion
keeps existing reservations, locked placements and date rules.

Once a private event draft exists, edits autosave after a pause. Applied
schedule changes also autosave. New draft creation, publishing, opening
registration, live results and lock actions remain explicit. Failed saves
show a retry without clearing current edits, and revision checks are not
bypassed. Event Studio uses hour and minute dropdowns at time-of-day fields.

The Pool-to-Knockout builder opens on **Pool table**. Pick one pool, move an
entry, or compare several pools for drag-and-drop. Knockout and advanced
options have separate views. Safe rehearsal edits apply immediately with
Undo. Changes that reset played results are still reviewed.
