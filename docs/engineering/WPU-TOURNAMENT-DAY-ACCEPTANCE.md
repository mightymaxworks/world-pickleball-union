# Harbour Tournament Day — whole-event acceptance

This is one programme with one event ID, one court plan, and one closeout. It follows the [team delivery gates](../WPU-TEAM-TOURNAMENT-DELIVERY.md), [backend roadmap](../WPU-TOURNAMENT-BACKEND-ROADMAP.md) and [Phase 1 handoff](WPU-TOURNAMENT-PHASE-1.md). Do not use the real Manshi Cup to run it.

## Run the current preflight

From this branch with Node.js 24:

```sh
npm ci
npm run build
npm run solo:tournament -- --verify-tournament-day
```

The command binds to localhost, signs into fictional WPU accounts, creates a fresh local D1 database, and cleans up on exit. It uses a synthetic clock for the lineup cutoff and match-day disruptions. It never sends email, uses production credentials, changes feature flags on a server, or touches the real Manshi Cup. To rerun, use the same command again. The test ends after a final-score correction is republished and a second event sign-off is recorded.

| Part of the day | Expected evidence from the same event |
| --- | --- |
| Set up and announce | Six club teams, top two in each pool advance to cross-over semifinals, with singles and doubles divisions on the same programme. Captains and players are scoped to their own views. |
| Rosters and lineup handoff | Passport join and organiser search, manual reserve, submissions hidden before lineup lock, late submission rejected, then reopened by an organiser. |
| Shared match-day operations | A reserve is approved after scheduling without moving the booking. A singles entrant also plays a team line. Overlapping bookings and insufficient rest are rejected. A delay preview cannot move a match in play, and a stale confirmation is rejected. |
| Results | Six pool ties, two semifinals and a final verify a private team champion. A qualifying correction before knockout changes the right semifinal; once play starts that same change is blocked. All three divisions publish verified results and export CSV and organiser audit. A corrected team final changes the public champion only after the tie is reverified and the team edition republished. No ranking awards or official Passport sporting records are generated. |
| Closeout | Sign-off blocks until each division has published verified results. A correction invalidates the sign-off, the old public edition stays visible, and a new audit receipt records all three verified revisions after republication. |

## Live dry run and 8/88 sign-off

