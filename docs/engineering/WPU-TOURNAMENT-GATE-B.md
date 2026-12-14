# Gate B — from registration to a verified score

Gate A checks where a confirmed booking appears. Gate B checks what happens when four people use the system together: an organiser, a player and partner, a captain, and a scorer. Use a fresh test event. Do not repurpose the already-seeded live Harbour fixture, open real entries, or touch Manshi Cup.

## Reproduce the complete scenario

With Node.js 24 in the repository:

```sh
npm ci
npm run build
npx playwright install chromium
WPU_QA_GATE_B=1 npm run solo:tournament -- --verify-tournament-day
```

This creates a new event in a temporary D1 database on localhost and signs in fictional accounts in separate browser sessions. It does not send mail, charge anyone, apply to production, or require a hosted instance. The command should finish with `Gate B passed from entries to a verified score`.

## Human test on a fresh, invited-organiser event

Use a new, unlisted test programme and consenting WPU accounts for each role. Ensure the test event is configured for the pilot features before entering any players. Leave global flags alone. With four roles, one person can cover two jobs only if it does not conflict with the assigned match. A scorer cannot play in the match they report.

1. **Organiser — entries.** In [Event Studio](https://worldpickleball.world/event-studio), open **Prepare → Players**. Choose organiser entries for one individual division. Add a player by searching WPU, add a manual player and import a CSV in that same roster. Try adding the same Passport again and confirm it is refused. Use public Passport registration for a *different* doubles division. Each division has one entry method. Use only free test entries. For this acceptance run, CSV is the spreadsheet format tested.
2. **Player and partner — join, wait, claim.** From the public event link, choose the doubles division and create the pair. Hand the private invite link to a second player, who signs in to accept. Fill the draw first so the pair joins the waitlist, withdraw one test pair, then use **Check waitlist → Claim place** from [My entries](https://worldpickleball.world/passport/entries). Both players should see the place confirmed without entering again.
3. **Captain and organiser — lineup and reserve.** Use the event-specific **My team** link. Submit from a phone, check that the other team cannot see your picks, and let the deadline pass for the other captain. Reopen the deadline, submit from the second account, then lock both lineups. Request a reserve substitution after scheduling. Only the organiser’s approval should change the lineup. The court and time must stay unchanged.
4. **Scorer and organiser — safely retry a score.** Assign a scorer to one scheduled doubles match from Event Studio. Have them open [My matches](https://worldpickleball.world/event-studio/official), start the match, mark **Court free**, and report a completed score. If the connection drops, keep the same browser, reconnect and tap **Retry saved score**. The report must appear once, and the organiser must be able to **Verify reported score** before it counts. The automated test deliberately drops the response *after* the server saved the first attempt, then reloads and retries.
5. **Scope.** The scorer sees only assigned matches. Team scores stay with the organiser for the first launch. No official points, payouts, team spreadsheet import or delegated team scoring are part of this gate. Stop before public results publication and closeout, which belong to Gate C.
