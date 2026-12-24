# V17a/V18a public integration adapters (candidate)

The full standalone source package remains the canonical frontend/backend/officiating engine. This additive slice is a read-only integration contract, not a replacement for its authenticated command surfaces.

## JavaScript SDK

Import the internal dependency-free ES module from the complete source package, for example:

```js
import {createPublicClient} from "./packages/waypoint-public-sdk/index.mjs";
const client = createPublicClient({origin: "https://your-approved-instance.example"});
const display = await client.display("fictional-event-slug", "zh-Hans");
```

Configure the origin server-side by the host administrator. Do not accept untrusted origin input or pass auth cookies, tokens, ingest keys or secrets. No CORS expansion is requested. Use the public API from an approved backend; build a distinctly branded interface with the returned stable projection. Version 1 is read-only, fail-closed with no stale scores on request failure, checks locale and event scope, and strips unrecognized data. Handle the missing/unavailable/contract/configuration error types with your own localized message. WPU's currently published scores are not certified final results.

## WordPress pilot

The PHP file and accompanying CSS in integrations/wordpress is a candidate plugin: install it only on a disposable WordPress instance after review, set `WAYPOINT_PUBLIC_ORIGIN` in wp-config.php to that approved Waypoint origin, activate, and place `[waypoint_scores event="fictional-event-slug" lang="zh-Hans"]` on the desired page. If lang is omitted, it defaults to the WordPress instance's language (English or Simplified Mandarin). The host may style the waypoint-public-scores, waypoint-score-grid, waypoint-score-card and waypoint-score-points classes. This is server-rendered against the public feed and makes no changes to the sporting data. Refresh the page for current data, or follow Open live scoreboard for the existing polling display. No embeds, unauthorised cross-origin requests, login proxy, remote plugin installation or secret storage.

The PHP boundary smoke test is complemented by a disposable Docker WordPress installation, actual plugin activation and 320/390/1440px browser checks using an intercepted fictional public feed. It must pass before promotion. Real hosted WordPress-to-Waypoint endpoint connectivity, human 8/88 acceptance and independent instance provisioning remain separate. V17 and V18 full authenticated client, theming API, official workspace integration and CMS role workflows remain outstanding. V19 scoped MCP sync and isolated deployment remain necessary for V20.
