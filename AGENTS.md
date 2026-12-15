<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Waypoint event management work

- Use **Waypoint Event Management System powered by OurOwn** for the shared product. Use **WPU** for its instance, host-specific integrations and evidence. Keep shared behaviour in Waypoint and put host-specific differences in documented configuration and adapters.

- Use this repository's `main` as the canonical baseline. Start with the [blueprint](docs/product/WPU-TOURNAMENT-MANAGEMENT-BLUEPRINT.md), [development pipeline](docs/product/WPU-TOURNAMENT-LAUNCH-PIPELINE.md) and [test guide](docs/engineering/WPU-TOURNAMENT-LAUNCH-TEST-GUIDE.md).
- Use a branch and pull request. Keep scope, decisions, the exact tested revision and acceptance evidence in GitHub. Update the relevant specification and test steps when the product behaviour changes.
- Follow the [shared tournament product policy](docs/product/WPU-TOURNAMENT-MANAGEMENT-BLUEPRINT.md#13-one-shared-tournament-product) for changes from every platform. Use shared logic and screens, with instance configuration and adapters for host differences. Identify affected platforms in the PR and include compatibility and 8/88 evidence for affected flows. Verify an instance's running revision before calling a change live there.
- Preserve the 8/88 rule and approved scope. Protect Manshi Cup and Harbour by using fresh test fixtures. Separate isolated, staging and production evidence. Verify deployments and independent human acceptance as separate gates.
