# Harbour Tournament Day — whole-event acceptance

This is one programme with one event ID, one court plan, and one closeout. It follows the [team delivery gates](../WPU-TEAM-TOURNAMENT-DELIVERY.md), [backend roadmap](../WPU-TOURNAMENT-BACKEND-ROADMAP.md) and [Phase 1 handoff](WPU-TOURNAMENT-PHASE-1.md). Do not use the real Manshi Cup to run it.

## Run the current preflight

From this branch with Node.js 24:

```sh
npm ci
npm run build
npm run solo:tournament -- --verify-tournament-day
```

The command binds to localhost, signs into fictional WPU accounts, creates a fresh local D1 database, and cleans up on exit. It uses a synthetic clock for the lineup cutoff and match-day disruptions. It never sends email, uses production credentials, changes feature flags on a server, or touches the real Manshi Cup. To rerun, use the same command again. The test ends by reporting the currently observed release blocker.

| Part of the day | Expected evidence from the same event |
| --- | --- |
| Set up and announce | Six club teams, top two in each pool advance to cross-over semifinals, with singles and doubles divisions on the same programme. Captains and players are scoped to their own views. |
| Rosters and lineup handoff | Passport join and organiser search, manual reserve, submissions hidden before lineup lock, late submission rejected, then reopened by an organiser. |
| Shared match-day operations | A reserve is approved after scheduling without moving the booking. A singles entrant also plays a team line. Overlapping bookings and insufficient rest are rejected. A delay preview cannot move a match in play, and a stale confirmation is rejected. |
| Results | Six pool ties, two semifinals and a final verify a private team champion. A qualifying correction before knockout changes the right semifinal; once play starts that same change is blocked. Singles and doubles publish verified results, export CSV and organiser audit, and a corrected score changes the visible edition only on republication. No ranking awards are generated. |
| Closeout | The event cannot be signed off while its verified team division lacks public results. The test asserts the actual team blocker and fails if an incomplete programme is unexpectedly signed off. A passing CI step is **not** a passing live-release gate. |

## Live dry run and 8/88 sign-off

After the team results path and test-event isolation are in place, run this same programme through Event Studio on the live stack. Use a dedicated event, designated test identities, a clearly marked test page, and keep test records out of official rankings. Test spreadsheet import in its supported division as part of event setup; there is no team spreadsheet import in Phase 1. Do not use the real Manshi Cup or global rollout as the test switch.

1. The organiser creates and announces the test programme, prepares entries, closes registration, checks in players and locks the draws.
2. Each captain uses a phone, accepts the team handoff, submits a lineup, and handles the deadline without help. One captain requests a reserve, and the organiser approves it.
3. The organiser runs both pools and the knockout, triggers the late-court case and confirms a repair. A player who competes in two divisions checks the revised court and start time. Nobody should have to know which engine scheduled their match.
4. The organiser verifies results, corrects one score with a reason, republishes, and exports the verified programme. Players see only the intended published edition. The event can close only after all divisions are supported and verified.
5. Record where each role hesitates, asks for help, or cannot tell which change was saved. Repeat on desktop and phone, with keyboard navigation and larger text. Finish in the normal Event Studio UI, without editing the test database or using an administrative shortcut.

## Release gates still open

- Publish a scoped team results edition from the verified draw. Keep roster data and review notes private. Add team exports, correction/republication, and inclusion in event-wide sign-off.
- Prove the same court and arrival-time information is usable by the organiser, captains and players during a disruption. Shared booking rules passing in the backend do not prove the player-facing experience.
- Isolate the live acceptance event from existing competitions and official records. The local preflight is not an authorisation to turn on a global pilot or write production data.
