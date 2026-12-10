# Guided Event Studio rollout

## Candidate scope

The first implementation is opt-in at `/event-studio?workspace=guided`. The normal route and `?workspace=classic` are unchanged. The candidate reuses the current event state, navigation callbacks, division and court scopes, and workspace components. It adds an in-context guide and makes event draft saving visible. It does not introduce new write paths, automatic live actions, or real AI. Private rehearsal data stays separate. The standalone mockup is not shipped as an organiser workspace.

## One workspace, with fewer interruptions

- Keep the current destination and division when changing modes wherever that scope exists. When it does not exist, explain why instead of sending the organiser back to the event list.
- Mount the event workspace once. Show a small loading state only for a section waiting on its first data or on newly requested scope. Never make a stale Live view actionable while switching divisions. Preserve position and unsaved input where the data is still valid.
- Already automatic: valid event drafts (850 ms debounce) and private court plans (700 ms debounce). Keep the saved indication server-acknowledged. An unsaved or failed change stays visible and retryable. Don't treat browser memory as a successful server save.
- Keep consequential actions explicit. Sending a notification, publishing, opening registration, locking a draw, submitting a score, applying a live move, signing off or deleting are not ordinary draft autosaves. A live score should need one deliberate submission, not a separate “save draft” step.
- In later slices provide the manual court-delay flow before AI suggestions. The engine still checks the same rules at preview and apply; the rehearsal preview is never a Live write.

## Parity matrix before replacing the standard route

| Area | Capabilities to carry across | How to prove it |
| --- | --- | --- |
| Event and publication | Create and autosave private draft, competition/format and programme, publication review, share kit and QR, sanction, delete/restore | Compare saved and published versions, organisation scope, restore and export paths. |
| Players | Passport signup, organiser CSV/XLSX and manual entries, mixed sources by division, partner confirmation, shared-player linking, check-in/lock and result claims | Use the mixed-entry and Manshi fixtures plus a real organiser trial. Check age/category and player rest protections. |
| Draw | All Pools, move/swap before lock, standings, fixed draws after play begins, bracket and seeded byes | Compare generated/reopened draws for supported singles and doubles formats. Team rehearsal/pilots keep their current routes and rules. |
| Courts and scoring | One schedule across divisions/days, named court identity, planned vs actual start, match/rest settings, running-late preview and alternatives, review/apply, manual move, multi-game scoring | Verify preview does not write, locked matches remain locked, two unrelated matches can overlap but shared players cannot, and updates do not apply to a stale schedule. |
| Results and closeout | Verify/publish and correct, keep earlier public result until republished, audit CSV/JSON, Passport record, private ranking preview, event sign-off and follow-up receipt | Compare result revisions, exports, receipts and Passport state across the current and guided routes. No ranking award or new visibility is introduced. |
| Rehearsal and recovery | Prepare/Rehearse/Live separation, rehearsal from Live, private schedule and results, team flow, reload recovery, save retry and protection from conflicts | Reopen a test event, change modes repeatedly, try contradictory and stale actions, then compare server records. |

## Release order

1. Review the guided shell on phone and desktop. Use the same rehearsal/test event on both routes.
2. Run an uncoached trial of the full match-day journey, not just the delay mockup. Compare behavior and data with the current always-available route; complete the parity matrix for every screen being replaced.
3. Carry the shell into the redesigned Overview, then Courts and scoring, then Players, Draw and Results. Keep each replacement opt-in until manual behavior, errors, retries, stale data, and mobile controls pass.
4. Switch the default only after documented acceptance. Retain the current route during rollout and keep the previous deploy available for a straightforward rollback. No schema or data migration is needed for this first candidate.

## Guided test release

- Shell and Overview: compact event progress, next action, server-acknowledged draft feedback, scoped mode and division controls, and a link back to the current workspace in a new tab.
- Courts and scoring: desktop scheduled-start map alongside the existing actionable court cards; phone keeps now/next and the court picker. The same verified preview, apply, and score flows still govern rehearsal and live changes. This release does not add an AI action path.
- Players, Draw and Results: clearer entry totals and roster routes, the existing pool and bracket tools in the new layout, and visible score/publication status alongside all verification and export controls.
- Signed-out organisers return to the opt-in workspace after sign-in. Existing URLs and event data are unaffected.

Use an isolated test event. First select Rehearse, then complete the Players → Draw → Courts → Results journey. For the Live journey use a disposable event only: check in players, lock the draw, preview a delay and cancel, then preview again and apply, record multi-game scores, verify results and make a correction. Check the corrected outcome and both exports. Repeat on mobile and compare against the current route before any default change.

In addition to the standard integration suite, run the Manshi browser journey with `WPU_QA_GUIDED_PARITY=1` to exercise the same live and rehearsal fixture through the guided route.
