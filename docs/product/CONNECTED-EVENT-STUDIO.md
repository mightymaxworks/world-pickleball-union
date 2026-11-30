# Connected Event Studio cutover

The branch makes **/event-studio** the standard entry point for the connected organiser workspace. The existing **?workspace=connected** link still works. **?workspace=classic** is a temporary recovery path with the same WPU sign-in, organiser checks and records. These routes do not publish events or change Cloudflare configuration. Keep the cutover in review until an organiser has completed the acceptance run below. Remove the classic interface in a separate change once the connected workspace is established.

## One workspace

- Home / Today, Entries, Groups, Courts, Draw and Results use one persistent event shell. Working panels stay mounted as modes change. Reopening an event on the same browser recalls its last board and mode when valid. Saved competition data follows the organiser across devices, but the browser preference and private rehearsal state do not.
- Prepare owns the private draft and court plan. Its Groups and Draw previews use the private rehearsal scenario, which remains in memory while the event is open. Rehearse keeps the same scenario and allows simulated play and Newton's checked suggestions. There is no automatic transfer of simulated pools or scores.
- Live shows the real roster and division. All pools are visible at once. Move and Swap use existing server checks, with explicit acknowledgement before clearing already assigned court times. Saving a score leaves the organiser where they are and makes the next action available.
- A supported single court move in a confirmed-entry rehearsal can be sent to a Live review. The organiser explicitly requests the move after seeing the matching live fixture and proposed time. The server checks the real locked pairs, exact fixture, revisions, court windows, reservations, match duration, and rest before saving. The initial handoff is limited to one pool division on a one-day plan before live scoring, with one match changing. Expected-entry, multi-match and broader schedule changes stay private. Only selected court hours, reservations and timing settings can be copied to the private draft through an explicit action in the rehearsal court view.
- Live and public results are separate. The Results view can show the published knockout final's score alongside a pending correction. The existing publish command still requires organiser review.

## Capability parity map

| Existing capability | Connected home |
| --- | --- |
| Find an event, change hosting organisation, create tournament or other event types, sample rehearsals | Your events |
| Edit event, configure divisions, schedule programme activities, preview player and spectator pages, publish or take offline | Prepare → Event settings; Event page toolbar |
| Entry settings, confirmation, waitlist and eligible payments | Entries, same service and controls |
| Private planning, venue constraints, manual fixes, guided review, saving selected rehearsal settings | Prepare → Courts; Rehearse → Courts → Guided court check |
| Check-in, roster lock, round-robin standings, pool moves/swaps, court assignment, scoring and walkovers | Live → Today, Groups, Courts |
| Review qualifiers, lock knockout, correct existing scores, publish results | Live → Draw, Today, Results |

Live uses the server's eligible divisions, including a still-published division with different draft edits. Organisers can reload division data without a page refresh. The court-move handoff remains narrower than the private planning features. No new competition formats are enabled by the cutover.

## Review acceptance

1. Open an isolated organiser session at the standard route. Create a private event. Verify no page or registration opens on creation.
2. Use a one-day, eight-pair standard doubles pool division. Verify one division shows its name without a selector. Check that the same event, view and division stay selected across Prepare, Rehearse and Live. A mode change sends no write.
3. In Live Groups after check-in and roster lock, swap a pair from both pools without dragging. Check both pool sizes stay the same and the affected pair rows highlight. With an existing schedule, cancel first, then accept clearing the schedule and repeat. No pool edit is available after scores.
4. With an assigned Live schedule and a matching confirmed-entry rehearsal fixture, try a supported single match move. Verify the rehearsal move remains private. Open the Live review for the same courts and check the receipt, conflict rejection, and explicit confirmation. Verify other matches keep their slots.
5. Save the last pool score from Today. Stay on Today and see four qualifiers. Choose the Draw view, review and lock. Publish verified results separately. Correct the final and check that the prior public score remains visible until republished.
6. On a narrow screen, perform the pool swap with no horizontal scrolling or dragging. Repeat using keyboard navigation, readable mode labels and visible focus. In-person usability with first-time operators remains a separate acceptance step.

7. Reopen the published event on the same browser, then on a different device. Verify the stored competition state survives; only the same browser remembers the last board. Verify the classic URL can still open that event.
