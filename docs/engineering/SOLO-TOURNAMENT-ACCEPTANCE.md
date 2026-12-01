# Solo Test Cup

Run the free doubles journey yourself as Captain, Partner and Organiser. The sandbox runs on your own computer, listens on loopback only, uses an in-memory database, and starts with nine confirmed practice pairs. No production account, incoming email, real player, payment credential or Cloudflare connection is required.

## Start

From the WPU repository with Node.js 24:

```sh
npm ci
npm run build
npm run solo:tournament
```

Open [http://localhost:3100/_solo](http://localhost:3100/_solo) in Chrome. Keep the terminal open. To reset the test event, stop the process with Ctrl+C, then run `npm run solo:tournament` again. Restarting clears only the fictional sandbox. This is not a way to switch real WPU accounts.

## Walkthrough

1. **Captain.** On the solo test page, choose **Switch to Captain Passport**. Check you’re Taylor Captain. Return to the solo test page and open **free doubles entry**. Add a fictional date of birth such as 1 January 1990. Choose **Create pair and invite partner** and copy the displayed invite link.
2. **Partner.** Return to the solo test page and choose **Switch to Partner Passport**. Check you’re Jordan Partner, paste the invite link, add a fictional birth date and select **Accept partner invite**. You should see **Your pair has a spot**. Both accounts can see the same confirmed entry.
3. **Optional withdrawal.** Use **Switch to Spare Player Passport**, open the same entry link without the invite, start another entry, then select **Withdraw entry → Confirm withdrawal**. This should not withdraw Taylor and Jordan or change the ten confirmed pairs.
4. **Organiser.** Go back to the solo test page, select **End the test entry window**, then switch to **Organiser Passport**. In **Event Studio → Solo Test Cup → Live**, select all ten confirmed pairs, **Save check-in** and **Lock roster and create pools**. Leave **Top two per pool** selected.
5. **Pools.** In **Courts → Assign courts**, generate a schedule. Optionally use **Move** on an upcoming match, review the impact and confirm it. In **Play**, record every pool score. Scores of 11–6 work for a basic run. Check that **Pool play complete** appears.
6. **Knockout.** Open **Draw**, choose **Seeded + Random** and enter distinct fictional seeding points such as 100, 90 and 80 for the three pool winners. Expect six qualifiers, eight slots and byes for seeds 1 and 2. Review the qualifiers, tick the confirmation, and lock the draw. Select **Schedule knockout**, then score the five matches in **Play**.
7. **Verify and publish.** In **Results**, confirm the outcomes and select **Publish verified results**. Open **View public results**. You should see the champion, final score and bracket. The page is public only within this local sandbox.
8. **Correct the final.** In **Draw → Final**, choose **Correct score**, enter a different valid final score and a reason, then save. The old score should remain on the public page until you return to **Results**, verify the change and select **Publish corrected results**.
9. **Verify as a player.** Use the solo test page to switch back to either player, then open **My entries → View verified results**. Both players should reach the updated division result. **Passport → Sporting record** also shows the verified finishing position and their partner. Open Doubles does not earn provisional points. The private correction reason should not appear on the public results page.

## Automated replay

```sh
npm run solo:tournament -- --verify
```

This uses actual application HTTP routes, cookies, auth verification, registration, tournament commands and public pages. The launcher stands in for test-email delivery and the clock reaching the entry deadline. It does not test the email delivery provider, production Cloudflare bindings, or a real organiser operating an event. To avoid clashing with an already running manual sandbox, use a different port, such as `WPU_SOLO_PORT=3101 npm run solo:tournament -- --verify`.
