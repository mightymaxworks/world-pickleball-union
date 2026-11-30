# WPU workspace screen rollout

The screen-set design is the direction for the existing WPU workspaces. The application starts with the user's current record, then shows its next action and writes back to the existing WPU services. No sample roster, payment, court or application is created by opening a workspace.

| Screen set | Implementation |
| --- | --- |
| 01–08, 27–28 | Event list and overview; division scoring and registration setup; private court timing estimate, scheduling and rehearsal; separate publication and registration confirmation; actionable public division list |
| 09–14, 25–26 | Live desk and league tables; protected live doubles pools and knockout; move or swap before any score; final qualifiers from completed matches; explicit lock, results review and publication |
| 15–18, 29–30 | Federation member search and record, local holds, existing affiliation review, application queue and direct link from approval to the resulting organisation record |
| 19–24, 33–34 | Passport entry link, clear partner/checkout/confirmation states, existing hosted checkout, and condensed league standings on narrow screens |
| 31–32 | Rehearse team divisions and add programme activities; assign venue reservations using Schedule. Live team roster entry and linking a programme activity to its court reservation are follow-ups. |

## Operational boundaries

- Live single round robin continues to support free standard doubles with 3–16 confirmed pairs. Live pool-to-knockout supports standard registered doubles with 4–64 confirmed pairs, including entries paid through the existing checkout where enabled.
- Real pool rosters are frozen after the deadline and active waitlist offers. An organiser can move or swap pairs before scoring. If courts were already assigned, they must explicitly confirm clearing the schedule.
- Organisers choose wins or league points on the division. That configuration is included in the published registration snapshot and is separate from WPU ranking points. A live or simulated protected pool uses head-to-head in a two-way tie, results between tied entries for a larger tie, and a recorded lot when needed. An incomplete protected pool does not decide tiebreaks.
- The live knockout draw uses the same protected random allocation engine as rehearsal, with no first played match against a pair from the same pool. The locked draw and future participants are derived from completed results, not directly editable as pair labels. Rehearsal also supports protected ranking and manual layouts. Live setup does not pretend ranking seeds are available without an official frozen ranking.
- Live court scheduling is per division and single-day. Use planning and rehearsal for multi-day, shared-court and cross-division checks. A rehearsal recommendation never publishes a live schedule.
- The current entry service still uses an invitation link for doubles, and free or existing hosted checkout in supported currencies. Captain onboarding, ranked entry gates, additional payment rails including QR-proof reconciliation, and a public per-player live court itinerary are follow-ups.
- Routine private draft updates autosave. Creating the first draft, updating registration, locking live draws, score corrections, and publishing remain deliberate actions with the existing permissions and revision checks.

## Finding and moving things

- A new tournament starts with one private form for name, date, venue and the first division. The starter uses round robin. Publishing and registration are separate actions on the saved event.
- Rehearsal opens with direct choices for the court schedule, groups and draws. Open the schedule to use a match's **Move** button or choose **Open court board** to drag. Moving on the board searches within the court and time block shown, not another court or day.
- In a draft schedule, **Court board** accepts a drag onto another court or one of its displayed times. Dropping onto a court's main target finds a checked time on that court. Dropping onto an existing time searches the 30-minute block shown by that row. A rejected move leaves the original placement intact and offers the ordinary move editor.
- Both move editors offer checked times alongside an exact day, court and time. Rehearsal moves stay private and draft moves have an Undo action and autosave. Pair swaps and manual bracket moves keep their existing review and lock rules.
