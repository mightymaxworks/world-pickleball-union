# External registration and player claims

**Status: proposed feature, not available in production.** External registration should not block running a WPU tournament or require the organiser to create accounts on anyone’s behalf.

## Product rule

**Import an event entrant, not a user account.** Each player starts as a private, event-scoped entrant with a stable reference. It can occupy a draw slot, be checked in and receive a verified event result. It has no login, no Passport ID, no automatic affiliation, and no public profile. Claiming attaches an existing or newly verified Passport to that entrant. It does not move a bracket position, recalculate a schedule, rewrite a result or create a second Passport.

## Organiser workflow

1. In the event’s Players or Entries view, choose **Import external entries** or **Add player**. Start with CSV and manual entry. Use a draft preview to map player name, division, source reference and optional contact. Use shared pair references for doubles, with two explicit player rows. Never store passwords, import payment card details, or require a date of birth just to import a roster. Treat externally collected fees as outside WPU checkout. Any minimum data required for an age or category rule is a separate decision, not quietly inferred.
2. Preview accepted rows and resolve overlaps, duplicates, missing partners, conflicting division assignments and rows that exceed capacity before committing. Use the source registration reference and an import receipt for retry-safe imports. An organiser must review uncertain matches. Matching names alone never auto-links a person. Re-imports should preview changes, not silently replace the roster or alter a locked draw.
3. Run check-in, scheduling, scoring and verification with the imported field. For eligible competition rules, persist what the organiser declared and separately record what was verified. The organiser must be able to identify the same player across their imported divisions in this event, including where a source ID is absent. Scheduling uses that event participant reference before any Passport exists.

## After the event

- Offer an entrant-specific, expiring, one-time claim delivered to a verified contact tied to the imported record. The player signs in using their existing Passport or creates one through normal verification. No bulk account creation, guessed links, shared team claim or matching by display name. Each partner claims their own record. A shared or unknown contact, claim conflict, or disputed match goes to an organiser review queue with individual evidence and an auditable decision. Don’t give the organiser access to the player’s login.
- Claiming is auditable and retry-safe. Lock against double claims, allow authorised review and reversal, preserve the original verified edition and retain imported contact only as long as needed. Show authorised organisers who is unclaimed or disputed. Keep claim contacts and internal identifiers out of public results. Use the event’s existing publication settings for any participant name that appears.
- A verified event result and a verified player identity are separate. Allow event closeout before claims. Hold unclaimed or disputed records out of public player rankings and Passport totals. Decide which claimed results become ranking-eligible, including any backfill or correction, under the WPU ranking policy. Never award twice across imports, repeated claims or corrected editions.

## Sequence and acceptance

1. **After match-day sign-off — import and run one event.** CSV/manual roster, review and retry-safe import, check-in, draw lock, scheduling, scoring and verified results. Pilot free, externally registered singles and doubles only. The pilot must finish with participants having no WPU accounts.
2. **Claim and reconcile.** Test a player with an existing Passport, a player with a new Passport, two distinct doubles claims, a wrong or conflicting claim, a manual review, and a claim after republication. Prove that no other Passport, court booking, draw position or verified result changes.
3. **Rankings and integrations.** Agree award activation, correction, expiry and reversal rules, then test publishing and importing twice without doubling results or points. Add named provider adapters, larger imports and team rosters only after the CSV and claims path works.

Keep the full local Match Day Test Cup for authenticated technical acceptance. The browser-only Cup is safe for a quick phone rehearsal but is not proof of real registration or claim acceptance.
