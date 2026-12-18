# WPU tournament launch test guide

Follow the [launch pipeline](../product/WPU-TOURNAMENT-LAUNCH-PIPELINE.md). A synthetic acceptance pass is not human sign-off. Keep Manshi Cup outside every test, including live checks. Use dedicated test accounts and a fresh event for first-host and role handoffs, never the existing seeded Harbour event.

## Run the isolated checks

Run `npm ci`, `npx playwright install chromium`, then `npm run test:tournament` with Node.js 24. This runs the unit and service tests, the production build, and the local HTTP and Chromium scenarios for organiser approval, formats, referees, team captains, roster imports, scheduling, public results, and closeout. The payment service tests use simulated provider responses. Use `WPU_SOLO_CHROMIUM` to point to an existing Chromium executable or `WPU_SOLO_PORT` to select a free local port.

Use Node 24, `npm ci`, `npm run build`, and `npx playwright install chromium`. The launchers create disposable data, do not send email, and do not write to production.

| Pipeline step | Command | What should pass |
| --- | --- | --- |
| 1. Gate A | `WPU_QA_HARBOUR_COURT_SEED=1 npm run solo:tournament -- --verify-tournament-day` | A confirmed delay reaches the player, captain, public page and venue board. A preview moves nothing. |
| 1. Gate B | `WPU_QA_GATE_B=1 npm run solo:tournament -- --verify-tournament-day` | One fresh event tests organiser entries, partner confirmation, waitlist, captain deadline and substitute, and assigned score-report retry. |
| 2. Gate C | `WPU_QA_HARBOUR_STUDIO_BROWSER=1 npm run solo:tournament -- --verify-tournament-day` | All three divisions publish and export. Corrected results replace old editions only after republication. The previous receipt can no longer download as current. A new sign-off issues a new receipt. |
| 3–4. First host and public page | `WPU_QA_HOST_ONBOARDING=1 WPU_QA_NATIVE_D1=1 npm run solo:tournament -- --verify-public-rollout` | A first host drafts privately, is sent back for changes, then approved. Only the approved host gets the private event. Deliberate publication is separate from opening entries. The signed-out schedule and venue views are reachable. The approved free singles path needs no per-event flag. |
| 5. Point scoring | `node --test tests/referee-rally.test.mjs` then `WPU_QA_GATE_B=1 WPU_QA_REFEREE_RALLY=1 npm run solo:tournament -- --verify-tournament-day` | The referee can record side-out rallies, undo one, retry a saved action after a committed response is lost, and hand over devices. A different account cannot score the match. The report is not a result until verified by the desk. |
| 6. Operational regressions | Run Gate C and `WPU_QA_NATIVE_D1=1 WPU_QA_LAUNCH=1 WPU_QA_MANSHI_BROWSER=1 npm run solo:tournament -- --verify-manshi`. | Uses a **fictional** Manshi fixture only. Checks Go Live, mobile and desktop operations, shared courts and real rest, an active match that stays put, and a stale delay that must not apply. In-venue recoverability is a separate human test. |
| 8. Standalone knockout readiness | `WPU_QA_NATIVE_D1=1 WPU_QA_KNOCKOUT=1 npm run solo:tournament -- --verify-singles` | Sandbox evidence for the existing standalone single-elimination pilot, not a general release. |

## Organiser applications pilot

