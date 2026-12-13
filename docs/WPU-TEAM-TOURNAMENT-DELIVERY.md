# Team tournament delivery

The release sequence follows working product gates, not dates. Keep the
existing Event Studio and avoid changing the actual Manshi Cup during
testing. The pilot stays private until the go-live gates have been met.

| Gate | Product outcome | 8/88 release check |
| --- | --- | --- |
| 1. Setup and wayfinding | Clear private setup, check-in and rehearsal in the current workspace. Online registration and public publication stay separate. | New organiser can configure a test team division, leave, resume and rehearse without help. Verify mobile, desktop, keyboard and larger text. |
| 2. Saved team engine | Use the rehearsal rules in the saved six-team run. Preserve Manshi, add a singles/doubles preset and 3–30 custom lines. Expand to additional stage formats after the supported pool/knockout pathway is stable. | Keep the basic preset visible and put advanced match lines behind one disclosure. Reject impossible lineups before the draw with a workable explanation. |
| 3. Captains and lineups | Provide scoped registration, a one-tap captain task link, reserves, blind/sequential reveal, deadlines and reviewed substitutions. | A captain finishes a valid lineup on a phone without navigating organiser settings. |
| 4. Tie outcomes and advancement | Add pool draws, configurable clinch and tie rules, rotations, score review and safe downstream changes. | The tie board says what happens next. A published or started match is not silently replaced. |
| 5. Court operations | Stress-test one court board across divisions, verified players, reserves, rest and real disruptions. | Preview repairs and name the affected matches. Never move a started match or double-book a player. |
| 6. Officials and public views | Score reporting, reconnect, player next-court view, referee point scoring and broadcast. | A substitute official can find and report a match on mobile. Slow connections do not create lost or duplicate scores. |
| 7. Federation and partner integrations | Passport ledger, ranking verification, courts and event feeds, scoped exports and webhooks. | Corrections reach partners without duplicate records or exposure of private roster details. |

See the [Phase 0 baseline and handover](engineering/WPU-TOURNAMENT-PHASE-0.md) for release gates, test links, and steps that use synthetic events only. The slices below are a development history, not a statement that each capability is deployed.

## Whole-event acceptance

Use the [Harbour Tournament Day runbook](engineering/WPU-TOURNAMENT-DAY-ACCEPTANCE.md) as the
integration gate. The feature-level checks below still help diagnose failures,
but they do not count as running an event. Keep team publication, event sign-off,
and the organiser/captain/player handoffs visible in the same programme.

## First implementation slice

- Saved rules share the rehearsal validator. A published page is not a
  condition for setting up or testing this private pilot.
- Manshi remains the default. Club three-line is an alternate preset.
  Rules are saved with the existing revision history and inherited by
  semifinals and the final. Changing rules before the draw asks teams to
  check in again instead of changing an already locked draw.
- A score from an offline deciding game is supported when all match
  lines are tied. This does not yet implement draw points, configurable
  tie rules, court assignment for a decider, or rotating shoot-offs.
- Team check-in is still organiser-controlled. The pilot still uses six
  fixed team names and pools into knockout. The captain invite and
  verified result publication UX are not ready for a public team launch.

## Second implementation slice

- The private six-team setup now offers round robin, seeded single
  elimination, and pools plus knockout. Rehearsal uses the saved format.
  The six-team single-elimination bracket gives the first two pilot
  seeds byes on opposite halves. Existing editions default to pools
  plus knockout. Variable team counts and configurable seed ordering
  remain open.
- Players join from a shareable invite link. The invite stays in the URL
  fragment and tab storage through Passport sign-in. The captain sees
  only their own eligible lineup choices and can return to a submitted
  lineup. An opponent does not see those picks until both are locked.
- The private team draw in Event Studio supports lineup lock, court
  allocation, match start, scoring, deciding-game reporting, verification
  and the next round. The pool-to-knockout pilot
  shows before/after draws for a correction and blocks draw changes once
  knockout play has started.
- Reserves and substitutions requested by captains, lineup deadlines,
  rotating shoot-offs, draw points, officials and publication are not
  released. The court and Passport regressions do not make those phases
  complete.

## Third implementation slice

- In private Team event setup, use **Change team rules → Teams and seed order**.
  Name and rank 2–16 teams for round robin or elimination, or 4–16 for
  two pools feeding semifinals. Teams that already contain registered
  players cannot be removed or renamed. A locked draw cannot be reseeded.
- Knockout puts seeds 1 and 2 in opposite halves, separates the top
  four until the appropriate round and gives unused opening slots to the
  highest seeds. The bracket labels those byes and never schedules them
  as matches. Pools balance seeds and send the top two in each pool across.
- The original six-team draw and its fixture IDs remain compatible.
  Rehearsal uses the saved format, names and seed order with fictional
  players. Large saved rounds do not repeat every full roster in every tie.
- This is a bounded pilot, not yet a general qualifier builder. More
  pools, independent seeding policies and fields larger than 16 are not
  added here. The next phase adds reserves and lineup deadlines.

Use synthetic events only. Do not enable the private pilot in production
until the full captain-to-results path is verified. Scope tests by state
and role, then run a five-line event, an even-line event, and a stress
event with real venue constraints. A large field or more lines alone
does not demonstrate ease of use.

### Isolated checks

```sh
node --test tests/team-field.test.mjs tests/private-team-rules.test.mjs tests/team-fixture.test.mjs tests/team-tournament.test.mjs
npm run build -- --webpack
npm run solo:tournament -- --verify-private-team
WPU_QA_TEAM_SETUP_BROWSER=1 WPU_QA_TEAM_WIDTH=390 npm run solo:tournament -- --verify-private-team
WPU_QA_TEAM_CAPTAIN_BROWSER=1 WPU_QA_TEAM_WIDTH=390 npm run solo:tournament -- --verify-private-team
WPU_QA_SHARED_COURTS=1 npm run solo:tournament -- --verify-private-team
npm run solo:tournament -- --verify-singles
```

Set `WPU_SOLO_CHROMIUM` if a system browser is used in place of Playwright's
bundled browser. Re-run the browser check at 1440 pixels. The test fixture
must remain unpublished and should not change the main event or database.
