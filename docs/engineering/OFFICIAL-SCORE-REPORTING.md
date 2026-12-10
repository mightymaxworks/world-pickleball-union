# Officials score-reporting pilot

Use a published test event that can already run in the standard singles or doubles Live desk. No separate migration or public scoring feed is required. This pilot does not add a point-by-point scoreboard, official credentials, or broad event access.

1. In **Event Studio → Live → Overview**, find the scheduled match. Open **Enter score → Assign a match official**, enter the official’s WPU Passport ID, and assign. Share the **My matches** link shown there. Assign only someone who is not playing that match.
2. The official signs in at [My matches](https://worldpickleball.world/event-studio/official), opens the assigned fixture, and taps **Start match** when it is due. Go Live approval and court/rest checks still apply.
3. Tap **Court free** when play ends, then enter completed games and **Submit result**. Submitting also releases the court if it has not already been released. Court status and the result are separate. A pending score is not part of standings, the draw or published results.
4. At the tournament desk, open **Review report** and choose **Verify reported score** or **Return to official**. Only the verified score advances play. Walkovers and corrections remain desk tasks.
5. In the fixture, **Report a court issue** sends a simple operational flag to the desk. It does not declare a walkover, move bookings or send a push notification. For urgent issues use the venue’s normal communication channel as well.
6. If a score submission cannot reach WPU, the phone retains the attempt locally in that browser when storage is available. Reopen **My matches** on the same browser and tap **Retry saved score**. Do not enter the score twice. Offline reporting does not update the public or desk views until the server receives it.

For isolated testing, build the app, then run the Manshi HTTP acceptance with the officials browser option. The fixture is synthetic and does not write to the live Manshi Cup.

```sh
WPU_QA_NATIVE_D1=1 WPU_QA_OFFICIAL_BROWSER=1 npm run solo:tournament -- --verify-manshi
```
