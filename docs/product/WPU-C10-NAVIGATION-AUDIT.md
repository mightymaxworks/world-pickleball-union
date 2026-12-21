# C10A/B – direct navigation and state continuity

Base: C9 integrated draft, release #218 / usability #263. No live data, permission, schema or publication changes.

## Existing entry points and observed source-level gaps

| Destination | Canonical entry | Finding / treatment |
|---|---|---|
| Organiser lobby | /event-studio?workspace=mine | Signed-out, pending access, application and verified workspace are already distinct. Keep the existing gates. |
| Existing event | /event-studio?event=<id> | Previously only the initial event and legacy step=live were recognised; no deep-link view or division, refresh lost context. |
| Court board | Event workspace navigation | Existing direct desktop navigation and phone shortcut already exist; preserve both. Unpublished preparation is allowed. |
| Event settings and publication | Event options and readiness | Distinct review/confirm actions already exist. Keep these, do not turn navigation into mutation. |
| Player Passport | /passport | Visibility/access behaviour belongs to #260; this slice does not alter privacy. |
| Official and captain tasks | Existing role links | Do not redirect to organiser or bypass role checks. |
| Spectator page | /events/<slug> | Only explicitly published pages; no navigation change can make a draft visible. |

## Implemented slice

Event Studio supports current navigation bookmarks with event, step, view and division query keys; browser refresh reopens the selected authorised event and division. Legacy step=live continues on published events. A private event asked to open in Live resolves to prepare; a private court link remains on court planning. Unknown/duplicate query values and foreign division IDs resolve to safe defaults. Lobby navigation removes stale event parameters while preserving unrelated query keys. The URL update is history replacement, not a network mutation or permission grant. Existing local preference remains for lobby reopening. Current scope is event/section/division, not unsaved edits, live score panel, venue substep, or court-day filters.

Browser test extends the existing isolated fictional organiser flow to verify private court shortcut, refresh, rejected Live link, 320/390/1440px fit. Unit tests cover query fallback and URL serialization. No live browser or production test yet.

Remaining C10: consolidate duplicate calls-to-action and guide selection; improve role destinations, public/private status, validation and accessibility; measure first-time real acceptance; integrate C12, C13 and C14 before concluding the UX gate. Existing production Manshi Cup and Harbour are never modified.
