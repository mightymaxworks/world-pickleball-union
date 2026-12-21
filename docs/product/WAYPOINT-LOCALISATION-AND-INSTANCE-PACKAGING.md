# Localisation and reusable event deployments

Approved 21 December 2026 — release extensions C13 (#266) and C14 (#267), linked to #218, #263 and #227. These are requirements, not shipped functionality.

## C13 — Simplified Chinese / English

Use language identifiers en and zh-Hans with an explicit language switch; per-user/device persistence and instance default. Keep event time zone independent of locale. Stable IDs, scoring formats, enum values and canonical API data are not translated. All user-facing interface text (including accessibility labels, errors and statuses) goes through a shared message catalogue. Use locale-aware dates, numbers and pluralisation; provide Chinese font fallbacks and proper document language. Glossary and native review precede bulk translation. Original names, imported Chinese text, pinyin overrides, results and user-entered content stay unchanged; event-specific bilingual title/description are optional explicit fields. No machine translation of official records or personal data behind the scenes.

Coverage: public pages, sign-in, Passport and onboarding, Event Studio, competition / team / rotational format rules, player entry/registration, courts, scoring and officials, rankings and podium, community rewards, share/print/export and notification templates. Build inventory first; fail missing mandatory UI keys, use safe English fallback during migration. Verify both languages on narrow mobile and desktop, enlarged text, keyboard and first-time navigation. Integrate with C10 IA instead of producing separate Chinese screens. Chinese localisation does not prove China-region connectivity or regulatory readiness.

## C14 — Package the engine, not a fork

Existing scripts/waypoint-instance-proof.mjs demonstrates one Next build with branded Studio header, separate synthetic D1 events and rejected cross-instance sessions and URLs. It does not prove complete skinning, production provisioning or MCP federation. wrangler.jsonc currently names WPU-specific production resources and test event IDs; do not reuse it as a partner deployment template.

One source repository and versioned build; each instance has a validated runtime configuration (stable instance ID, default locale and timezone, display name, trusted logo/icon/media, colour tokens, domain, support and legal content, enabled modules). Apply identity consistently to public, organiser, referee, Captain, player and print surfaces. Keep shared components and sports domain logic unchanged. Partner-specific skins and features must not fork rules, translation keys or database schemas.

Each installed instance receives its own Worker, D1, R2/cache, auth/session boundary, secrets, configuration and domain. Preserve data ownership, privacy and export/deletion policy. Versioned schema migrations, provisioning preflight, build provenance, rollback and compatibility are required. Never seed another instance with WPU production IDs, accounts, events or secrets. Verify same artifact with two synthetic tenants and both locales, denied cross-instance credentials/data and independent upgrade/rollback.

## Federation via Waypoint MCP — Powered by OurOwn

Use the existing mightymaxworks/waypoint-mcp repository and its reviewed manifest/registration model rather than creating a second MCP server or sharing a D1 database. The common control plane maps authorised application/instance and environment IDs to typed semantic contracts; each instance remains the source of truth for event data. Follow contracts/waypoint-manifest.schema.json and the evolving authorised registration and AI authorization documents in that repo. Deployment skin config is distinct from the interoperability manifest; never embed tokens, database contents or provider secrets in either.

Start by registering two fictional instances independently, approving the schema and granting scoped read-only access to limited competition metadata. Propose canonical types Event, Division, Fixture, Venue, Result and Ranking, with versioned mapping, namespaced source identifiers, classification and provenance. Do not assume universal athlete identity or cross-instance profile visibility; explicit verified link/consent and separate authorisation are required. Private roster, DOB, contact details, raw credentials and nonpublic results are not shared by default.

Production access is a separate gate: verified Cloudflare resource bindings, short-lived independently revocable machine credentials, least privilege and auditable records queries, no cross-tenant mutation, bounded queries/redaction and fail-closed authorization. A disconnected MCP may not interrupt local tournament operations. The existing MCP README documents a synthetic development deployment, not verified production interoperability. Follow its security gates rather than bypassing them.

## Integrated acceptance

C9/C12 finish core formats and rewards; C13/C14 contracts are additive to new UI/API work. Before final C10 and release acceptance exercise one organiser journey on WPU and a fictional partner with English and Simplified Chinese: create, register/import, preview schedule without publishing, reserve, score and correct, publish results, view standings and share. Verify cross-format regressions, no official points for fictitious events, exact build/deploy provenance, and read-only federation denial/availability. Manshi Cup and Harbour must be preserved. No production schema or event writes while these candidates are being tested.
