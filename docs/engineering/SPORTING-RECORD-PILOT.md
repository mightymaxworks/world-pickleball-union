# Passport sporting record and provisional doubles points

An organiser publishes verified results in Event Studio as before. Both members of a pair can then open **Passport → Sporting record** to see the division, date, partner and finish. Pool exits show the place *within the pool* rather than an invented overall position. Knockout exits show tied places. The record links to the verified result.

Unpublished scoring and unrepublished corrections never appear in Passport. The current record is resolved through the locked roster’s entry IDs and the two stable person IDs. There are no public identity or award fields added to the verified event result. Previously published results can appear as history but do not get new points retrospectively.

## Rehearsal preview

In **Rehearse → Results → Preview player record**, pick a player in the current singles or doubles division. The preview uses the active rehearsal, including a confirmed-roster snapshot when selected, and shows the same event, partner, and placement summary as Passport. A finish stays pending until the division is complete. There are no verified links, point awards, or writes to Passport or Live.

## Private prototype calculation

`doubles-preview-v1` is **not an official numerical policy**. It produces private estimates only for newly verified sanctioned men’s, women’s or mixed doubles pool-to-knockout divisions with no age restriction, at least four pairs, and recorded non-walkover outcomes throughout. Uncategorised open doubles, round robin, age divisions and walkovers still show their verified histories but no estimates. Pending or revoked sanction handling and official rankings are outside this prototype.

- Tier maximums for testing are T1 1,000, T2 750, T3 500, T4 300 and T5 150.
- Finish factors are champion 100%, runner-up 70%, tied third 45%, tied fifth 30%, other knockout exit 20% and pool exit 10%.
- Field factors are four pairs 50%, five to seven 75%, eight or more 100%. Round after the placement calculation and after the field reduction.
- Both partners get the full estimate. Use the event’s recorded calendar date to pick the season in this prototype. Count the best ten per season and discipline. Stable date, event and division keys resolve equal estimates consistently without deleting awards.

The existing publication audit trigger saves each edition in the same database write as the verified result. An edition includes the tier, discipline, season, policy version, field size and calculation for each roster position. Corrections use the same policy and tier as the previous edition. The previously published calculation remains in the audit, but Passport counts only the latest published edition. Repeating Publish without a new result does not issue another edition.

## Private Mixed Doubles ranking preview

Open **Event Studio → Live → Results → Private ranking preview** for a sanctioned non-age-restricted Mixed Doubles division using Pools + Knockout. The preview uses the trial formula above and the current division sanction. An organiser can compare the current verified edition with a complete unpublished score correction. It never writes awards, publishes results, changes Passport, or assigns ranking eligibility.

For this preview only, Best 10 is calculated per verified person across the organiser organisation’s eligible Mixed Doubles divisions in the same calendar year. Both partners receive the same placement estimate. An organiser-entered player without a valid Passport link shows an estimate but is pending and excluded from Best 10. Revoking a claim makes it pending again. Updated editions replace the previous edition by event and division, including after repeated publication. This is not a global ranking and does not switch on official points for any event.

## Acceptance

Use Event Studio and Passport, with no new workflow for a player or organiser. The isolated automated Solo Test Cup additionally verifies a sanctioned Mixed Doubles fixture, equal points for both partners, no records for an uninvolved account, a champion-to-runner-up correction, the old public result before republication, both audit editions, and no duplicate points after repeated publication. This does not award official points, enable public rankings or qualify anyone for an event.

## Rehearse the current live court schedule

In **Live → Courts**, after locking the roster and creating matches, choose **Rehearse from current live state**. This opens a private copy of the selected division in the same workspace. Its match IDs, participants, pools, draw, scores and in-play flags come from Live. Score and draw editing are not available in this court-only copy. Started and completed matches cannot move. The existing Live scheduler supplies the same event-day, court, round-order and player-conflict rules. Other divisions are constraints, not editable parts of this copy.

Make one or more court moves in rehearsal, then choose **Review changes in Live → Check against Live → Confirm and apply to Live**. The first two actions do not write any changes. The confirm action checks the entire batch again and saves it atomically with an audit entry. Only court assignments and times (and an initial slot length for a stage that had none) can change. Changes to the copied division revision require a fresh copy. Concurrent peer or court-plan changes are checked again and guarded at write time. This does not publish results, affect Passport, or send player notifications.

## Player match day

**Passport → My entries** shows the next assigned match for each current confirmed entry on the locked Live roster. It shows court, start time, event date and venue time zone, and prioritises a match in play. A fixture without a court or a confirmed opponent is not shown as scheduled. An entry without a current match stays on the normal entry list. **Refresh schedule** reloads saved Live assignments only. Drafts, rehearsal moves and unchecked Live previews never appear here. Verified results remain a separate link.

The isolated Shared Court Test Cup uses two free doubles divisions and a pair entered in both. Bulk generation and Live rehearsal moves check the same-day court assignments of peer divisions and enforce the stricter of their configured minimum rest rules for shared players. A conflict leaves the existing board unchanged. A valid move only reaches Passport after the organiser confirms it in Live.

### Rehearsal navigation

Before a rehearsal starts, the active view is **Set up rehearsal**. Picking a destination shows what is needed and opens that destination once the run is ready. A pool-to-knockout Draw opens on the pool stage, then offers a qualifier review and knockout when results are ready. The current draw stage and run survive switching workspace tabs. A round robin opens on standings and a straight knockout opens on its bracket.

### Organiser workspace

The connected organiser workspace uses **Overview, Players, Draw, Courts, Results** in all three modes. Players handles registration in Prepare and check-in in Live. Draw contains editable Pools and the Knockout stage for pool-to-knockout formats, with the round robin standings shown directly for round robins. Overview points to the next action, and connected Live scoring uses the same match panel from Overview, Draw or Courts. Previously saved Pools positions reopen under Draw.
