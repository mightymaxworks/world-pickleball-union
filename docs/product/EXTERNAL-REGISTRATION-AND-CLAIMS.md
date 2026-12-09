# External registration and player claims

**Status: import-and-run pilot implemented behind a per-event gate.** Passport claims and ranking reconciliation are not implemented. External registration should not block running a WPU tournament or require the organiser to create accounts on anyone’s behalf.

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

- Offer an entrant-specific, expiring, one-time claim delivered to a verified contact tied to the imported record. The player signs in using their existing Passport or creates one through normal verification. No bulk account creation, guessed links, shared team claim or matching by display name. Each partner claims their own record. A shared or unknown contact, claim conflict, or disputed match goes to an organiser review queue with individual evidence and an auditable decision. Don’t give the organiser access to the player’s login.
- Claiming is auditable and retry-safe. Lock against double claims, allow authorised review and reversal, preserve the original verified edition and retain imported contact only as long as needed. Show authorised organisers who is unclaimed or disputed. Keep claim contacts and internal identifiers out of public results. Use the event’s existing publication settings for any participant name that appears.
- A verified event result and a verified player identity are separate. Allow event closeout before claims. Hold unclaimed or disputed records out of public player rankings and Passport totals. Decide which claimed results become ranking-eligible, including any backfill or correction, under the WPU ranking policy. Never award twice across imports, repeated claims or corrected editions.

## Sequence and acceptance

1. **After match-day sign-off — import and run one event.** CSV/manual roster, review and retry-safe import, check-in, draw lock, scheduling, scoring and verified results. Pilot free, externally registered singles and doubles only. The pilot must finish with participants having no WPU accounts.
2. **Claim and reconcile.** Test a player with an existing Passport, a player with a new Passport, two distinct doubles claims, a wrong or conflicting claim, a manual review, and a claim after republication. Prove that no other Passport, court booking, draw position or verified result changes.
3. **Rankings and integrations.** Agree award activation, correction, expiry and reversal rules, then test publishing and importing twice without doubling results or points. Add named provider adapters, larger imports and team rosters only after the CSV and claims path works.

Keep the full local Match Day Test Cup for authenticated technical acceptance. The browser-only Cup is safe for a quick phone rehearsal but is not proof of real registration or claim acceptance.
