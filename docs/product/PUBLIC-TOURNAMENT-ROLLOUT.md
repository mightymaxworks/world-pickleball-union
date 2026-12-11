# Public tournament rollout

Ship and test the three phases together on an isolated environment with fictional identities. No production events, registrations, role assignments or audit history should change.

| Phase | Surface | Release check |
| --- | --- | --- |
| 1. Discovery and presentation | Events calendar, community submissions, staff moderation, Event Studio artwork | A private WPU event and an unapproved community listing never appear. An approved independent event is clearly labelled and links out. Editing sends a listing back for review. Cancellation removes it. Public artwork is unchanged until separately published. |
| 2. Player entry | Public tournament page, division entry, Passport return, My entries | An existing or new Passport returns to the intended division. A doubles invitation is preserved through sign-in. Singles, partner confirmation and waitlist all use the existing entry service. |
| 3. Officials onboarding | Public application, Passport status, event invitation, WPU Control | New and accredited pathways use the same Passport. A global WPU administrator makes an explicit decision. The organiser can see interest but approval is not a match assignment or scoring permission. |

## Preview setup

- Apply `database/wpu-public-tournament-rollout-v1.sql` to a migrated non-production D1 database after the event archive migration. Do not create a new role or copy the production database for QA.
- Protect WPU Control with the existing Cloudflare Access application and verified-email match. Use separate fictional reviewer and applicant accounts. The global WPU administrator permission is checked again at each review write.
- Preview with an organiser, lead player, partner, community submitter and official. The synthetic runner uses separate sessions and does not send email.
- The optional Generate AI cover action uses the existing Workers AI and rate-limit bindings. Test the live provider separately. The upload and WPU template paths must continue to work if generation fails. Use the preview to check the arts are illustrative, and keep event facts in the event text, not the image.
- A new event must first be published using the existing Event Studio review. In **Event options → Public page artwork & officials**, save a presentation draft and publish the saved presentation explicitly. The presentation does not register players or start matches.

## Combined test

1. On a phone, open `/events`, switch from List to Calendar and filter by venue. Check that a private tournament and a pending community listing are absent.
2. In Event Studio, upload a cover and enable official recruitment. Save the draft. In a private tab, confirm it is still private. Publish the event and the saved presentation, then check the artwork and recruitment link in the private tab. Repeat with the WPU cover and an AI illustration.
3. Submit a separate community listing at `/events/submit`. Review and approve in `/control/public-events`, then find the event in both calendar views. Edit the listing and verify that it needs approval again. Cancel it and confirm it disappears. Check that the link says it goes to an independent organiser.
4. From the public WPU event, enter singles and doubles as fictional players. Sign in or create a Passport as prompted and confirm it returns to the same division. Accept the doubles invitation as a different player. Fill a division, join its waitlist and check the statuses in `/passport/entries`.
5. From the public WPU event, select **Volunteer to officiate**. Try the new or accredited path. Confirm the event survives signing in. Approve as a Score Reporter or Referee in WPU Control. Check the credential in Passport under **Official application and credentials**. Check the organiser sees the volunteer and the volunteer sees no assigned matches until an organiser assigns one.
6. Repeat on desktop. Include a review rejection, repeat submission, and a second organiser trying to edit an event they do not manage.

## Automated checks

- `node --test tests/public-event-rollout.test.mjs`
- Run the production Next build, then `WPU_QA_NATIVE_D1=1 node scripts/wpu-solo-tournament.mjs --verify-public-rollout` with Playwright Chromium installed.
- Re-run the existing singles, doubles and court-sharing regression suites. Confirm community listings have no rights in WPU registration and approved officials do not gain match access automatically.

Point-by-point referee scoring and court stream/media integration follow this release. They are separate modules and are not activated by official approval.

## WPU shared navigation and setup refresh

1. On mobile and desktop, start at the WPU homepage. Use **Events** to browse List and Calendar. Use **Workspaces** or the direct links to find Event Studio, Player Passport and officiating. Check that the public event card shows the published cover or the official WPU logo, and that a community listing still identifies the independent organiser.
2. With an authorised organiser account, open a dedicated test event in Event Studio. In **Prepare → Overview → Set up your event**, use **Public page** to preview, upload, generate or reset a cover. On a published test event, **Save cover draft** is private until **Publish cover**. **Back to event setup** returns to the same event.
3. Leave a cover draft unpublished. In **Officials**, open recruitment and check that the public event now shows **Volunteer to officiate** without changing the cover. Close recruitment, return to **Public page**, and publish the cover. Recruitment must still be closed and player registration must remain unchanged.
4. In **Submit a community event**, use an optional cover or the WPU logo, preview the card, and submit it. The listing and its image must remain private until approved. From **My listings**, edit and resubmit or confirm cancellation. A cancelled listing and its image must no longer be public.
5. On **Become a WPU Official**, check that roles are described before sign-in. Start volunteering from the public test event and check that sign-in keeps that event selected. A WPU reviewer approves the application. The credential should appear in Passport, without a match assignment appearing automatically.

Run public acceptance in isolated D1 at 390px and 1440px. No real event or account is needed. The optional community artwork migration adds a nullable cover column without changing existing records.

### Events menu and account entry points

- Signed out, open **Events** on desktop and mobile. Check for **Events calendar**, **Host a tournament** and **Submit a community event**. The calendar itself repeats the distinct hosting and listing calls to action.
- **Create a free WPU account** starts Passport registration and returns to Event Studio after verification. An account without organiser access can open Workspaces and access the organiser request link, but cannot create a tournament without existing authorisation.
- Signed in, **Workspaces** appears beside the public navigation as its own account menu. Signed out, it is absent and a direct request to Workspaces leads to sign-in with a return path.
