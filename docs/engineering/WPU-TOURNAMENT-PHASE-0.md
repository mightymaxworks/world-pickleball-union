# Tournament Phase 0 — release baseline and handover

This is the verification baseline for draft [PR #143](https://github.com/mightymaxworks/world-pickleball-union/pull/143). The last audited production revision was main at `a2f7d34`. The team pilot remains private and off by default. This phase makes no production configuration, schema, data or tournament changes. Do not run these checks against the real Manshi Cup.

## What this change covers

- The captain desk reads the invite in the browser after hydration, with cancellation on replaced requests. The invite remains scoped to the event in tab storage and is still removed after joining.
- The Control HTTP test requires both public menus to link to **Events → Host a tournament** and checks that the destination offers both organiser account and sign-in paths. Existing federation access and explicit competition-interest checks remain.
- The synthetic Manshi browser regression checks the unified WPU navy workspace at phone and desktop sizes and keeps the guided navigation, no-write, no-overflow and unsupported-format checks.
- The tournament workflow explicitly exercises five seeded teams through a verified final, seven-team setup and rehearsal at 390 and 1440 pixels, and phone captain sign-in, invite and lineup handoff, alongside the existing singles, doubles and team coverage.

## Evidence and phase gate

- [PR checks](https://github.com/mightymaxworks/world-pickleball-union/pull/143/checks)
- [Tournament HTTP and browser workflow](https://github.com/mightymaxworks/world-pickleball-union/actions/workflows/wpu-solo-tournament.yml)
- [Control affiliation workflow](https://github.com/mightymaxworks/world-pickleball-union/actions/workflows/wpu-control-affiliations.yml)
- [Cloudflare Worker build workflow](https://github.com/mightymaxworks/world-pickleball-union/actions/workflows/wpu-cloudflare-build.yml)

Check the runs for the current PR commit. Build and dry-run evidence are separate from a hosted preview. To close Phase 0, confirm green release checks and a working isolated preview. A hosted preview is not a production deployment, and neither one is organiser acceptance. Only use a hosted preview for write testing when its data bindings are confirmed isolated.

Cloudflare's [preview build record](https://github.com/mightymaxworks/world-pickleball-union/pull/143#issuecomment-7615095582) shows that compilation succeeds but `wrangler preview` stops because the repository has no `previews` block. The generated suggestion reuses the current production D1. Do not copy it. The hosted preview needs dedicated test bindings for D1 and any cache bucket or Worker it calls. Until those are configured and verified, use the loopback Worker and synthetic test hub below.

## Run on a developer machine

Use Node 24 from a checkout of the PR head. All the commands below create fictional data or use an isolated local database. The launcher listens only on loopback. Do not use production accounts or credentials.

```sh
npm ci
npm run lint
node --experimental-strip-types --test tests/*.test.mjs
npm run build
npx playwright install chromium

# Doubles, singles, standalone knockout, and shared court constraints
npm run solo:tournament -- --verify
WPU_QA_NATIVE_D1=1 WPU_QA_KNOCKOUT=1 npm run solo:tournament -- --verify-singles
WPU_QA_NATIVE_D1=1 WPU_QA_SHARED_COURTS=1 npm run solo:tournament -- --verify-private-team

# New explicit team checks
WPU_QA_NATIVE_D1=1 WPU_QA_TEAM_FIELD_HTTP=1 npm run solo:tournament -- --verify-private-team
for width in 390 1440; do
  WPU_QA_NATIVE_D1=1 WPU_QA_TEAM_WIDTH="$width" WPU_QA_TEAM_SETUP_BROWSER=1 npm run solo:tournament -- --verify-private-team
done
WPU_QA_NATIVE_D1=1 WPU_QA_TEAM_WIDTH=390 WPU_QA_TEAM_CAPTAIN_BROWSER=1 npm run solo:tournament -- --verify-private-team

# Synthetic Manshi workspace and Go Live regressions
WPU_QA_NATIVE_D1=1 WPU_QA_MANSHI_BROWSER=1 npm run solo:tournament -- --verify-manshi
WPU_QA_NATIVE_D1=1 WPU_QA_MANSHI_BROWSER=1 WPU_QA_LAUNCH=1 npm run solo:tournament -- --verify-manshi
```

Expected outcomes: a five-team bracket ends in a verified final without phantom bye matches, seven-team settings survive reload and rehearse 21 ties, the captain completes the invite and lineup journey on a phone, and the synthetic Manshi organiser navigates Players, Draw, Courts and Live without unwanted writes or horizontal overflow.

To repeat the isolated Control checks, first run `npx opennextjs-cloudflare build`, then `bash tests/run-control-affiliations-http.sh`. To inspect the Worker bundle locally, use `npx wrangler deploy --dry-run --outdir /tmp/wpu-worker-dry-run`. Do not omit `--dry-run`.

### Review without running the full suite

1. Run `npm run build`, then `npm run solo:tournament`. Open the [localhost practice hub](http://localhost:3100/_solo). It creates a fresh test cup, not the real Manshi Cup.
2. As an organiser, open Event Studio in a narrow viewport and on desktop. The fixture buttons on the hub link to the event and switch between synthetic roles. Check that the obvious next action takes you through Players, Draw and Courts. Use Tab and increased zoom and watch for controls that cannot be reached or read.
3. Return to the hub, switch to **Organiser Passport**, and choose **Open the team practice event**. Open **Rehearse → Try team event rehearsal**. **Single fixture** and **Pools + knockout** should both be available without publishing the practice event. Use the automated team checks above for the saved seeded-field and blind lineup flows.
4. On that same local server open [Events → Host a tournament](http://localhost:3100/events#host-a-tournament). In a fresh browser session it should offer account creation and sign-in.

## Next phases

Phase 1 starts only after this handover. It covers captain deadlines, reserves and reviewed substitutions, then a separate rotating shoot-off rule. Phase 2 unifies the singles, doubles and team match-day court schedule. Phase 3 compares rehearsal and recovery head-to-head with an incumbent. No Phase 1 implementation is included here.