1. Share [Become a tournament organiser](https://worldpickleball.world/workspaces/organiser-application). There is no invitation step. From that page, one email code signs in existing members or leads new users through account creation and consent.
2. The organiser opens [Become a tournament organiser](https://worldpickleball.world/workspaces/organiser-application) with their verified account, optionally selects an earlier enquiry matching their verified email, and submits. They can see their status on the same page.
3. In [Tournament admin → Needs review](https://worldpickleball.world/workspaces/tournament-admin?view=review), select the application and enter a decision note. Use **Request changes**, **Decline**, or **Approve organiser**. Approval gives the organiser a workspace and no event. They open [their Event Studio dashboard](https://worldpickleball.world/event-studio?workspace=mine) and create their own private tournament. Check access under [Approved organisers](https://worldpickleball.world/workspaces/tournament-admin?view=approved).
4. The approved pilot workspace currently runs free singles, doubles and mixed doubles divisions with round robin, round robin plus knockout, single elimination or double elimination, plus one configurable team division. Its links are unlisted, excluded from rankings and official sporting records, and show the test label. Normal referee assignment and explicit Go Live still apply. Never use a real event for this run.

For the guided first tournament, check that the approved organiser sees no sample or draft. Reopen the event from their dashboard at three points: after publishing, after saving registration settings, and after opening entries. The guide should show **Set up free registration**, **Open free registration**, and **Invite players and wait for entries to close**, respectively. Finish the trial and reopen again to see **Tournament signed off**. The doubles and team walkthroughs should explain those formats without creating a draft. The team desk supports one team division per event and publishes verified tie results separately.

Use `WPU_QA_ORGANISER_APPLICATIONS=1 WPU_QA_NATIVE_D1=1 npm run solo:tournament -- --verify-public-rollout` for the isolated lifecycle. The earlier event-first pilot remains separate.

After approval, check **Approved organisers** in Tournament admin. It shows the workspace and whether access is active. Pending requests tied to the same WPU Passport identity leave the review queue without being deleted, and an old review link cannot approve them again. A linked competition enquiry also leaves the pending inbox. Unlinked enquiries and other applicants stay in place.

## First session with four people

Use a **new, unlisted acceptance event** with one free singles round robin and no real rankings. The organiser also plays. Two other people register as players. The fourth person referees and checks the spectator view in a signed-out window. Arrange a separate WPU admin for the approval step. The organiser must have a verified account with no existing organiser workspace. Collect the organiser's and referee's **WPU Passport IDs** privately. Do not share passwords or sign-in codes.

| Who | Where | What to do and what to look for |
| --- | --- | --- |
| Organiser | [Become a tournament organiser](https://worldpickleball.world/workspaces/organiser-application), then [your Event Studio dashboard](https://worldpickleball.world/event-studio?workspace=mine) | After approval, choose **Create your first tournament** and set up a fictional Open Singles event. Reload and confirm the draft is still private. **Review & publish → Publish event page → Publish event**. From **Players**, set the deadline a few minutes after all three players can sign up and before the first match. Save setup, then open entries separately. Copy the pilot link from **Overview → Share event**. Register yourself as the third singles player. |
| Two players | Pilot link from the organiser, then [My entries](https://worldpickleball.world/passport/entries) | Enter singles, verify confirmation, and check in for the test. Once the schedule is live, find **My next match** without help. Note the court and venue-local time. Check the card again after the desk applies a delay. |
| Organiser | [Event Studio](https://worldpickleball.world/event-studio) | Once the entry deadline passes, check in players, lock the draw and schedule the three matches. **Pause new entries** does not close registration for draw locking. Rehearse first. Start the live test and preview a delay on an upcoming match. Verify no other screen changes during preview. Apply the delay and compare the new time to the player card and spectator board. Don't move a match already in progress. |
| Referee | [My matches](https://worldpickleball.world/event-studio/official) | Open the assigned match on a phone, score point by point, undo one point, interrupt the connection and reconnect. Retry the saved action if offered. Ask the desk to release the device, resume on another one, and submit the result. Confirm someone else can't score your assignment and the result is pending until verified. |
| Spectator, signed out | Pilot link → **Match-day schedule → Open venue court board** | Check the schedule and correct venue time. After the delay, check both public views agree with the player's card. Open on a phone with larger text and find the result without an account. This may be done by the referee in a private window. |
| Organiser | [Event Studio](https://worldpickleball.world/event-studio) → **Live → Results** | Verify and publish all three singles results, export and sign off. Correct one result and give a reason. The public edition must hold until republished. Check the old receipt is no longer current, sign off again and download the replacement. |

Record pass or fail, device, page, what you expected, what happened and where you needed help. Hide identifiers and sign-in information in screenshots. This is a first live singles pass, not full rollout approval. Use a separate registration-only doubles drill to test partner confirmation with four people. Bring at least six distinct players for a full doubles draw (three pairs), plus a non-playing official. Run the captain lineup, reserve and substitution checks as a separate team drill before advertising team hosting. For public team labels, verify they are absent by default, only change after explicit republication, and never reveal lineups or private notes.

## Multi-format live trial

Start a new fictional event in [My Event Studio](https://worldpickleball.world/event-studio?workspace=mine). Create **Open singles → Round robin**. Under **Event options → Event settings**, add **Open mixed doubles → Round Robin + Knockout**. Publish once, then set up and open free entries for both divisions. Have a player join both, and confirm four mixed pairs through partner invitations. After the deadlines, check in and lock both rosters. Try booking the same court at the same time, then try a separate court with an overlapping player. Neither booking should save. Stagger the divisions, rehearse, go live, run mixed pool play and the knockout, publish and export both results, then sign off once for the whole event. Switch **Guide division** in Overview when moving between divisions. Ranking-gated entry can be tested using a fictional cutoff snapshot in a managed event.

### Knockout brackets and team division

1. Add **Singles → Single elimination** to a fresh test event. Enter at least three players to see an opening bye. Open entries, check in, open **Review seed order**, and reorder seeds before locking the bracket. Check that an available bye goes to a top seed. Schedule from **Live → Draw**, rehearse, then review Go Live. Assign a referee to the scheduled opener. Have the referee record points and submit the result from **My assignments**. Verify their report in Event Studio and check that the winner advances only after verification. Finish the bracket, publish, export and sign off.
2. In a separate test event, choose **Singles or Doubles → Double elimination**. Check in at least three entrants and give the highest seed the bye. Schedule the bracket, including the conditional reset, then confirm Go Live. Verify one opening score and follow its winner and loser to the next matches. Have the losers’ bracket winner win the grand final and confirm the reset is required before publication. After the reset, try correcting the grand final to remove that played match. Confirm WPU blocks the correction. Correct the reset score with a reason, publish, export and sign off. In another run, have the winners’ bracket entrant win the grand final and confirm WPU removes the reset and releases its court slot.
3. Add one **Team event** division. Open **Team event setup** and choose team round robin, pools + knockout, or single elimination. Edit the match lines and roster rules, save setup, and publish the event. Open **Players** in the team division. Invite captains and players, nominate reserves, check in teams, and lock the draw. Two teams are enough for a single-elimination final, and four are needed for pools + knockout.
4. Set a lineup deadline and use separate Captain Desk sessions. Test that one side cannot see the other lineup before locking. Nominate a reserve, request a substitution, and have the organiser approve it. Schedule the ties. Assign a non-playing referee to a team line using their WPU Passport ID. Open My matches, score points, undo one, release the scoring device from the desk and resume on another device. Submit and verify the referee’s report, then verify each tie and publish team results. Check the unlisted spectator schedule and results, export the CSV and sign off. If there are standard divisions in the same event, sign-off should wait for them as well.
5. For each case, leave the event off the public calendar and confirm no official sporting record or ranking points were issued. Existing events, including Harbour and Manshi Cup, are not test fixtures.

## Schedule workspace

Use a fresh unlisted organiser tournament with singles and doubles. Enter the same verified Passport in both divisions.

1. In [Event Studio](https://worldpickleball.world/event-studio?workspace=mine), open **Court board → Venue setup**. Save two courts, their opening hours, match duration and minimum rest. Publish the event page. Confirm its signed-out **Match-day schedule** shows that times are pending.
2. Open **Court board → Publish schedule → Preview provisional programme**. Confirm that this preview displays approximate playing windows only. Publish it and check the signed-out public page.
3. Check in players and lock both draws. Open **Court board**. Alternatively, follow **Open court board** from Draw. Choose **Suggest a schedule**, then confirm. Check both divisions, overlap, shared-player rest and the saved court names. The spectator page should still show the provisional programme, and player Passports should have no fixture times.
4. Choose **Move match** for a scheduled match. Check the suggested court and time. Open **Other times** to choose manually, or close the panel to keep the existing booking.
5. Open **Publish schedule → Preview detailed fixtures**. Confirm publication. Check the same times on the signed-out event page, venue court board and in both divisions in Player Passport. Move a future match and check the published times update. Check **Event day → Court board** for **Now**, **Up next** and **Running late?**. Repeat on a phone without coaching.

Older tournaments that already have visible fixtures retain their existing public schedule. The new publication flow keeps a fresh managed event’s venue plan and fixture times private until the appropriate publication step.

### Court board navigation and knockout configuration

1. On a fresh event with the schedule workspace, open **Overview → Open court board**. Then open **More → Venue setup**. Confirm the heading says **Venue setup**. Choose **Back to court board**. Open Venue setup again and then use the **Court board** workspace tab, or its equivalent in the mobile View menu. Both routes should land on the board even when Venue setup was last open.
2. Save a schedule, search the match desk by one match code, and move that match. Confirm the code is the same in the schedule, match desk, referee’s assigned match and verified export. For a pool with four entries, check that D1–D4 stay beside their entries as standings are updated.
3. On a fresh singles or doubles event with four pools and two qualifiers per pool, use **Fixed A–D / B–C crossover** and check all four opening pairings. On a separate random draw, use **Swap qualifiers**, check the preview and lock the draw. Try an illegal same-pool matchup or protected seed move. Save one valid change to the locked draw before scheduling; the control should disappear after knockout bookings exist.

### Multi-day scheduling release check

The [Court board navigation mockup](../design/WPU-Court-Board-Navigation.html) is the reference for the workspace entry points.

1. Use the disposable three-day fixture in the external-roster HTTP suite. It creates 94 people, four divisions, eight courts and 98 fixtures. Two players enter all four divisions. Restrict the last day to one 20-minute slot and use **Review whole event**. Inspect the uncovered matches and the share of each player's entered divisions that the proposal covers. Open the full set of courts and verify a new review can cover all 98 fixtures.
2. Commit the reviewed proposal. Change a court by dragging the match to a court heading on desktop, or selecting **Move** from the card on a phone. Verify a review appears before anything is saved. Repeat using the keyboard. Open **Other times** to choose an exact legal slot.
3. Verify four quarterfinals, two semifinals and a final are reserved for the first division. Enter its pool results and lock the knockout draw. Compare the booking IDs, dates, courts and times with the reservations. Score one quarterfinal and verify the feeder fills its semifinal without changing the slot. Try delaying a feeder past its dependent round and verify that the review flags the order conflict.
4. On a four-pool team fixture, use **Swap team qualifiers**, check the proposed tie changes, then save. Verify that the same move is blocked once affected ties have lineup setup, court bookings or a started match. Existing booked team lines participate in shared-court conflict checks. Whole-event recommendations create singles and doubles bookings. Team lines continue to use team fixture scheduling.

### Remove an unused published division

On a disposable published event with two divisions, remove the unregistered division from the saved draft. In **Event day → Results → Event closeout**, verify that its row says **Removed from draft · Still published**. Open **Review programme changes** and publish the draft. Confirm the row disappears and the retained division remains public. Existing registration safeguards continue to apply.

### Manshi Cup

From the published Manshi Cup Overview in [Event Studio](https://worldpickleball.world/event-studio?event=6d055b0d-5ed4-41d5-8ed4-ffc0c8a80ae7&step=live), choose **Open court board**. The court board is visible immediately. Use the court selector on a phone. Open **More → Venue setup** when venue hours need editing.

1. In **Plan schedule**, select the original event day. Click **Review suggested schedule** and check the dates, times and courts. For the 14-match fixture, choose **Save 14 bookings**. Existing bookings and started matches stay in place.
2. Tap an upcoming match on the board, choose **Move match**, and review the single recommended time. Use **Other times** for a manual choice. Confirm and verify the new booking on the board.
3. Choose **Match day → Running late?** on the affected court. Preview the delay, check the before-and-after times and confirm. The delay shifts eligible upcoming matches on that court, checks clashes and player rest against the other courts, and offers checked alternatives when the requested change is blocked. Matches in play and completed matches keep their bookings. If the whole-court delay cannot fit, choose a shorter delay, or open an upcoming match and select **Delay from this match**. The original event day can be used for this historical workflow.

For a division’s scoring, open **Draw → Edit format** and save **Match scoring**. On the live Overview, **Apply saved rules** is available if upcoming fixtures still use older settings. Open an unplayed match and confirm its points target and number of games in the score form. Started matches, referee reports and recorded results retain their applied rules.

## Recover an unavailable court

Use a new managed, unlisted tournament with free singles and doubles, a player entered in both divisions, and two courts with saved opening hours. Give Court 1 an in-play match and upcoming matches in both divisions. Leave enough space on Court 2 to take the later matches. Record the court and time shown in [Player Passport](https://worldpickleball.world/passport/entries), in the affected referee’s [My matches](https://worldpickleball.world/event-studio/official), and on the signed-out court board from the organiser’s event link.

1. In [Event Studio](https://worldpickleball.world/event-studio), open **Event day → Schedule → View full court board**. On Court 1 choose **Running late? → Court unavailable? Move matches → Find another court**.
2. Read the before and after list. It should propose Court 2 and preserve start times where possible. Refresh the player, referee and spectator views before applying. They should still show the original bookings. On a phone, check that the review fits the screen. With a keyboard, check that focus moves to the review.
3. Choose **Apply to live schedule**. Refresh the three views. Verify the moved matches show their new court and the in-play match is still on Court 1. In another organiser tab, try confirming a preview taken before the move. It should ask for a fresh preview.
4. Try a manual move that would put the shared player on two courts at once. The desk should reject it. Move the match to a free slot with enough rest, review, and apply. If another court cannot take the whole group, use **Rehearse across divisions** to review smaller moves. Upcoming team matches on the affected court need to be addressed in the team desk first.
5. If a court is unavailable for future bookings, record that separately in the venue plan. This action moves existing singles and doubles bookings. Share the test event link and report any differences across roles.

## Choose four pools for 13 teams

Use a fresh, free, unlisted managed test event with one team division. Keep existing draws in Manshi Cup and Harbour out of this test.

1. In [Event Studio](https://worldpickleball.world/event-studio), select the team division and open **Prepare → Overview → Team event setup → Change team rules**. Select **Pools + knockout**. Add 13 fictional teams under **Teams and seed order** and choose **4** under **Number of pools**.
2. Save private team rules and reopen the event. Confirm the setup still shows four pools with one group of four and three groups of three. With fewer than eight teams, four pools should be unavailable.
3. Choose **Rehearse these rules → Open tournament draw**. Check Pools A–D contain every team exactly once. Simulate the pool stage and create the quarterfinals. Check eight qualifiers, one winner and one runner-up per quarterfinal, and four quarterfinal ties.
4. For live acceptance, use a fresh managed event with eligible rosters and checked-in teams. Lock the draw after reviewing the group count. Confirm the scoring rules are saved, then verify all pool ties and check that the four quarterfinals match the standings.
5. For a standard singles or doubles **Pools + knockout** division, use **Draw → Check-in → Number of pools** before **Generate pools**. Check the size preview and choose how many entrants advance from each pool. With 13 entries, the suggested three pools can be overridden with four.
6. For pools-only play, choose **Round robin**, then choose the group count in the same check-in or team setup control. One pool is the default. Complete every pool, publish the pool standings and sign off. Check that the flow offers no knockout round and that public results show separate standings.

## Get ready and Event day

For a completed singles or doubles match, use **Event day → Overview → Record result** even when the court is unassigned. Confirm the first completed result in the division. Check that it changes the standings without creating a court booking or enabling court starts. Schedule a remaining match and complete **Go Live** for court play, then verify and publish both results. Use **Needs score / Scored** and player search to find the test matches again. Walkovers use the scheduled match controls.


On the fictional event’s overview, check that publication, online registration and scoring have separate statuses. With matches still unassigned, the next action should open Courts and the scoring checklist should be available below it. The **Share event** control opens sharing over the current workspace. After completing the checklist and confirming **Go Live**, the overview should show **Scoring enabled**. Repeat on a phone.

Use a fresh unlisted managed event. Leave Manshi Cup and Harbour out of the test.

1. Open **Get ready** and follow the next task to **Venue & courts**. Name two courts and set their opening hours. Check that the venue plan is saved. Add another event day with one court closed.
2. Review the division’s rules on Draw. Preview and publish the event page, open registration, check in the entries, and generate the draw. Confirm the tournament opens to a clear next task after returning to Overview.
3. In **Event day**, open the division’s assignment controls and select the saved courts for a date. Use **Preview court assignments** to check the match times and court names. Confirm only after the preview is right. A court closed on the selected day must be unavailable.
4. Rename a booked court in **Get ready → Courts**. Return to **Event day** and check that the new name appears on the same bookings. Review the shared schedule with a second division before making another booking.
5. Use **Practise the schedule** from venue planning to test a delay without changing court bookings. Confirm Go Live from Event day, open a scheduled match and hand it to a referee. The referee should see their next assignment and the point scorer. Completed-score entry and releasing the court are under the alternate score controls.
6. Repeat with phone width and enlarged text. Give a new organiser and referee only the goal. Record any step where either needs coaching, searches for a duplicate control, or is unsure whether a change was saved.

## Guided setup and match day

Use a fresh unlisted managed test event and consenting test players. Keep existing tournaments out of this run.

1. From [your events](https://worldpickleball.world/event-studio?workspace=mine), create a tournament. In **Event settings → Divisions**, or in **Prepare → Draw → Edit format**, choose **Round robin + knockout**. Check **Division rules** for who advances, knockout seeding, scoring and countback. Use four pools and choose pool winners only for a four-entrant bracket. Choose **1 game, rally to 15** in pools and **best of five, rally to 21** in knockout.
2. Review and publish the unlisted page. Confirm the public page still shows registration closed. Set up and open entries separately, take entries, close registration, check in players and generate the draw. Verify saved rules in Draw and schedule the opening fixtures.
3. In **Prepare → Courts**, use **Practise this schedule** or the guide’s rehearsal action. Try a delay and check the before-and-after times. Confirm the draw, courts and sample scoring checks. Review readiness and choose **Go Live**. The organiser should land on Courts.
4. Open the match on Courts and assign a verified referee. On a phone, open [My matches](https://worldpickleball.world/event-studio/official), start the assigned match, and select **Use this device to score**. Give the receiving side the first rally, check that it scores and serves, then undo. Finish the game under the saved rule and submit.
5. In the organiser view, check **Scores to verify**. Verify the score, complete pool play, review qualifiers and lock the knockout. Check the knockout scorer uses the separate rules. Publish verified results, check the public edition and sign off.
6. On a separate team fixture, configure a line's scoring under **Change team rules**, save the private team rules, and assign an official to that line. Verify the same rule on the official and organiser scorecards. Team ties and any decider remain separate from line scoring.

**8/88 acceptance.** Give the organiser and referee the goal without the steps above. Repeat at phone width and with enlarged text. Each role should find the next action and tell whether it worked. Record the first task that needs coaching.

## Configure points and countback

Use a new unlisted event. In singles or doubles, open competition settings and find **Points and ties**. In round robin, choose **Pool points** under **Rank by** to show those controls. For teams, open **Team event setup → Change team rules**.

1. Choose four points for a win and one for a loss. Check that the worked example shows nine points for two wins and one loss.
2. Switch between **Head-to-head first** and **Overall point difference first**. Check the tie example changes the winner and the ordered rules explain how any remaining tie is resolved.
3. Save and reopen the settings. For a standard division, publish the setup before opening registration. For teams, lock the draw after reviewing the saved rules. Compare the standings and qualifiers with the chosen countback after every pool match is verified. Check the published results show the same rule. Use a fresh event for any comparison requiring a different policy.

## Edit groups after generating the draw

1. Create a fresh unlisted test event with 13 entries and a pools or pools + knockout division. Generate the draw without scoring. Open **Live → Draw → Pools**. For teams, open **Live → Draw**. Check that every name appears on the same page.
2. Set **Number of pools** to four. The cards show the proposed assignments and sizes 3, 3, 3, and 4 in some order. Choose **Move** beside a name, choose a destination, then choose **Move to Pool B** or pick another name and choose **Swap places**. Check that the names update immediately. A two-entry pool allows a swap.
3. Optionally open **Points and countback** to choose four points for a win, one for a loss, and **Head-to-head first**. Review the matchup and booking impact, then click **Save draw changes** once. Refresh and verify the pool count, assignments, and rules. Matches with the same opponents keep their existing setup.
4. If a match is already in play, try separating its opponents. The save is blocked. Save the first point from the referee desk or a match score from Event Studio. Draw still shows assignments and standings with **Groups locked · scores have been saved**.
5. **Prepare** and **Rehearse** show the same inline editor in the private draw planner. A save there affects the current private preview. Save the actual competition draw in **Live**.

## Starting scores in Open Doubles

Create a managed **Open Doubles → Round robin** test. Under division settings, enable starting-score handicaps. For the women’s pair versus men’s pair matchup, give the women’s pair three points and set the target to 15. Enter three pairs covering women’s, men’s and mixed pair categories. Check in, lock, schedule, rehearse and confirm Go Live. On the assigned referee’s **My matches** page, start the handicapped game and confirm the women’s pair starts at 3, the first server starts on the right, and a game ends at 15 with a two-point lead. The head start repeats in each game of a series. Verify and publish results, then compare the result page and export before sign-off. This test does not award ranking points.

## Ranking cutoff with fictional test points

Create a fresh test event with **Men’s Doubles → Round robin**. In division settings choose **Ranking cutoff**, the Men’s Doubles track, a minimum of 100 points and a cutoff date. Publish, then open **Players → Registration settings**. Add a test snapshot using WPU Passport IDs for consenting testers. Enter one ID and point value per line, with a comma between them. Give the six qualifying players at least 100 points and one additional tester 99. Leave another tester out of the snapshot. Open entries and confirm both of those testers are blocked, including when accepting a qualified player’s invitation. Confirm three eligible pairs, lock the draw, finish play, publish and sign off. The snapshot is locked once entries open. No official ranking records are issued or changed.

## Human checks in a dedicated pilot

1. **Gate C** — In [Event Studio](https://worldpickleball.world/event-studio), publish verified results for all the test divisions. Open **Live → Results → Event closeout**. Review and sign off, expand **Sign-off receipt**, download the JSON and check its edition and divisions. Correct one published result. Check the public page still shows the last verified edition, the old receipt URL is rejected as no longer current, and a new receipt can be downloaded after republication and fresh sign-off. Compare the two division exports. Do not use test scores to create official points.
2. **New host** — Apply through [Become a tournament organiser](https://worldpickleball.world/workspaces/organiser-application) with a verified account that has no organiser workspace. Have a separate WPU administrator review it under [Needs review](https://worldpickleball.world/workspaces/tournament-admin?view=review). After approval, open [your Event Studio dashboard](https://worldpickleball.world/event-studio?workspace=mine). It should be empty and should offer to create a tournament. Nothing is public before the organiser publishes. If an existing tester already has a Women’s Singles round robin draft, reopen it and publish without changing its category.
3. **Public page** — After the host publishes the pilot event, open its shared link in a signed-out phone browser. Check that the page leads with registration before play, schedule when play is underway, and verified results once ready. Use the venue display and **My entries**. Confirm that a draft court change cannot show up on the public board and that no participant identity appears in the court timing rows.
4. **Referee** — Assign an eligible non-playing official to a scheduled standard match. In [My matches](https://worldpickleball.world/event-studio/official) the referee starts the match and taps **Use this device to score**. Set the first server and, for doubles, the player on the right for each side. Record several rallies, undo one, disconnect and reconnect. Use **Retry saved rally action** if an action was not confirmed. From Event Studio expand **Move scoring to another device → Release scorer device**. Resume on a different device and check the confirmed score. Finish and send for verification. The court is released on submission, but the result advances only when the desk verifies it.
5. **Invited-organiser launch rehearsal** — Put the above tasks and the [Gate B role walkthrough](WPU-TOURNAMENT-GATE-B.md) into one run. Then give a different first-time organiser a different venue and no coaching. Test phone, large text and keyboard access. Ask the scorer to switch devices during an outage and the desk to recover from a late court. Record where someone needed help. Do not call the cohort ready until both are able to close out without engineering intervention.

## Where to find submissions

Open [Workspaces → Tournament admin](https://worldpickleball.world/workspaces/tournament-admin) using an authorised WPU account. **Needs review** holds current organiser applications, one selected at a time. **Approved organisers** shows previously approved people and access status. **Competition enquiries** are read-only messages from the public Competition Interest form. **Earlier pilot** keeps the historical draft-based workflow separate. An enquiry does not grant access.

## Opt-in and limits

- Apply the additive `database/wpu-tournament-hosts-v1.sql` only to the intended pilot binding before enabling `WPU_SELF_SERVE_HOSTING_ENABLED=true`. Add only designated first hosts to the server-side `WPU_SELF_SERVE_HOSTING_ACCOUNTS` allowlist (comma-separated account IDs) or the `WPU_SELF_SERVE_HOSTING_PASSPORTS` allowlist (comma-separated, complete Passport IDs). When both are empty, nobody gets first-host access. WPU administrators can review first-time hosts through Workspaces using their verified WPU login and either the existing global WPU admin role or the existing WPU operations appointment (WPU’s own Event Studio organiser grant, intake reviewer and federation publisher, all active). These appointments do not grant any new non-tournament privileges. Ordinary players and organisers cannot see the queue. The separate staff gate for other WPU Control tools is unchanged. Neither a code deployment nor applying the migration approves a host. First-time approval creates a scoped organiser role and a **private** event. An approved host still chooses whether to publish and open entries.
- To run the fresh, unlisted rehearsal, set `WPU_HOST_ACCEPTANCE_EVENT_ID` to the dedicated first-host event before publishing it. The share link works, but the event stays out of calendar and official sporting records. Do not reuse or change the independent Harbour test binding.
- Set `WPU_REFEREE_RALLY_EVENT_ID` to a dedicated, approved referee test event only. This pilot supports traditional side-out singles and doubles, games to 11 win by two, one game or best of three. A lost response can safely retry one locally saved action, not a whole offline game. Confirmed points can follow the match across devices. Team-line point scoring is available in fresh managed test events. Start after the scheduled time and use the assigned referee’s My matches page. The organiser verifies each report before verifying the tie. The separate deciding-game score remains a desk entry.
- Still open for broad launch: independent live organiser sign-off and venue/role rehearsals, richer staff delegation and incident tools, unrestricted standard hosting, team and additional live formats, payments and refund/payout operations, approved ranking rules and reversals, and partner/broadcast integrations. Do not flip global flags or point the new pilot at Manshi Cup to stand in for those steps.


### Scoring rules, match exceptions and knockout placings

Use a fresh fictional singles or doubles tournament with two pools, two qualifiers per pool and a single-elimination knockout. Do the rehearsal and independent live test in that fixture.

1. In Event Studio, open the tournament and go to **Live → Overview**. From **Matches**, choose **Record result** on an unassigned match whose format is one game to 11. Enter 5–21. Choose **Use different rules for this match**, set rally to 21, enter the reason and save as played. Confirm the saved result and the other fixtures’ original rules.
2. Verify the standings beside Matches on desktop or use **Standings** on a phone. Check the match and game records, points for and against, point difference and pool points. Select a player or pair for place and countback details. Confirm the match search persists after toggling.
3. Change the pool scoring in Prepare and choose **Save match rules**. Open the next match directly and confirm the new rules appear. Confirm played fixtures retain their original effective rules. For a previously saved mismatch, use **Apply saved rules to upcoming matches** in the score drawer. On an unplayed best-of-three fixture, use **Add game** after splitting the first two games. Verify the winner after submitting the third game.
4. Under **Rules by knockout round**, enable **Play for third place** and set separate formats for the Final and Third-place playoff. Finish the pools and lock qualifiers. After the semifinals, verify that the winners feed the final and the losers feed the playoff. Assign an official and compare the referee’s displayed format with the desk’s. Finish both matches, publish results and inspect the placings and CSV.


### Multi-division tournament setup

1. In [Event Studio](https://worldpickleball.world/event-studio?workspace=mine), choose **Multi-division tournament**. Name a fresh fictional event and enter its first day and venue.
2. Add Open Singles, Women’s Singles 35+, Mixed Doubles and one team division. In the preview, clear the category and age combinations you do not want. Confirm four divisions are selected.
3. Open **Set shared scoring rules**, set pool matches to rally to 15 and apply it to singles and doubles. Set Mixed Doubles to **Single elimination**. Review the four divisions and choose **Create draft and plan courts**.
4. Add the second day and one named court. Wait for the venue plan to save, then review and publish. In a signed-out window, open the event link and use the Singles, Doubles and Teams shortcuts. Confirm the four divisions appear and registration remains closed.
5. Configure and open entries for the divisions you intend to run. Register a fictional player in two divisions, then rehearse both matches, verify the overlap and move one to a different court or time. Confirm the public schedule and venue board reflect the saved plan. Finish scoring and verify the division results and event closeout.


### Unified Event Day — first release gate

Use disposable, isolated fixtures only. Do not write to Manshi Cup or Harbour production records.

- On the live Overview, find a ready singles/doubles match, choose **Change court** (or **Assign court**), check the proposed booking and confirm it. The same match panel shows the new booking and opens scoring without switching views. Check cancel/close, conflicts, locked matches and stale previews. An unassigned completed match can still be recorded using the existing completed-result path.
- On an integrated shared court board, select an individual match from another division. The match panel opens over the board; after scoring, the board stays open on the selected day/court and refreshes. Confirm the underlying division selection has not changed. Verify a pending official report may be accepted or sent back without automatically publishing.
- Finish the division. Review and explicitly publish from the current view, with no required visit to Results. Review all scores and tick verification; after any revision change the confirmation must be renewed. Public results remain on the previous verified edition until correction publication.
- Run the existing isolated Solo browser test at 390px and 1440px; retain the existing full team and multi-division regression suites, including private rehearsal, court conflicts, corrections and Passport records. The new direct court-board match path and finalisation must also be checked in a fresh multi-division event.
- Scope: first individual match operation slice only; the team tie desk and venue-wide scheduling remain available through their existing flows. Complete team operation integration, placement matches, podium design and independent 8/88 acceptance in later phases.

### Category podium — Phase 3A

Use new isolated fixtures at 390px and 1440px, with a 320px name stress check. Complete a doubles draw. From Overview, open the provisional category podium; verify both player names, the winner and runner-up, and no invented third-place award. Verify the same names appear in the signed-out spectator podium only after explicit publication. Correct the final score locally: the private champion changes, the public champion stays unchanged, and the public edition updates only on verified republication. For a separate fixture with the third-place playoff enabled, verify the actual bronze winner and fourth place, not the two semifinal losers automatically. Round robin honours tied standings; separate pool-only tables do not produce a fictitious overall podium. Existing verified team results retain the Team champion label and show the runner-up only when a final identifies it. Team administrator podiums, team placement playoffs and award ceremony display remain separate release gates. No writes to the protected production events.

### Team Event Day overview — follow-up

On an isolated managed multi-division event, choose a team category and Event day → Overview. Open a current tie without switching to Draw; lineup lock, court allocation, start, score, referee report and tie verification use the existing team commands. Return to current ties; advanced group edits and knockout ladder remain in Draw. Once every result is verified the category podium appears on Overview with its actual champion and verified final runner-up. Review and confirm publication from that same view, and compare the signed-out spectator podium. A corrected result must be verified and explicitly republished; the confirmation is bound to the current revision. Test initial publication at phone width and corrected republication at desktop width, with the whole-event sign-off and export assertions still running. Grouped pool events and unplayed bronze matches never invent medals. Team court-board panel unification and optional third-place team playoff are further separate gates. Preserve existing records and event publication settings.

### Release sequence and independent human acceptance

Team Event Day draft evidence: the initial integrated release candidate passed all 11 CI workflows, including same-view team publication at 390px and corrected republication at 1440px (Actions run 50041602814). Category podium Phase 3A was merged as a8c908a002becb67335d5d11e9729d995507712e after all 12 workflows passed, including the independent phone/desktop screenshot workflow (50042620601) and full Solo regression (50042620603). Retest the team candidate against that main baseline; its earlier result is historical, not release permission. Verify the running WPU revision before calling it live.

For blind usability acceptance, use only fresh synthetic singles, doubles, and multi-division/team events, with a new organiser on phone and desktop. Give them only outcome goals (create, choose/add venue, build entrants and schedule, run matches including courtless score entry where permitted, verify, publish and open spectator view), not click-by-click instructions. Record completion, time, page switches, navigation mistakes and requests for help. Treat any inability to complete a critical path unaided as a design failure regardless of CI status. Never edit, publish test scores to, or generate ranking awards for protected production Manshi Cup and Harbour events.

### Phase 4A — team match from shared court board

In the synthetic mixed Harbour journey at 390px, select a court and open a scheduled team line. Assert the board stays on Courts, the dialog is scoped to one match, the organiser can reveal all tie lines, and Close preserves the selected court. Preview a delay and confirm nothing was written. At 1440px after the existing confirmed team delay and conflict checks, open the moved line, start it using the same dialog, assert the API rejects a delay of the started match, enter 11–8 and save, then close and verify the existing filtered board reflects Finished without navigating. Read the persisted team score via the authenticated HTTP harness. Continue through final verified results and event closeout; keep the existing team, individual, private export and spectator assertions. No production-event scores, venues, courts or records may be changed. Test keyboard Escape, focus restoration and human task completion separately.


### Event Day direct-action regression
Run the synthetic Harbour and Manshi browser suites from the exact PR head. In the shared-division journeys select via the prominent band, verify the matching native selection and unchanged navigation context, measure 44px minimum targets, and confirm the band is absent on the event-wide board. In the launch journey click the locked scoring status and verify focus on readiness, open/close publication review without publishing, then explicitly authorise Go Live and click the enabled status to focus Matches. Verify no overflow at 390 and 1440 pixels. Separately check a division with unassigned courts: click Courts assigned, verify only its unresolved matches are shown, review one booking without saving, and return to the full board. Test production history and read-only availability separately; never mutate the existing Manshi Cup or Harbour records.

### Phase 5B — court cards and detailed timeline

Use only synthetic tournament fixtures for writes. Test at 390px and 1440px. Open the shared court board: Court cards is the default; Detailed timeline is the same schedule, not a separate configuration. Select a date and court, switch views and confirm both remain selected. Cards must show booked courts even on older events without a saved venue plan. Open a match's details to review the code, division and appropriate actions; from Match day open an eligible individual or team match directly, score only the synthetic fixture, close the panel, and confirm the board updated without losing court/day. Preview a delay or move before confirming. Assert the historical Harbour feature gate does not offer the AI schedule recommendation; the managed/imported variants can still use the existing review and confirmation. Verify rehearsal, map and advisory in Detailed timeline, and check the cards and dialog for horizontal overflow. Do not change Manshi Cup or Harbour production records.

### Phase 6A — role desk next-action acceptance

Use a fresh synthetic assigned match. Start it as its official, mark the court free, return to All assigned matches, and check that Score needed is featured before a future match. Report this score opens the existing completed-score editor in one action. Test 390px and 1440px layouts and a 44px primary action. Abort a report, reload, retry the same receipt or discard the local copy using the existing offline regression; confirm organiser verification and assignment isolation still apply. In the captain browser fixture, check the missing-lineup card is identified as a task and remains a one-tap action, inspect the positions-selected progress, submit only an eligible full lineup, reload and verify it becomes Edit lineup. Confirm blind lineups, reserve approvals and deadline enforcement remain unchanged.

### Phase 6B — organiser match handoff

In the fresh Gate B doubles fixture, assign the eligible official through the existing authenticated command and open that exact match from Event Day Overview at 390px and 1440px. Official is a direct 44px action alongside Score and court controls, and shows the existing assigned-official form. Switch to Score and close the panel, keeping the selected division; do not write another assignment. After the referee's receipt is submitted, open Scores to verify, review the report, enter then cancel the return-to-official step, and close; confirm the report remains pending. Continue existing receipt-bound verification, privacy and device/revision gates. Team official controls and all existing sporting rules remain unchanged.