Open the [Harbour draft in Event Studio](https://worldpickleball.world/event-studio?event=efe4f8c4-dbef-4cef-9dcb-8b04e924d732) after the Worker release and the append-only private-team D1 schema are verified. The Worker allowlists only this existing draft UUID. Leave the global pilot flags unchanged. The draft has singles, doubles and one six-team pools-plus-knockout division. It is not a public registration announcement. Use a dedicated event, designated test identities, a clearly marked test page, and keep test records out of official rankings. Test spreadsheet import in its supported division as part of event setup; there is no team spreadsheet import in Phase 1. Do not use the real Manshi Cup or global rollout as the test switch.

1. The organiser creates and announces the test programme, prepares entries, closes registration, checks in players and locks the draws.
2. Each captain uses a phone, accepts the team handoff, submits a lineup, and handles the deadline without help. One captain requests a reserve, and the organiser approves it.
3. The organiser runs both pools and the knockout, triggers the late-court case and confirms a repair. A player who competes in two divisions checks the revised court and start time. Nobody should have to know which engine scheduled their match.
4. The organiser verifies results, corrects one score with a reason, republishes, and exports the verified programme. Players see only the intended published edition. The event can close only after all divisions are supported and verified.
5. Record where each role hesitates, asks for help, or cannot tell which change was saved. Repeat on desktop and phone, with keyboard navigation and larger text. Finish in the normal Event Studio UI, without editing the test database or using an administrative shortcut.

## One organiser workspace

Use the **Division** selector to switch between singles, doubles and teams in Prepare, Rehearse and Live. **Players**, **Draw**, and **Results** show the selected division’s tools. **Live → Courts** is event-wide and shows all booked divisions on the same timeline. Open a match’s division to work on the draw, or preview a team delay directly from its booking. Team delay previews move only eligible upcoming matches in that tie on the same court. Singles and doubles delay previews leave team bookings in place and check them for conflicts. Captains still have their separate invitation and lineup desk.

This integration is scoped to the Harbour acceptance event. Other events keep their existing workspace and are not modified by the test.

## Exact match-day handoff

1. In **Prepare → Overview**, use **Team event setup** to save the private run before publishing the programme. Choose Pools + knockout and six fictional team names. Use consenting existing WPU test accounts for captains. No test passwords or sign-in links are created on their behalf.
2. In **Prepare → Players**, set up free entries for the small singles and doubles draws and enter the volunteers. Use the team picker, direct invite, or manual roster controls to fill each team. Nominate reserves, check in all teams, then lock the team draw.
3. In **Draw**, set the first tie deadline. Have both captains open **My team** from their invite and submit from separate devices. Close and reopen the deadline once. Lock both lineups and allocate courts. Request and review one reserve replacement.
4. In **Live → Courts**, test a delay on an overlapping booking. Confirm an in-play match stays pinned. Finish and verify all six pool ties, cross-over semifinals and the final in **Live → Draw**.
5. In **Live → Results**, select the team division, then **Review team results → Confirm publication**. Open **View public team results** and download CSV and JSON. Publish the other two divisions from **Live → Results**.
6. In **Live → Results → Event closeout**, review and sign off. Correct one team final score with a reason in Draw. The old public edition should remain unchanged. Verify the tie, republish, then confirm **Needs review** and sign off again.
7. Check that the public calendar does not list Harbour, the share-link page is marked as a test, and testers’ official sporting records do not show Harbour. Keep the event isolation in place while test records are retained.

The public test results deliberately show team names, standings and match outcomes without disclosing personal roster information or organiser review notes. The real Manshi Cup is not part of any of these steps.

## Harbour court-only test

Harbour’s unlisted test page must be published. In **Live → Courts**, choose **Set up court test matches** and confirm once. This preserves the six existing fictional rosters, adds fictional captains without sign-in accounts, and schedules one team tie plus three singles and three doubles matches. It leaves entries closed and every match unstarted. The action is organiser-only, tied to the configured Harbour event ID, and refuses to replace any existing draw, entry setup, or registration.

**Test Cross-Division Player** appears in singles, doubles and the booked team tie. Preview a five-minute delay from the first **Court 1** match. The first three singles matches and the later Court 1 doubles match should move together only after confirmation. The team tie and Court 2 stay in place. Open a team booking and use **Delay team match** for a separate preview. A move that gives the shared player overlapping matches or insufficient rest should be rejected.

## Gate A — one confirmed delay across four views

This slice is enabled only on the existing published Harbour test event. The public page and venue display expose committed times, courts, division labels and basic match status, not identities, lineups, score review or private notes. The venue display refreshes every 20 seconds while visible. No notification is sent. Results and standings remain on the existing verified publication links.

1. In [Harbour Event Studio](https://worldpickleball.world/event-studio?event=efe4f8c4-dbef-4cef-9dcb-8b04e924d732), open **Live → Courts**. With explicit consent, the signed-in organiser with a verified WPU Passport can use **Use my Passport for the Harbour test** once. This links the existing fictional shared slot to that organiser for Harbour only, preserves the fictional roster label and does not change their profile, results or points.
2. Open [My tournament entries](https://worldpickleball.world/passport/entries) and [My team](https://worldpickleball.world/event-studio/team?event=efe4f8c4-dbef-4cef-9dcb-8b04e924d732) in the same signed-in browser. Look for **My team matches** in Passport and **Confirmed team matches** in the Captain Desk. The captain sees all three lines, the player sees only the lines they play.
3. Open the [test event page](https://worldpickleball.world/events/wpu-test-harbour-tournament-day-efe4f8c4-dbef-4cef-9dcb-8b04e924d732#match-day) and its [venue display](https://worldpickleball.world/events/wpu-test-harbour-tournament-day-efe4f8c4-dbef-4cef-9dcb-8b04e924d732?view=courts) signed out.
4. Expand the later matches on Court 1 and select **Delay team match** on the earliest Harbour vs Metro line. Preview a five-minute delay. Refresh the other views. None should change before confirmation.
5. Select **Apply to live schedule**. In Passport select **Refresh schedule**, in Captain Desk select **Refresh team desk**, and on the public page select **Refresh schedule** (the venue display also refreshes automatically). Verify the same revised time and court. The private views show the previous time, the venue board never exposes personal details, and the singles and doubles times remain unchanged. Report the actual before and after times rather than assuming the untouched fixture still starts at 10:00.

Run the native isolated fixture, sign-in and public-page checks with `WPU_QA_HARBOUR_COURT_SEED=1 npm run solo:tournament -- --verify-tournament-day` after building. Do not run this setup against Manshi Cup.
