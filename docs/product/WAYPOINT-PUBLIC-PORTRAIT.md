# V4B — verified individual-result public portraits

Default private. Only an authenticated active account with a verified email,
valid adult date of birth and an existing saved photo may expressly share that
specific photo version. Consent is separately recorded and may be withdrawn
from Passport; a replacement or removal invalidates the old image URL. A
public URL is opaque, not an account identifier, and is served only while
consent, current photo, age, active verified account and a current public
verified result are all present. Images are same-origin and no-store.
Previously saved screenshots or downloads cannot be recalled.

Publication records the exact event/division/entry/seat/person mapping in an
additive, server-only table. Only a new verified publication captures seats;
existing publications are not backfilled. Imported rosters may resolve portraits from a frozen, exact Passport-linked seat as described below; unlinked seats and unmatched labels fail closed to illustrations. Names verify the exact public
label but never identify a person. Corrected private drafts cannot rewrite
the public mapping; the next verified publication can. No official points or
event state is altered by the migration.

Scope: individual singles and doubles podium, match outcomes and standings.
Team roster identity, live public draws/court boards, and downloadable artwork
require a separate identity/consent assessment; current sharing artwork remains
name-only. The public results page uses existing illustrative fallbacks. No
protected competition may be republished to test or backfill this feature.

Release gates:
1. Complete unit, native D1 and phone/desktop synthetic journey with upload,
   opt-in, verified publication, public image availability and revocation;
   all existing event type/instance/permission regressions must pass.
2. Reconcile on the actual main SHA after V4A and repeat exact-head checks.
3. Deploy code only after review; when the migration is absent, the public
   projection is empty and the consent setting is unavailable.
4. Verify the intended WPU_DB binding and D1 Time Travel coverage before any
   production DDL. Apply only this additive SQL, transactionally in the
   approved release process, with no data backfill, deletes or updates to
   sporting records. Confirm tables, triggers and protected event snapshots.
   The migration must first pass native D1 acceptance. A code rollback
   leaves private consent rows dormant; existing photo routes stay private.
5. Confirm production Worker version is current and perform read-only
   Manshi Cup and Harbour checks. Use a disposable fictional event for
   any write-based acceptance. Independent 8/88 acceptance remains required.

## V4B follow-up — imported Passport-linked results

A verified individual result from an organiser-imported roster can resolve its
already-linked Passport player without republishing, backfilling rows or
altering sporting data. Require the verified organisation, closed external
registration, current public revision equal to the run revision, exact frozen
entry ID and public label, same seat count and every ordered external player
key matching the saved roster. The saved roster Passport person ID (not a
name, live search or unclaimed external key) is the identity authority. A
partially linked doubles pair may show one consenting photo and one
illustration. Apply the same exact proof to image retrieval; missing consent,
replacement, revocation, age/account restrictions or mismatched/privately
corrected revision fall back. The existing native publication snapshot path
remains unchanged. Unlinked claimed-after-lock rosters, team and public live
draws remain separate. No production migration or sporting mutation.

The organiser's verified individual podium requests the same public projection
from the authenticated event-scoped read endpoint, only for its current verified
revision. Provisional or corrected private views pass no public identity data.
No private photo paths are exposed to organisers; public image retrieval remains
revocable and uses the same authorization proof as the spectator page.
