import {test} from "node:test";
import assert from "node:assert/strict";
import {publicText,publicDate,publicCount,publicCalendarMonth,publicCalendarCount,publicCalendarDayLabel,publicResidenceName,publicLocality} from "../src/lib/waypoint/public-messages.ts";
import {creatorIssue} from "../src/lib/waypoint/creator-messages.ts";
test("key stages of a public competition keep English unchanged and translate into Simplified Chinese",()=>{
 const cases=[
 ["See registration options","查看报名选项"],["Enter division","报名此组别"],["Free","免费"],["Accept partner invite","接受搭档邀请"],
 ["Confirmed","已确认"],["Refresh schedule","刷新赛程"],["Match-day schedule","比赛日赛程"],["My tournament entries","我的赛事报名"],
 ["Final placings","最终名次"],["Match outcomes","比赛赛果"],["Copy results link","复制赛果链接"],
 ["WPU acceptance test event · no official ranking points","WPU 验收测试赛事 · 不计入官方排名积分"],
 ];
 for(const [en,zh] of cases){assert.equal(publicText("en",en),en);assert.equal(publicText("zh-Hans",en),zh);}
 assert.equal(publicText("zh-Hans","Synthetic event player 林小明"),"Synthetic event player 林小明");
 assert.equal(publicText("zh-Hans","Unrecognized server diagnostic 123"),"Unrecognized server diagnostic 123");
});
test("date and match count localization preserves actual values and English copy",()=>{
 assert.equal(publicDate("en","2027-01-15","15 Jan 2027"),"15 Jan 2027");
 assert.match(publicDate("zh-Hans","2027-01-15","15 Jan 2027"),/2027.*1.*15/);
 assert.equal(publicCount("en",1,"later"),"1 later match");
 assert.equal(publicCount("en",4,"matching"),"4 matching matches");
 assert.equal(publicCount("zh-Hans",6,"finished"),"6 场已结束比赛");
 assert.match(creatorIssue("zh-Hans","Rotation Fixture is private preparation only. Its competition desk is not ready for publication."),/^Rotation Fixture：仅可私下准备/);
});

test("calendar and public navigation copy, counts and month names localize without changing sporting data",()=>{
 for(const text of ["Find your next event","Host a tournament","Calendar layout","Filter events","City or venue","Month grid","Previous month","Sun","WPU registration open","Visit organiser’s website","Primary navigation","Mobile navigation","Footer navigation","Events calendar","Your workspaces","My Passport","World Pickleball Union home"]){
  assert.equal(publicText("en",text),text);
  assert.match(publicText("zh-Hans",text),/\p{Script=Han}/u,text);
 }
 assert.equal(publicCalendarMonth("en","2027-01"),"January 2027");
 assert.equal(publicCalendarMonth("zh-Hans","2027-01"),"2027年1月");
 assert.equal(publicCalendarCount("en",1),"1 event");
 assert.equal(publicCalendarCount("en",2),"2 events");
 assert.equal(publicCalendarCount("zh-Hans",2),"2 场赛事");
 assert.equal(publicCalendarDayLabel("en",2,"2027-01-16","16 Jan 2027"),"2 events on 16 Jan 2027");
 assert.match(publicCalendarDayLabel("zh-Hans",2,"2027-01-16","16 Jan 2027"),/2027.*1.*16.*2 场赛事/);
});

test("event scoped entries, discovery, public partner and guided help use selected-language application labels",()=>{
 for(const label of ["Showing entries for this event","All my entries","You have no entries for this event.","Search events","Past events","Event date range","Browse competitions and pickleball events listed by independent organisers.","Run your event","Manage registration, draws, scheduling and results.","List your event here. You keep registration on your own site.","Event help","How can I enter the event?","Choose a competition with registration open.","Check the competitions for the latest entry status.","Where can I see my next match?","Sign in to see your own confirmed entries and assigned matches.","My entries for this event","Where can I see match times and scores?","The match schedule shows published times, courts and available live scores. Live scores are not verified results.","A public match schedule is not available here. Check the event page for published updates.","Where can I see the verified results?","The organiser has published verified results for one or more competitions.","Verified results will appear after the organiser publishes them."]){
  assert.equal(publicText("en",label),label);
  assert.match(publicText("zh-Hans",label),/\p{Script=Han}/u,label);
 }
});

