# World Pickleball Union

This repository houses WPU software and is the shared source of truth for **Waypoint Event Management System powered by OurOwn**. WPU is its first operating instance. Start with the links below whether you work directly in GitHub or use Claude Code, OpenAI Codex or another coding assistant.

| Start here | Purpose |
| --- | --- |
| [Tournament management blueprint](docs/product/WPU-TOURNAMENT-MANAGEMENT-BLUEPRINT.md) | Product scope, current coverage, architecture and acceptance principles |
| [Tournament development pipeline](docs/product/WPU-TOURNAMENT-LAUNCH-PIPELINE.md) | Phase sequencing, dependencies, competitive benchmarks and release gates |
| [Shared platform delivery](docs/product/WPU-TOURNAMENT-LAUNCH-PIPELINE.md#shared-platform-delivery) | Contribution and rollout gates for independently operated instances running the shared product |
| [Tournament launch test guide](docs/engineering/WPU-TOURNAMENT-LAUNCH-TEST-GUIDE.md) | Isolated tests, independent venue checks and role-by-role instructions |
| [AGENTS.md](AGENTS.md) | Shared contributor instructions. Claude Code imports this guidance through [CLAUDE.md](CLAUDE.md). |

## Contribution workflow

1. Use the current `main` commit as the baseline and work on a branch in this repository. Keep the phase, purpose and acceptance criteria in the GitHub issue or PR.
2. Open a pull request with the code, affected specifications, test evidence and any deployment implications together. Record decisions and exceptions in GitHub so the next contributor can reproduce the reasoning.
3. Treat the merged commit as the canonical specification. Check each affected instance's running build and release evidence before reporting a capability as live there. Keep human acceptance evidence separate from automated tests.

## Local tournament checks

Use Node.js 24. Install dependencies and browser support, then run the isolated suite.

```sh
npm ci
npx playwright install chromium
npm run test:tournament
```

Use `npm run dev` for local development on port 3001. The deployed app runs on Cloudflare Workers via OpenNext with D1. Keep staging and production bindings separate. Use the launch test guide for fixture scope, feature readiness and release verification.
