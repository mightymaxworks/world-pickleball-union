# Connected Event Studio review release

This is the replacement organiser experience in review. The existing Event Studio remains the default. An authorised organiser can opt in at **/event-studio?workspace=connected** after the branch has been deployed to a review environment. Session and organisation checks are unchanged. The option does not create access, publish an event, switch the production default, or change Cloudflare settings.

## One workspace

- Home / Today, Entries, Groups, Courts, Draw and Results use one persistent event shell. The selected division stays in view and working panels stay mounted as modes change.
- Prepare owns the private draft and court plan. Its Groups and Draw previews use the private rehearsal scenario, which remains in memory while the event is open. Rehearse keeps the same scenario and allows simulated play and Newton's checked suggestions. There is no automatic transfer of simulated pools or scores.
- Live shows the real roster and division. All pools are visible at once. Move and Swap use existing server checks, with explicit acknowledgement before clearing already assigned court times. Saving a score leaves the organiser where they are and makes the next action available.
- A supported single court move in a confirmed-entry rehearsal can be sent to a Live review. The organiser explicitly requests the move after seeing the matching live fixture and proposed time. The server checks the real locked pairs, exact fixture, revisions, court windows, reservations, match duration, and rest before saving. The initial handoff is limited to one pool division on a one-day plan before live scoring, with one match changing. Expected-entry, multi-match and broader schedule changes stay private. Only selected court hours, reservations and timing settings can be copied to the private draft through an explicit action in the rehearsal court view.
- Live and public results are separate. The Results view can show the published knockout final's score alongside a pending correction. The existing publish command still requires organiser review.

## Review acceptance

1. Open an isolated organiser session at the opt-in URL. Create a private event. Verify no page or registration opens on creation.
2. Use a one-day, eight-pair standard doubles pool division. Verify one division shows its name without a selector. Check that the same event, view and division stay selected across Prepare, Rehearse and Live. A mode change sends no write.
3. In Live Groups after check-in and roster lock, swap a pair from both pools without dragging. Check both pool sizes stay the same and the affected pair rows highlight. With an existing schedule, cancel first, then accept clearing the schedule and repeat. No pool edit is available after scores.
4. With an assigned Live schedule and a matching confirmed-entry rehearsal fixture, try a supported single match move. Verify the rehearsal move remains private. Open the Live review for the same courts and check the receipt, conflict rejection, and explicit confirmation. Verify other matches keep their slots.
5. Save the last pool score from Today. Stay on Today and see four qualifiers. Choose the Draw view, review and lock. Publish verified results separately. Correct the final and check that the prior public score remains visible until republished.
6. On a narrow screen, perform the pool swap with no horizontal scrolling or dragging. Repeat using keyboard navigation, readable mode labels and visible focus. In-person usability with first-time operators remains a separate acceptance step.
