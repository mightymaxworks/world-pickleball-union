# Complete Waypoint standalone source handover

The shared product is **Waypoint Event Management System powered by OurOwn**. WPU is its first operating instance. The deliverable includes the entire application, not only public widgets or a visual skin.

## Package contract (V16–V20 foundation)

One exact Git revision contains the frontend (organiser, referee/official, captain, player, spectator, admin, registration, draw, schedule, scoring and result views), backend API/service layer, rules, officiating permissions and score replay, assets, database migrations, scripts, fixtures, test suite, instance manifest, integration documentation and source lockfile. The internal package workflow produces a checked, hashed complete source archive of the PR head. No live database, local environment or secrets are copied. The neutral default Wrangler config points at an unprovisioned local instance; automatic production workflows are stored as inactive reference files. The archive is not a provisioned production deployment and does not authorise new access. Provider account ownership, DNS, credentials, data migration and sanctions remain separately reviewed.

From canonical checkout:
```sh
node scripts/waypoint-standalone-package.mjs "$(git rev-parse HEAD)" /tmp/waypoint-tournament.tar.gz
```

The package job verifies the entire archive's file hashes and required source modules, installs locked dependencies and builds the extracted source. Read standalone/START-HERE.md after extraction. Test fixtures are fictional and isolated; historic WPU-specific code and docs remain reference source, so review host-specific assets and licensing before external distribution. Existing tests that inspect active GitHub workflow locations need vetted workflow copies before use outside canonical source.

## Full integration boundary

* UI/UX teams may replace all presentation, including the entire public site, organiser/official interface and embedded views. Use the shared authenticated server commands and role gates; no duplicate or alternate scoring rules in a CMS.
* Use the same engine and DB migrations with separately allocated bindings; the existing planInstanceDeployment helper rejects reused metadata and generates a non-release-eligible manifest. Separate auth and provider credentials, source code, public configuration and production data.
* Expose stable, versioned, minimal public contracts. The first display feed is GET /events/{slug}/display/feed?lang=en or zh-Hans (version 1). It is strictly a read projection of published currently supported fixture scopes, NOT a sporting write endpoint or a verified results feed. No raw live state, personal IDs or credentials.
* A WordPress block, CMS or independent UI can embed the readonly display or read this feed from its own authorized backend. Cross-origin embeds, full OpenAPI/SDK, callable authenticated APIs, public media, provider adapters, independently provisioned instance and Waypoint MCP sync require separate gates. Do not widen CORS or account access simply to make a CMS demo work.
* The existing main source is deployable in WPU. The archive's neutral config is intentionally not remote-deployable. Complete WPU-specific asset, marketing metadata, authentication copy and env adapter generalisation are remaining work. Test external full instance with a fresh database; never clone Manshi Cup or Harbour data.
* Retain human authority over WPU ranking/sanction approval and result verification; partner instance branding never conveys sporting authority.

## Next acceptance gates

1. Build and test same-source WPU and fictional partner with independent fixture identity and separate storage.
2. Pack whole frontend/backend/officiating source with no active production deploy configuration. Extract and build the exact archive. Record SHA and integrity manifest.
3. Provision a separately authorised instance with new resources and migrations. Verify organiser, official, referee handoff, player entry, public display, results and bilingual parity.
4. Build a distinct custom frontend against the versioned API contracts and test both branded UIs against the same underlying authoritative rules, with no private data leakage or crossing tenant boundaries.
5. Test scoped Waypoint MCP data sync, retries, revisions, conflict review and identity mapping; live scoring must work without MCP availability.

The public score feed and screen use confirmed points for the active match, not official final results. Overlay locks to one public match code; it hides the score if publication/access disappears or the feed disconnects. Screens refresh every five seconds while play is active and less often otherwise. This is not a push feed, actual video player, synchronised video timestamp, or automatic PA system. Those are separate milestones.
