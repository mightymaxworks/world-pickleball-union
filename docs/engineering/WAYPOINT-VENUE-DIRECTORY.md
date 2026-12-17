# Waypoint Experience 2.1 — Phase 1B.2 + 1B.3

## Release perimeter

- Organisation-scoped searchable venue catalogue, reusable across tournament and community event setup.
- Create a venue inline; choose its inventory (up to 64 courts per venue, up to 16 per event).
- One-off venue names and existing events without catalogue references remain valid. A saved schedule is never replaced by the venue inventory; only an unsaved plan is initialised with selected stable court IDs.
- No global shared venue access, external gazetteer, court inventory editor, or CRM scope in this release. These need separately designed ownership, verification and merge rules.
- Unpublished private plans: add a court/day, rename on leaving the name field or Enter, edit valid hours without Apply. Incomplete or invalid edits have visible feedback and cannot be saved; persisted status comes from the API response. Published event detail changes retain explicit confirmation; the existing public schedule workflow is unchanged.
- Existing schedule revisions, conflict/booking checks, live court-in-use protections, event audit and public programme projection remain in force.

## Verification and deployment gates

1. Unit/integration tests: organiser identity and scope, duplicate venues, local-language search, court identity, legacy event compatibility, stable court plans, and public projection.
2. Disposable Solo browser run: create a fictional venue, select courts, create an independent draft, add day and court, autosave name and hours, read persisted plan, search/reuse the venue from multi-division setup, then complete the existing Solo journey. No Manshi Cup or Harbour writes.
3. Run all WPU CI gates (build, worker, authentication, two-instance, community, and officiating) on the exact candidate. Inspect failures and rerun only when justified.
4. After merge, run the Waypoint reusable venue directory workflow on main to apply the additive D1 schema. It checks the WPU_DB binding, prerequisites, schema object count, migration checksum and foreign keys. No backfill or event writes. Before this migration the picker gracefully falls back to one-off venue names.
5. Verify active production deployment and schema read; inspect the signed-in picker without submitting a real event mutation.

## Subsequent phases

- Match the approved WPU visual blueprint across participant entry, all-pools, fixtures and elimination (including team matches).
- Intelligent cross-division scheduling and court-board recommendations, delay reviews, rest and overlap safeguards.
- Scoring and officials/captains; spectator, QR/public results and live readiness.
- For each: demonstrate actual desktop and mobile layouts (320/390/1440), measure completion time with fresh organisers and retain all existing functionality before release. Production events remain protected.
