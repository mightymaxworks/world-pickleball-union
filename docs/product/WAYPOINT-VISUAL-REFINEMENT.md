# Waypoint Experience 2.1 — visual refinement passes (WPU instance)

Reference: approved Waypoint-Experience-2.1-WPU-Visual-Blueprint.pdf, especially match day, record result, courts, standings, closeout and public event. Shared Waypoint semantics; each instance injects its brand. The WPU lobby's six graphical event-type cards and multi-division banner are preserved.

## Release V1: match workspace (this candidate)
- One match entry point, existing score/court/official actions and audited correction behavior retained. Two explicit opposing player identity panels; stack on narrow phones; use real player identity data where authorized and stable illustrative fallback otherwise. No changes to tournament commands or sporting records.
- Wider right-hand workspace on desktop, edge-to-edge on phones, clear persistent close action. Existing score rules and review receipts remain explicit. Score inputs at least 60px; primary and secondary actions at least 48px; normal-weight bilingual labels wrap.
- Browser acceptance at 320, 390, 768, 1280px on an isolated synthetic match: two identities visible, no horizontal overflow, action geometry, side-by-side vs stacked layout. Continue existing save-and-next, invalid result, no duplicate writes, court context return and correction tests. Do not modify real events.
- Local verification is structural only until CI browser tests and real-device review. No claim of live status until exact main deployment verified.

## Release V2: readable competition data (candidate)
- Full operational standings are container-responsive, keeping identity and key metrics readable in a narrow panel on either desktop or phone. Select a player/team entry to expand all original stats (place, played, wins/losses, applicable pool points and games, for/against, difference, countback). Existing standings, advancement and move/swap logic remain unchanged. Keep pool summary tables semantic with local scroll when required to retain columns/actions.
- Score/fixture cards give player labels full width first, with 48px direct action targets and readable metadata. Knockout scores have separate tabular score chips, names wrap, and feeder/next links retain their targets. No change to draw or score commands.
- Evidence: four viewport sizes in existing synthetic Solo journey; compact standings use key columns and expose complete details without a POST; long CJK/pinyin labels, fixture geometry, bracket scores/identity separation and no page overflow. A visible instruction before each table explains the entry action. The public rollout's guided flexible-scoring browser test must verify the exact winning entry totals (54–38 for the three-game mobile result and 21–5 for the desktop scoring exception), expand and verify for/against/difference, close the row, and assert no sporting POST. Desktop retains its visible aggregate column. Local structural checks precede CI. Human review and deployed revision are separate gates.

V2 release hardening: the scoring desk opens without translation animation, keeping the panel within the viewport during immediate viewport changes (the exact 768px CI geometry gate observed a 3.28px transient overrun). Retain strict geometry and 48px controls in browser acceptance.

## Following visual passes and release checks
| Pass | Scope | Acceptance evidence |
|---|---|---|
| V2 | Fixtures, group standings, knockout and team rosters | Calm typography, wrapping Chinese and pinyin, aligned scores, readable names, avatar sizing, no page overflow at 320px. Keep editable pool and knockout actions. |
| V3 | Court cards, timeline and division switching | Visible division/day selection, graphical occupancy and status with text labels, one-tap match workspace, move/delay preview and recovery. Test cross-division conflict/rest logic and touch controls. |
| V4 | Podium, share and public display | Athlete-first portraits, medal hierarchy and accurate published placings, including bronze when actually configured. Do not infer gender/ethnicity or expose private Passport photos; add explicit publication consent and durable player-ID projection separately. |
| V5 | Setup, registered players, captain/referee/official desks, community events | Preserve graphic lobby and ability to create each supported event type; search venue and create missing venue; autosave feedback for court-days; direct resolution actions; consistent controls, keyboard/focus and device-size acceptance. |
| V6 | Cross-surface final QA and independent 8/88 acceptance | Fresh fictional singles/doubles/teams/multi-division events end-to-end, public verification/closeout, mobile and desktop; compare event/division revisions and state/public digests of both protected events read-only before and after deployments. |

Design gate: find the next relevant action within five seconds in independent human walkthrough; understandable labels, usable touch targets, recovery for consequential changes, semantic status not color alone. Preserve WPU navy/lime, accessible contrast and native keyboard behavior. No blanket replacement of shared product logic. Each pass is a separate PR or incremental release with exact tested SHA, CI, protected-event checks and verified instance deployment.
