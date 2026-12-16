# Phase 1 · Clinics, socials and festivals

Approved WPU mockup coverage in this slice includes type selection, details, programme activities, event-level capacity, free registration or walk-in, public preview and publication, attendance CSV, and public link and QR destinations. Reservations use a verified Passport and store the account ID and supplied attendance name. Share provides QR PNG and branded A4 or A3 PDF downloads. The public-page design editor belongs to the next phase. Festival reservations cover the event. Per-activity bookings can be added separately.

## Build and local acceptance

1. Run `npm ci` and `npm run build` with Node.js 24.
2. Run `node --test tests/community-attendance.test.mjs tests/event-studio.test.mjs`.
3. Install Chromium with `npx playwright install chromium`. Run `WPU_QA_COMMUNITY_EVENTS=1 npm run solo:tournament -- --verify-public-rollout`. Use `WPU_QA_NATIVE_D1=1` to run the same fixture on local D1. The launcher uses disposable data and fictional accounts.
4. Check that verified organisers can create the three community event types in their existing organisation from the same Event Studio home they use for tournaments. The environment switch is `WPU_COMMUNITY_EVENTS_PILOT_ENABLED=true`. Each organisation’s events and attendance stay scoped to its authorised organisers.

## Deployment and live tests

Use the existing production Worker and its verified D1 binding. Apply the additive migration by dispatching the WPU community events pilot workflow on main, then enable the community event switch. Verify the running commit and configuration before testing. Keep the feature off during a rollback of the application revision. Retain the additive tables and attendance records.

Run acceptance only on three new unlisted fictional events. Leave Manshi Cup and Harbour out of the pilot.

1. At [Event Studio](https://worldpickleball.world/event-studio?workspace=mine), create a clinic with one session and one place. Publish the page, open it signed out and confirm registration is closed. Open registration from the organiser workspace. Use a second verified Passport to reserve, retry and check in. Attempt another reservation and confirm the capacity remains one.
2. Create a social in Walk-in mode. The public page shows arrival information. Use Attendance to add a guest and download the CSV.
3. Create a festival with activities at two locations. Publish and open the Programme link from Share. Update and republish an activity and check that the same link and QR show the revised programme.
4. Reopen the clinic draft from the event list. Confirm a second organisation cannot see its roster. Give a first-time organiser and an attendee their goals on a phone and record where either needs help.

Record the deployed revision, fixture URLs, outcomes, and remaining issues before promoting access or advancing to the next approved mockup phase.