test("account and organiser application UI is bilingual without changing location codes or legal links",()=>{
 for(const label of ["ONE GLOBAL IDENTITY","Your game. Your world.","Create your free WPU account or sign in to continue to Event Studio. Organiser access is needed to manage tournaments.","Your WPU Passport connects your sporting journey, memberships and future competition records.","Back to your federation","Back to Event Studio","Back to result claim","Back to My matches","Back to My entries","Back to My team","Back to Workspaces","Back to community event submission","Back to officiating","Back to tournament entry","Join WPU options","Check your email","Create your account","Sign in","Given name(s)","Family name (surname)","Leave blank if you have only one name.","Gender","Select gender","Male","Female","Country of residence","Select your country or territory","City / town / locality","Select your locality","Other — enter manually","Enter your city, town or village","Email address","Date of birth (private)","Sporting profile","Public (recommended)","Private","Public shows your sporting name and avatar to anyone with your profile link. Email and birth date stay private. You can change this in Passport.","I confirm that I am 18 years of age or older.","I agree to the ","Terms of Membership"," and acknowledge the ","Privacy Notice","Verification code","Please wait…","Verify and continue","Continue","Request another code","Change email","Already a member? Sign in","New to WPU? Register","Unable to request a code. Please try again later.","If eligible, a code will arrive by email. Check your spam folder.","Please try again.","Enter a valid date of birth. You must be 18 or older.","Verification unsuccessful. Check your code or request a new one. New members must register first.","Continue with email","Finish creating your WPU account","Use the email on your WPU account. If you’re new, we’ll help you create one after you verify your email.","Your email is verified. These details create your free WPU account before you submit your organiser application.","City, town or locality","Your sporting name and avatar are visible to anyone with your link when public. Email and birth date stay private. Change this in Passport.","I confirm I am 18 years of age or older.","Send verification code","Create account and continue","We couldn’t send a code. Check your email address and try again.","Check your inbox and spam folder. If a code was sent recently, use that code.","Couldn’t request a code. Try again shortly.","This code is incorrect or has expired. Check it or request another code.","WPU sign-in is temporarily unavailable. Try again shortly.","Check your account details and the two confirmation boxes.","Sign-in could not be completed. Try again.","Apply once for an organiser workspace. Approved pilot organisers can test singles, doubles and team competitions in unlisted events.","Organiser applications are not available yet.","Your workspace is ready","Open your organiser dashboard to create your own tournament or continue a saved draft. You don’t need to apply again.","Open my Event Studio","Workspace access unavailable","Contact WPU if you believe your organiser access should still be active.","Organiser approval already exists","This WPU identity already has an organiser approval or workspace. Sign in with the account that was approved. Any duplicate requests are no longer waiting for review.","Awaiting review","WPU has received your organiser application. Check back here for the decision.","Application declined","Verify your WPU account to continue","Use your verified WPU account to apply. If you have just verified your account, reload the page.","Changes requested","Link an earlier competition enquiry (optional)","Start without an enquiry","Only enquiries sent with an email verified on your WPU account can be linked. Selecting one confirms it is yours.","Who are you organising for?","Myself","An organisation","Your organiser name","Organisation name","What do you plan to run?","A short description is enough. Include a date or venue if you have one.","Sending…","Resubmit application","Submit application","Application submitted. You can check your status here.","Could not send the application.","Open the application from WPU.","Sign in to WPU first.","Check the form and try again.","The application could not be submitted. Refresh to check your status and confirm any linked enquiry belongs to your WPU account.","Choose who you’re organising for and fill in the required fields.","The application could not be saved. Try again shortly."]){
  assert.equal(publicText("en",label),label);
  assert.match(publicText("zh-Hans",label),/\p{Script=Han}/u,label);
 }
 assert.equal(publicResidenceName("zh-Hans","CN","China"),"中国");
 assert.equal(publicResidenceName("en","CN","China"),"China");
 assert.equal(publicLocality("zh-Hans","Guangzhou"),"广州");
 assert.equal(publicLocality("en","Guangzhou"),"Guangzhou");
});
