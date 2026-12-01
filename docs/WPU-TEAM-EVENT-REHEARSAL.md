# Manshi team fixture rehearsal

In a saved event in the connected Event Studio, select **Rehearse → Try team event rehearsal**. The fixture and scores are kept in the open workspace only. Switch tabs without reloading. The teams and players are fictional, and actions don’t write to Live, Passport, rankings, or the event draft. Each device runs its own copy. No captain account or invitation is required for this rehearsal.

## Six-team tournament rehearsal

Choose **Pools + knockout** in the team rehearsal. Six fictional teams play two round-robin pools of three using the five-match team fixture. From **Open tournament draw**, open a fixture and rehearse it manually, or choose **Simulate pool stage**. Only verified results count. Each fixture win earns 3 pool points and each loss earns 0. The table shows Points Earned independently from points scored on court. The rehearsal ranks teams by pool points, match difference, point difference, then the displayed draw seed.

Use **Create semifinals** after all six pool fixtures are verified. Pool A first plays Pool B second, and Pool B first plays Pool A second. Pool results then lock. Play or simulate the two semifinals and **Create final** once both winners are verified. The bracket shows the two semifinal paths and final before teams qualify. Verified semifinal winners appear in the final slots. Verify the final to see the champion in Results, then open a fixture to see the winning players beside each match score. Fictional players use initials, while the same player badge supports a profile photo when one is available. Walkovers are shown without naming players as having played. Court allocations are within individual fixtures, not a tournament-wide schedule.

## Quick group test for the single fixture

1. **Players** — One person builds the Manshi lineup and another builds Hive. Use **Fill sample lineup** if needed. To test the rule, open Men’s Doubles · 35+ and confirm 29-year-old Jay Li and women on the roster aren’t listed. Check that an eligible woman is listed for the Women’s position in Mixed Doubles · 35+.
2. **Draw** — Choose **Lock and reveal lineups**. Check that five slots and both teams are shown. The fourth slot is **Any-Pair Doubles · 19+**, with no gender-composition restriction.
3. **Courts** — Choose **Assign courts**. Start Men’s 35+ Doubles and enter **11–7** for Manshi. Use **Simulate remaining scheduled matches** to finish the fixture.
4. **Results** — Check **Manshi 3–2 Hive**, then choose **Verify rehearsal result**. For a second run-through, change that 11–7 to 7–11, give a reason and check that Hive wins and verification is required again.

The group can hand off one phone, or each person can run both roles separately. Ask testers to flag where they got stuck before helping them.

## Scope

This slice runs one fixture with 3–30 configurable match slots, two fictional rosters, age and composition checks, appearance limits, lineup submission and lock, substitution with a reason, an allocation using the existing rehearsal court scheduler, manual or simulated scores and local result verification. It plays every match. It does not yet create shared Passport-backed team entries, schedule with other divisions, award draw points, resolve shoot-offs, or publish team results.

## Reproduce locally

Use Node 24. Run `npm ci`, `npm run build` and `npm run solo:tournament`. Open [the local test launcher](http://localhost:3100/_solo), switch to the organiser, and open Solo Test Cup in Event Studio. The local launcher uses a synthetic database and does not send emails. Automated coverage runs through `node --test tests/team-fixture.test.mjs` and, with the launcher running, `node tests/team-fixture-browser.mjs 390` or `1440`.
