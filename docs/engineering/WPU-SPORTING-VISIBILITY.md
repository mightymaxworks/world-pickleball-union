# Sporting profile visibility release plan (#260)

This is the first isolated slice. No production migration or backfill is included in the deployment action. A dedicated, optional schema separates public sporting profile visibility from organiser search and existing verified-result portrait consent.

- Legacy and unclassified accounts remain private. Verified adults can deliberately publish a standalone profile, preview it and make it private again. The public projection contains only display name, selected illustration (or explicitly shared current custom photo), and a revocable share URL. No account identifiers, birth date, email, residence, gender or private records.
- The current photo must be specifically shared on the standalone profile; replacing it invalidates the version. Existing verified-result photo consent is separate. A private profile revokes the old link and its profile image. Users may separately withdraw verified-result photo sharing.
- Apply `database/wpu-sporting-visibility-v1.sql` only after the release owner verifies the appearance v2 binding and isolated tests, then confirm no historical rows were created. The code fails closed if the schema is absent.
- This initial page is link-accessible, noindex; the future discoverable player directory and public verified sporting record require separate data projection tests.
- Next slice: explicit registration notice and versioned policy provenance for new eligible adults; unknown DOB and minors remain private; never reinterpret existing private preferences. Integrate upload default disclosure and shared durable-identity projection across draws, approved results and podiums, with separate applied revocation tests. Do not enable a default until these checks and the independent mobile/desktop acceptance pass.
- Preserve existing historical events and sporting results; the first slice never writes to event tables. 
