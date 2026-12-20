# WPU preflight: 8/88 and final rehearsal coverage

Record proof against an exact candidate, not just a code label. A passed browser smoke, a passed scale scenario, a successful build, and readiness for human acceptance are separate results. No result in this checklist authorizes publishing, issuing official points, or editing a real event.

## C4: short role journeys

| Role | Unaided first task | What acceptable looks like |
| --- | --- | --- |
| Organiser | Create a small event, find the next task, then review one scheduling conflict | Obvious next step. The exact match opens. A suggested move shows current and proposed time/court; close changes nothing, confirm updates only reviewed bookings. |
| Captain | Find the next tie, see the lineup deadline, submit the lineup | Match and deadline clear, options fit eligibility, opposing lineup remains private until unlocked. An accepted submission survives reload. |
| Referee | Find the assigned match, start and correct a point, hand off, submit result | Match/players and scoring rule are unmistakable; unauthorized matches remain inaccessible; one current score and clear handoff. |
| Player | Register or RSVP, then find next match and court | Private entries and identity stay private. Confirmation and personal fixture link survive reload; venue/time remain visible. |
| Spectator | Find a court, match or result without signing in | Latest explicitly published state only. Court and code search work, no private roster or unreleased correction. |

Take a first run with only the goal, then share recovery instructions after the unaided attempt. Check 320 and 390px phones, a 1440px desktop, keyboard and touch, 200% text, visible focus, no horizontal scroll, labeled status and buttons at least 44px. The primary court and live-scoring controls should aim for 48px. Check long Latin and Chinese/Pinyin names, busy/stale/network responses, restart/resume, and focus after previews close or a save removes an item. Record the exact path, viewport, role, before/after and outcome; do not infer missing UI coverage from HTTP tests.

## C5: four fixture shapes

| Shape | Existing entry point | Pass evidence to record |
| --- | --- | --- |
| 16-person community clinic | Native-D1 community suite, plus community phone and desktop flows | Public programme, sixteen verified registrations, atomic last-place capacity, duplicate retry, sixteen authorized check-ins, private attendee list, no tournament results or points. The local HTTP fixture starts with a seeded authorized organiser; fresh organiser onboarding is covered separately. |
| 96 unique players in multiple divisions | Event scale suite, 96 variant | Roster import and stable person keys, check-in, draw, venue days, confirmed bookings, verified all-fixture schedule/no-rest clashes, scoring and publication. Record actual unique players/fixtures, not aggregate registrations. |
| 300 unique players over three days | Event scale suite, 300 variant | Entire allocation completes in reviewed batches without mutating on preview; audit every court and person's actual persisted schedule; reject stale replay; score and publish every division. |
| 32 teams over five days | Team scale suite, separate elimination and pools/knockout matrix jobs | Real multiline ties, team/player/referee roles, saved venue windows, court/participant/rest/official guards, correction rights, audit/export and verified publication. Record both format cases. |

The two-instance proof uses the same production build in WPU and a configured Partner Sandbox, with separate native D1 stores and unrelated fictional identities. It proves scoped onboarding, branding and rejection of foreign sessions and events. It does not by itself prove that each scale fixture ran in both configurations. Where both-instance coverage is required, run the corresponding four shapes twice on the exact candidate with separate ports, brands, session secrets and isolated stores and record each result explicitly. Existing path filters can skip scale workflows on some pull requests; a prior run or skipped workflow is not exact-candidate evidence. The local `node scripts/wpu-scale-proof.mjs` launcher runs all six format cases on both brands from one exact build. Pass a shape (such as `community-16`) to run only that shape on both brands. Treat a missing browser or declined environment permission as not run, never as a pass.

## Handoff boundary

C6 is a single guided phone-and-desktop session after the C4 and C5 software checks. Prepare one fresh unlisted free WPU event, no official points, subject to release/instance permissions at that time. Do not use older live-linked Harbour/Manshi instructions. Keep actual deployed builds, real events and historical data unchanged until explicitly authorized. For an individual correction affecting already-played knockout, verify request intake and unchanged public results only unless the official individual adjudication role and powers have been approved separately.

## Hosted preflight for the combined candidate

The prepared “Waypoint two-brand final preflight” workflow checks out the PR's actual head SHA, records it, builds once per shape, and runs WPU and Partner as separate loopback processes. It uses no production secrets and has no deployment/migration job. Each of the six shape jobs must record success for both brands; do not infer a passed matrix from one successful leg. It installs Chromium only for the existing community and team browser cases. Exact-head existing Solo, public/officiating, authorization, build/Worker, and ordinary two-instance proof remain required alongside it. A new draft/CI run requires approved repository scope; this file by itself does not publish anything.

The separate 16-player sporting bracket is a full single-elimination fixture: a new authorized organiser, 16 confirmed free entries, 16 seeds with no byes, 15 booked and verified matches, an assigned referee report that cannot advance the draw until verified, signed-out results, an export and signed closeout. This does not re-label the 16-person community clinic, which tests registration and attendance only.
