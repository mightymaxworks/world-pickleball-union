# Match Day Test Cup

The assisted regression and the human sign-off are separate. Run the regression before handing the test to an organiser. The human pass requires no step-by-step coaching.

## Open on a phone

Open [Match Day Test Cup](https://worldpickleball.world/event-studio/match-day-test-cup) and select **Start Match Day Test Cup**. Follow the card from check-in to court recovery, then publish the practice results, correct the doubles final, and republish. Try **Practice Passport** and the two downloads. Progress is stored only in the browser that ran it. No sign-in, production writes, or local installation is required.

This is a guided browser simulation. It does not replace the authenticated technical run below or the uncoached staff test against the real organiser controls.

## Launch the fictional event

From the WPU repository with Node.js 24:

```sh
npm ci
npm run build
npm run solo:tournament -- --match-day
```

Open [the local Match Day Test Cup](http://localhost:3100/_solo). The launcher is loopback only. For a phone-sized human test on this workstation, use the browser’s device toolbar in portrait. Start at 390 px. A separate physical-device test should use an approved isolated environment, not the real Manshi Cup.

Eight singles players and eight doubles pairs are already confirmed. They share two courts across two days and several fictional players appear in both divisions. The local deadline control and role switcher affect this sandbox only. There are no outbound emails. Restart the command to reset it.

## Give the organiser these jobs

1. End the test entry window. Switch to Organiser Passport, enter Event Studio and find **Match Day Test Cup**. Check in both divisions and confirm a schedule that uses both days.
2. Start a match, then simulate an overrun on its court. Move an upcoming match, check for overlaps and rest conflicts, and verify the current match never moved. Switch to the test player and check their schedule. Use a separate browser profile if keeping both roles open.
3. Finish and publish both divisions. Check the first verified result in the public and Passport views. Keep those views open for the later correction test. They should remain on the first edition until republication.
4. In Live → Results → Event closeout, check the blockers while one division is still unpublished. When both are verified, review the listed revisions, confirm the check and sign off the event.
5. To test reopening, sign off before correcting a final, then save the correction. Confirm the event says **Needs review** and sign-off is blocked while the correction is unpublished. Publish the correction, sign off again, and verify a second receipt with the updated version of only that division. Download the division CSV and private audit JSON. The public event result must not expose the sign-off receipt or private correction reason.

If a participant can’t continue, record the last screen, the action they expected, and any workaround before helping. A test observer should use **pass**, **needed a hint**, or **blocked** for each job. The release gate is completing the jobs without hints. Check the physical phone and venue connectivity separately. Use only a test event. The public guided simulation does not create a real sign-off receipt. This pilot does not cover a referee desk, payments or public team entry.

## Verification notes

- Event-wide closeout is private audit evidence. It currently covers published singles and doubles in round robin and pools + knockout. Unsupported published divisions block sign-off. It never publishes or awards points. The CSV is per division and contains match rows from the last verified edition, not unpublished scores. The JSON is a private review record. It includes the verified results, correction history, and publication editions with provisional points where applicable.
- This singles and Open Doubles fixture proves scheduling and competition records, not ranking eligibility. The separate eligible Mixed Doubles regression checks that correction replaces 150 provisional points with 105, with only one counted result.
- The technical regression runs both divisions end to end against native local D1. It also checks actor scopes, stale schedule protection, the browser closeout downloads at mobile and desktop widths and that the database reopens correctly.

```sh
WPU_QA_NATIVE_D1=1 WPU_QA_MANSHI_BROWSER=1 npm run solo:tournament -- --verify-manshi
npm run solo:tournament -- --verify
```

## Mixed entry test in Event Studio

Use a separate test event enabled for organiser rosters. Set up one Passport division and one organiser-entry division. Each division keeps one entry method. Import a roster or add players under **Players**, then open Passport registration in the other division.

1. Register a player in the Passport division. In the organiser division, use **Manage entries → Edit event roster**, edit the same player and enter their Passport player ID. The name must match and the Passport entry must be confirmed. Leave a different imported player unlinked.
2. Lock both rosters and schedule them on separate courts. Try moving the shared player to the same time on both courts, then to a time with insufficient rest. Both must be blocked. Try starting the second match while their first is still in play. That must also be blocked.
3. Verify that two matches with different, identified players can run in parallel on different courts. An unlinked organiser player must still have a separate time from Passport matches. No name-only identity matching takes place.
4. Publish both divisions and sign off. Correct a result, publish the correction and sign off again. With the linked player’s verified Passport, claim the organiser-entry result. Confirm both division records appear and the corrected result has the latest revision.

Run the native D1 and phone test with:

```sh
npm run build
WPU_QA_NATIVE_D1=1 WPU_QA_EXTERNAL_BROWSER=1 npm run solo:tournament -- --verify-external
```
