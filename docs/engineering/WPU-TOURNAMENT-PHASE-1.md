# Tournament Phase 1 — team roster and captain handoff

This slice follows the [Phase 0 baseline](WPU-TOURNAMENT-PHASE-0.md) and the [organiser registration design](../product/EXTERNAL-REGISTRATION-AND-CLAIMS.md). It targets the private team pilot. No production flag, schema or published event changes are part of this slice.

- Organisers can add a verified WPU player by name or full Passport ID using the same search as individual divisions. Private Passport visibility remains unchanged. Search returns only the name and Passport ID and requires organiser access to the event. Manual team entries do not create a Passport and cannot act as captain. The individual spreadsheet import is unchanged.
- Nominate reserves before locking the draw. Check-in verifies that the starting roster can fill the tie under the age, gender and appearance rules without using a reserve.
- A deadline is set per tie and shown in the device’s local time. It stops new or revised submissions at the exact cutoff. It does not reveal lineups or lock the tie. The organiser can change or remove the deadline before locking.
- A captain requests a named reserve for one locked, unstarted match and gives a reason. The other captain does not see the request or its notes. The scheduled start is blocked until the organiser decides with a note. Approval rechecks eligibility and court conflicts and keeps the existing court and time. Declining leaves the original lineup in place.

## Review it in the sandbox

From the Phase 1 branch, install Node.js 24 and run:

```sh
npm ci
npm run build
WPU_QA_NATIVE_D1=1 npm run solo:tournament -- --team-phase1
```

Open the [Harbour Team Test Cup](http://localhost:3100/_solo) in the same environment. Keep the launcher running. The roles and data on the hub are fictional and reset when you restart it. Do not run these tests on Manshi Cup.

1. Select **Open Event Studio as organiser → Open Teams and check-in**. On **Test Harbour**, choose **Add player** and search for **Darren Practice**. Try both “Darren” and the complete Passport ID shown in the result. Add him. Try **Enter manually instead** with a fictional player, then use **Manage roster → Remove** to undo the test. Try to put Darren on the other team and check that the duplicate is blocked.
2. Under **Manage roster**, mark **Darren Practice** as a reserve for Harbour and **Casey Lim** as a reserve for Summit. Check in both teams, select **Lock team draw**, then **Open tie**. Choose **Set lineup deadline**. To test closure, choose the next available minute, wait for it to pass, and verify the captain cannot submit. Use **Remove deadline** in the organiser desk to reopen submissions, or set a new future deadline.
3. Return to the hub and use the two captain buttons to submit each team’s lineup. Reserves must not appear among starter choices. Before the lock, one captain cannot see the other lineup. Return as organiser, choose **Review lineup lock → Confirm lineup lock**, then **Allocate courts**.
4. Open the Harbour captain desk. Choose **Request substitution**, then a match, the player coming out, and **Darren Practice**. Add a reason and select **Send for approval**. In the organiser desk, check the roster is unchanged and **Start match** is disabled for that match only. Decline with a note and verify the lineup stays the same. Request again, approve with a note, and check that Darren appears on the original court at the original time.
5. Start that match, then refresh the captain’s desk. A substitution is no longer available for that match. Repeat on a phone-sized viewport. Check that role changes, errors and the next action are easy to find without scrolling sideways.

## Automated checks

```sh
npm run lint
node --test tests/private-team-rules.test.mjs tests/team-fixture.test.mjs tests/team-tournament.test.mjs tests/team-field.test.mjs
WPU_QA_NATIVE_D1=1 WPU_QA_TEAM_PHASE1=1 npm run solo:tournament -- --verify-private-team
npx playwright install chromium
for width in 390 1440; do
  WPU_QA_NATIVE_D1=1 WPU_QA_TEAM_PHASE1=1 WPU_QA_TEAM_PHASE1_BROWSER=1 WPU_QA_TEAM_WIDTH="$width" npm run solo:tournament -- --verify-private-team
done
```

The HTTP acceptance checks role enforcement, cutoff and reopening, eligibility, blind submissions, declined and approved requests, and persistence across a database reopen. Chromium exercises the organiser search and deadline controls and the captain-to-organiser substitution flow at both widths. The fixture checks that the synthetic draft was never published.

## Next decision

The rotating shoot-off is a separate Phase 1 follow-up. Agree the rotation, who can play, how points accumulate, and what happens when a player is unavailable before coding it. Phase 2 proves that one verified player cannot be double-booked across singles, doubles and teams, including after an approved substitution. Phase 3 compares rehearsal and disruption recovery with an incumbent on the same test scenario. Keep the main path readable for an eight-year-old or an 88-year-old, and keep advanced match rules out of that path until they are needed.
