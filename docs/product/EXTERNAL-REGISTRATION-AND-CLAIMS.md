# External registration and player claims

**Status: organiser rosters and Passport claims are implemented behind a per-event gate.** Ranking reconciliation and automatic claim delivery are not implemented. External registration should not block running a WPU tournament or require the organiser to create accounts on anyone’s behalf.

## Product rule

**Import an event entrant, not a user account.** Each player starts as a private, event-scoped entrant with a stable reference. It can occupy a draw slot, be checked in and receive a verified event result. It has no login, no Passport ID, no automatic affiliation, and no public profile. Claiming attaches an existing or newly verified Passport to that entrant. It does not move a bracket position, recalculate a schedule, rewrite a result or create a second Passport.

## Organiser workflow

1. Publish the saved division setup. This does not open WPU sign-ups. In **Prepare → Players**, choose **Add player** (or **Add pair**) or **Import roster**. Manual and imported entries share one roster.
2. Download the Excel or CSV template from the import panel. Fill the `Roster` sheet in Excel, or keep the CSV header unchanged. Use one row per player with `first_name,last_name,gender,date_of_birth,player_id,team_id`. In doubles, use the same team ID for both partners. Leave team ID blank for singles. The older three-column CSV still works for unrestricted divisions.
3. First and last names are required. Gender is validated when the division has a gender rule. Enter date of birth only when needed, in YYYY-MM-DD format. An age-restricted division requires it and checks age on the event date. Do not include contact or payment details. XLSX is read in the browser and DOB and gender stay in the organiser roster, outside public results, exports and Passport.
4. Reuse a source player ID across files, or explicitly select an existing event player when adding a manual entry. Names alone never link records. Preview checks pairing, capacity, duplicates and eligibility. Exact retries don't add entries twice. Use **Manage entries → Edit event roster** to correct or remove an entry before the Live draw is locked. If the same player appears in another division, do not overwrite their identity from one entry.
5. Go to **Live → Players** to check in and lock entrants. Singles and doubles use Round Robin or Pools + Knockout in this pilot. Online and organiser-entered registration cannot mix in the same event. No player accounts, Passport credits or ranking awards are created.

Use **Event options → Delete event** to take an unused or external-only test event off the public site, including its results. The **Deleted** tab can restore it as a private draft. Events with WPU entry history are protected. This does not erase account or competition records.

### Deployment and rehearsal

The import button and endpoint require the `wpu-event-external-rosters-v1.sql` and `wpu-event-organiser-roster-v1.sql` database migrations and an exact `WPU_EXTERNAL_ROSTER_EVENT_ID` allowlist. Manshi Cup is an explicitly selected production test event. If online sign-ups are configured, the organiser can choose **Switch to external roster**. The switch removes only unused online registration records, keeps the saved setup, and is refused if any WPU entry history or saved live draw exists. Do not use a shared or active event for a test. Remove the flag to close the import path; verified public editions are not withdrawn by doing so. Existing registrations do not require the migration to keep working. Existing completed pilot records must remain readable.

To replay the full pilot with fictional names against an isolated Cloudflare D1 runtime:

```sh
npm run build
npx playwright install chromium
WPU_QA_NATIVE_D1=1 WPU_QA_EXTERNAL_BROWSER=1 npm run solo:tournament -- --verify-external
```

## After the event

1. Publish the verified result. In **Prepare → Players → Passport claims**, choose the organiser-entered player, then **Issue claim**. Enter a known email to require a Passport verified to that email, or confirm you checked the player in person before handing them an unbound code. Copy and share the link privately yourself. Nothing is sent automatically.
2. A link expires after seven days. Replacing it invalidates the old one. The code is stored in the browser's URL fragment during handoff, never in the sign-in URL, and WPU stores only its hash and a keyed hash of the optional email. No date of birth is checked or revealed at this step.
3. The player signs in with their existing Passport or creates one through normal email verification. They review the signed-in Passport and the verified results before confirming. One claim covers all published divisions attached to the same event player key. Each doubles partner claims separately. WPU never joins records by name or date of birth.
4. The link is to the permanent person ID and current verified result. Replay is safe and a republished correction refreshes the same Passport record. A Passport cannot claim overlapping entries entered under two different player keys in the same event division. Other suspected duplicates need a human review, especially if they used different email addresses or the organiser gave the same person separate keys in different divisions.
5. To undo a mistaken claim, an authorised organiser chooses **Revoke**, records why, and issues a fresh link if appropriate. Issue, claim and revocation are audited. The official results do not change. This pilot issues no ranking points.

Deployment also requires `wpu-event-passport-claims-v1.sql`. Removing the pilot event flag closes new claim actions without removing previously linked records.

## Sequence and acceptance

1. **After match-day sign-off — import and run one event.** CSV/manual roster, review and retry-safe import, check-in, draw lock, scheduling, scoring and verified results. Pilot free, externally registered singles and doubles only. The pilot must finish with participants having no WPU accounts.
2. **Claim and reconcile.** Test a player with an existing Passport, a player with a new Passport, two distinct doubles claims, a wrong or conflicting claim, a manual review, and a claim after republication. Prove that no other Passport, court booking, draw position or verified result changes.
3. **Rankings and integrations.** Agree award activation, correction, expiry and reversal rules, then test publishing and importing twice without doubling results or points. Add named provider adapters, larger imports and team rosters only after the CSV and claims path works.

Keep the full local Match Day Test Cup for authenticated technical acceptance. The browser-only Cup is safe for a quick phone rehearsal but is not proof of real registration or claim acceptance.

## Add players from WPU, manually, or from a spreadsheet

In **Prepare → Players → Edit player list**, select **Add player** or **Add pair**. Each slot can use **Search WPU players**, an existing event player, or manual entry. In doubles the two players may come from different sources. **Import Excel or CSV** is available on the same list and retains the existing preview-and-confirm workflow.

WPU search requires organiser access to the event and an editable organiser roster. An exact full Passport ID finds a verified active player with that shared ID. Name search finds players who enabled organiser discovery in Passport and players already confirmed in that event. It returns only display names and Passport IDs. Dates of birth and gender from a selected Passport are used server-side for division eligibility and are not shown in search or returned to the roster editor. Linked players retain the same participant identity for duplicate and scheduling checks. Saving does not publish the event or open a registration window.

A player may change name discoverability in **Passport → Privacy & account**. Profile visibility defaults to private. The preference does not create a public player profile, and changes are recorded in the identity audit. The event allowlist and the existing online-registration and Live draw protections remain in place.

### Acceptance and next development

Run the isolated external-roster HTTP and mobile test with `WPU_QA_NATIVE_D1=1 WPU_QA_EXTERNAL_BROWSER=1 npm run solo:tournament -- --verify-external` after building the app. It verifies name and exact-ID lookup, a mixed Passport/manual pair, a CSV import into the same list, duplicate protection, organiser scope and no publication of the synthetic event. The authenticated Worker suite covers opting in and out.

In Phase 1, extend the same identity selection to team rosters and captain handoff, including reserves, deadlines and reviewed substitutions. In Phase 2, prove verified identities prevent double bookings across team and individual divisions. In Phase 3, use the same roster to compare rehearsal and disruption recovery against an incumbent. Widen organiser-roster rollout only after independent acceptance across a second event.
