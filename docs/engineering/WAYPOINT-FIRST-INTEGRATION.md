# V20 — first live integrated acceptance

This is the gate after the 120-player championship rehearsal. A passing rehearsal or a version number is not a passing multi-role event. The existing first-end-to-end acceptance event, Manshi Cup and Harbour are protected; this protocol creates a new unlisted fictional event from an approved **pilot organiser** workspace through the normal Event Studio workflow. Never seed or edit those protected events, widen production access, manually rewrite an event ID or grant oneself approval.

## Preconditions

- Exact reviewed Git revision passes the native isolated D1, browser and protected-event regression gates; live deployment and release identity are verified separately.
- A separate approved pilot organiser account (or a new verified test organiser, reviewed by a different authorised tournament administrator) owns the fresh event. An ordinary WPU organisation is not sufficient. The native create operation must produce the reserved managed-pilot ID and the inbox scope. Verify read-only if necessary, never insert it manually.
- Use consenting test participants and official accounts; use fictional sporting entries where supported, no real fee, qualification, sanction or ranking points. Publish with unlisted share links only; no public calendar listing.
- No actual venue PA dispatch without its existing fixture guard, hardware readiness, explicit operator control and consent. No invented media rights; use a test stream or recording controlled by the team. Keep microphone, camera credentials, ingest keys and private tokens out of event records.

## First integrated session (separate devices or browser profiles)

| Actor | Action | Required observation |
| --- | --- | --- |
| Administrator | Review pilot application if needed; approve only the separate authorised applicant. | Account cannot self-approve; only the scoped organiser gains the event workspace. |
| Organiser | Make a fictional event with localised title, description, venue, divisions, cover image where supported, two courts and a fixed date. Set China venue timezone and EN/简体中文 copy. | Draft remains private; language switch retains changes; preview shows no mixed app wording. |
| Players | Enter singles and doubles, with distinct sessions; verify partner confirmation where applicable, then check their own Passport. | Only their own entries and notifications; correct deadlines and registration state. |
| Organiser | Close entries, check in, review draw and shared court plan, publish fixtures, assign separate match officials. | Conflicts or duplicate entries are surfaced; fixture status and public schedule match; no unrelated event change. |
| Caller / player | Issue a single guarded court call; each player checks updates, one acknowledges. | Public board and both eligible inboxes have the same match reference; other accounts cannot see or acknowledge; repeated issue is idempotent. |
| Referee | On an assigned device start the match, record a point, correct/undo a point if necessary, then continue scoring. | Same exact match reference and point appears on public spectator page, venue board, camera-linked feed and standalone SDK/CMS consumer. No referee device or private player identifiers leak. Call disappears on start. |
| Media desk | Publish a rights-confirmed public viewing URL linked to physical court before first point; observe overlay. Withdraw after test. | Correct active match, current score and court; stale revision rejected; withdrawn mapping is unavailable. Actual video availability and delay must be observed by humans, not inferred from a URL. |
| Venue operator | On test hardware, compare visual call to PA announcement in selected language; verify no repeated announcement, mute/stop and fallback. | Audible speech is intelligible, natural and correct in both languages; operator has control; visual inbox/board continues if audio fails. |
| Organiser | Verify official submission, correct permitted errors, publish results, then close out. | Public results, Passport and audit agree. Fictional results never affect official rankings. A completed match cannot keep appearing live. Only completed rights-confirmed replays are publishable; withdrawal works. |
| Tester | Repeat selected user journeys at mobile 390px and desktop 1440px in English and Simplified Mandarin. | Controls and statuses are legible and localised, no horizontal overflow; names and data supplied by organisers may use their supplied language. |

## Evidence and scale gate

Record exact release SHA/deployment ID, fresh event ID/slug (not authenticated URLs), role and device, chosen language, same match reference, times and expected/actual scores; include screenshots with private data removed. Capture delivery/refresh latency and user-visible failures rather than claiming a guaranteed real-time bound. Record live video delay and human listening feedback separately. Check protected-event read-only baselines before and after.

Once this smaller actual native two-court cross-role circuit works, extend the same integration (not a replacement rehearsal) to five divisions, seven courts, 120 fictional player records, singles/doubles/team, simultaneous matches, disrupted schedule, reconnect, scoring correction and parallel officials. Run the standalone package against the supported contract with a distinct brand; validate no secrets, private data or WPU-only rendering dependency. Exercise live announcements and in-system updates; reject full release until all material gates pass. Use a clean fixture or normal supported reset, not edits to real events.

Automated proof: `WPU_QA_NATIVE_D1=1 WPU_QA_ORGANISER_APPLICATIONS=1 WPU_QA_EVENT_CALLS=1 WPU_QA_EVENT_MEDIA=1 WPU_QA_EVENT_REPLAY=1 WPU_QA_EVENT_CALL_BROWSER=1 npm run solo:tournament -- --verify-public-rollout`. This creates isolated test data and exercises authenticated native calls, inbox, referee points, bilingual display/watch and SDK, replay and closeout. A passing suite establishes software-contract behaviour, not physical PA audio, live stream quality or independent human operator readiness.
