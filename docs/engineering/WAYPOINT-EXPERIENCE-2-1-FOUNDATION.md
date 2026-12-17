# Waypoint Experience 2.1 — Phase 1 foundation

## Scope and baseline

The approved WPU Experience 2.1 visual blueprint is the design direction, not a claim of completed screen-by-screen implementation. This change layers a portable brand-role contract and mobile court-board access over the existing connected Event Studio. Existing route, view and mode state, player identity/photo rendering, permissions, publication, registration, live scores, court scheduling and persistence remain authoritative. There are no migrations or changes to tournament records, API contracts, scheduling algorithms or ranking rules.

The current WPU main baseline is `8d582910916abe5e9d392c673c855d53806326e5`. Integrate after PR #198 (head at audit: `755cadd1dacdffa3d97ff2fef90094279a9d00be`), which contains court-board and draw changes; do not re-merge older open PRs without checking ancestry and diff. The existing Solo browser gate failed in run 49973381888 because its exact-text locator expected "Open courts" while the rendered action was "Open Courts". Correct the locator, retain the actual assignment and closeout assertions, and rerun the complete suite. Retry 50005251344 passed both disposable Manshi browser modes and progressed through the photographic chooser, mobile navigation and all 17 Solo match scores, then identified a second stale exact selector: the live guide renders "Open Results", not "Review results". Correct that selector without removing publication, correction or Passport discovery assertions.

## Design contract

- Host palette: existing WPU navy (#0B2A66), lime (#C6FF3D), blue (#2B6FFF), light neutral surfaces. The shared CSS exposes overrideable `--waypoint-ink`, `--waypoint-action`, `--waypoint-focus` `--waypoint-active` and `--waypoint-on-dark`; keep the existing instance brand adapter. Other hosts can override these without copying tournament code. Validate their contrast and branding before rollout.
- Scope: connected Event Studio only under `data-waypoint-experience="2.1"`. The approved current Your events overview (multi-division banner, Singles, Doubles, Teams, Clinic, Social, Festival, existing photography, saved events and mobile layout) is explicitly retained; no foundation styling applies in the lobby. Existing detailed screens and controls still use their business semantics. Practice/live and warning/success colors must not be repurposed as branding.
- Desktop retains the existing progress navigation and all actions; the established #1D3D75 active surface, white text and lime underline remain unchanged. The first integration run (50004293658) detected a palette regression; preserve the existing visual assertion and retry.
- Phone retains the native View selector and division selector, with a 44px minimum one-tap Court board shortcut when not on that view and not blocked by setup. The shortcut goes through the existing guarded onView callback, never saves data, and disappears in the active court view. It is not a duplicate desktop action.
- Player photos and initials remain in all existing player labels; no new player data or synthetic identities are added to production.

## Acceptance gates

Run the existing [launch test guide](WPU-TOURNAMENT-LAUNCH-TEST-GUIDE.md) on the exact integration revision. Require the CI Solo browser journey at 390px and additionally repeat the isolated Solo journey at 1440px before claiming desktop Solo parity, plus the existing mixed-division, team, scheduling, authorisation, public, ranking/officiating, two-instance and build checks. The Solo test now checks the preserved photographic event chooser (including community types when enabled), one-tap phone navigation, minimum hit target, absence of a duplicate desktop action, and the rendered foundation. Keep the existing court preview/save/scoring/closeout checks; do not skip failures.

Run against disposable, fictional fixture data only. Do not open, write, delete, re-import, simulate, publish or score the real Manshi Cup or Harbour events as part of validation. No production migration or deployment is authorised by local/static test evidence. Record CI run links and tested SHA; verify the running revision separately if a release is approved.

Human 8/88 acceptance remains separate from automated checks: test 320/390px phones, 768px tablet and 1440px desktop, keyboard focus, 200% zoom, long multilingual names and avatar fallback, guided navigation, one-tap court access and independent first-time organiser completion. Measure time-to-create first event, time-to-find court board, time-to-score a match and navigation errors. Aesthetic approval is not a measurement of usability.

## Following phases

After integration and green gates: retain the organiser home as approved, improve multi-division setup; visual people/pools/draw editor; shared schedule/court board; fast scoring and officiating; public experience and accessibility/human acceptance. Carry the approved blueprint through these screens incrementally. Do not claim parity with the full mockup from this foundation alone.
