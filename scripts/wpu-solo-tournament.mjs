// Loopback-only QA launcher. Nothing here is a Next route or deployed Worker code.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { generateKeyPairSync, sign, randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import next from "next";
import { phase1Captains,seedTeamPhase1 } from "./wpu-team-phase1-sandbox.mjs";
import { digestVerificationCode, generateVerificationCode } from "../src/lib/auth/challenge.ts";
import { emptyDraft } from "../src/lib/events/model.ts";
import { newDivision } from "../src/lib/events/competition.ts";

const hostname="127.0.0.1", port=Number(process.env.WPU_SOLO_PORT||3100);
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535,"Invalid WPU_SOLO_PORT");
const publicRollout=process.argv.includes("--verify-public-rollout");
const rotationQa=publicRollout&&process.env.WPU_QA_ROTATION_PRIVATE==="1";
const phase1Demo=process.argv.includes("--team-phase1");
const communityQa=publicRollout&&process.env.WPU_QA_COMMUNITY_EVENTS==="1";
const organiserQa=publicRollout&&process.env.WPU_QA_ORGANISER_APPLICATIONS==="1";
const hostQa=publicRollout&&process.env.WPU_QA_HOST_ONBOARDING==="1";
const gateB=process.env.WPU_QA_GATE_B==="1";
const tournamentDay=process.argv.includes("--verify-tournament-day");
const privateTeam=phase1Demo||tournamentDay||process.argv.includes("--verify-private-team");
const shared=tournamentDay||privateTeam&&process.env.WPU_QA_SHARED_COURTS==="1";
const singles=process.argv.includes("--verify-singles");
const manshi=process.argv.includes("--verify-manshi");
const external=process.argv.includes("--verify-external");
const matchDay=process.argv.includes("--match-day");
assert.ok(process.argv.length<=3&&process.argv.slice(2).every(v=>["--verify","--verify-public-rollout","--verify-private-team","--verify-singles","--verify-manshi","--verify-external","--match-day","--team-phase1","--verify-tournament-day"].includes(v)),
  "Use --verify, --verify-public-rollout, --verify-private-team, --verify-singles, --verify-manshi, --verify-external, --match-day, --team-phase1, --verify-tournament-day or no arguments");
const host="localhost:"+port, base="http://"+host;
const pepper=randomBytes(32).toString("hex");
const isolatedDisk=privateTeam||singles||manshi||external||publicRollout;
const nativeD1=isolatedDisk&&(tournamentDay||process.env.WPU_QA_NATIVE_D1==="1");
const dbDir=isolatedDisk?mkdtempSync(join(tmpdir(),"wpu-tournament-")):undefined;
const dbPath=dbDir?join(dbDir,"pilot.sqlite"):":memory:";
let db=nativeD1?undefined:new DatabaseSync(dbPath);
let worker,binding;
async function openDatabase(){
  if(!nativeD1){db.exec("PRAGMA foreign_keys=ON");return;}
  const {Miniflare,convertV4MiniflareOptions}=await import("miniflare");
  worker=new Miniflare({...convertV4MiniflareOptions({modules:true,script:"export default {fetch(){return new Response('QA only')}}",compatibilityDate:"2026-11-18",
    d1Databases:{WPU_DB:"wpu-tournament-qa"}}),resourcePersistencePath:join(dbDir,"d1")});
  binding=await worker.getD1Database("WPU_DB");
}
await openDatabase();
for(const name of ["identity-foundation-v1","identity-invariants-v1","passwordless-auth-v1","passwordless-auth-v2","passwordless-auth-v3","player-appearance-v1","player-appearance-v2","sporting-visibility-v1",
  "organisation-foundation-v2","event-studio-v1","venues-v1","event-sanction-v1","event-entries-v1","event-registration-setup-v1","event-schedule-v1","tournament-run-v1","score-review-requests-v1","event-closeout-v1","private-team-tournament-v1",...((singles&&process.env.WPU_QA_INBOX==="1"||organiserQa&&process.env.WPU_QA_EVENT_CALLS==="1")?["player-inbox-v1"]:[]),...(process.env.WPU_QA_PUBLIC_PORTRAIT==="1"?["public-portrait-v1"]:[]),...(organiserQa||process.env.WPU_QA_LAUNCH==="1"?["event-launch-v1"]:[]),...((external||publicRollout||gateB||process.env.WPU_QA_HARBOUR_COURT_SEED==="1"||process.env.WPU_QA_TEAM_SCALE==="1")?["event-external-rosters-v1","event-organiser-roster-v1","event-passport-claims-v1","mixed-division-entry-v1"]:[]),...(hostQa||organiserQa?["inquiries","control-affiliations-v1","control-affiliations-v2","federation-portal-v1","organisation-intake-v1","federation-activation-v1","tournament-hosts-v1"]:[]),...(organiserQa?["organiser-applications-v1","court-pa-pilot-v1"]:[]),...(publicRollout?["event-archive-v1","public-tournament-rollout-v1","community-cover-v1","entry-admin-v1","private-roster-v1"]:[]),...(communityQa?["community-attendance-v1"]:[]),...(rotationQa||organiserQa&&process.env.WPU_QA_EVENT_CALLS==="1"?["rotation-draft-v1","rotation-publication-v1"]:[]),...(organiserQa&&process.env.WPU_QA_EVENT_CALLS==="1"?["event-call-pilot-v1"]:[]),...(organiserQa&&process.env.WPU_QA_EVENT_MEDIA==="1"?["media-coverage-v1"]:[]),...(organiserQa&&process.env.WPU_QA_EVENT_REPLAY==="1"?["match-replays-v1"]:[])]){
  const sql=readFileSync(new URL("../database/"+(name==="inquiries"?name:"wpu-"+name)+".sql",import.meta.url),"utf8");
  if(nativeD1){
    const {unstable_splitSqlQuery}=await import("wrangler");
    for(const statement of unstable_splitSqlQuery(sql))if(statement.trim())await binding.prepare(statement).run();
  }else db.exec(sql);
}
const query=async(sql,...args)=>nativeD1?(await binding.prepare(sql).bind(...args).all()).results:db.prepare(sql).all(...args);
async function closeDatabase(){if(nativeD1)await worker.dispose();else db.close();}
const staffKeys=publicRollout?generateKeyPairSync("rsa",{modulusLength:2048}):null;
const staffIssuer="https://wpu-qa.cloudflareaccess.com",staffAudience="a".repeat(64);
const staffJwk=staffKeys?{...staffKeys.publicKey.export({format:"jwk"}),kid:"qa"}:null;
function staffAssertion(email){
  const at=Math.floor(Date.now()/1000);
  const token=[{alg:"RS256",kid:"qa"},{iss:staffIssuer,aud:[staffAudience],type:"app",email,exp:at+600,iat:at}]
    .map(x=>Buffer.from(JSON.stringify(x)).toString("base64url")).join(".");
  return token+"."+sign("RSA-SHA256",Buffer.from(token),staffKeys.privateKey).toString("base64url");
}
globalThis[Symbol.for("__cloudflare-context__")]={env:{
  AUTH_PILOT_ENABLED:"true",AUTH_CODE_PEPPER:pepper,WPU_PRIVATE_TEAM_PILOT_ENABLED:privateTeam&&!tournamentDay?"true":"false",WPU_SHARED_COURTS_ENABLED:shared&&!tournamentDay?"true":"false",WPU_SINGLES_RUN_ENABLED:(singles||shared&&!tournamentDay)?"true":"false",WPU_STANDALONE_KNOCKOUT_ENABLED:singles?"true":"false",
  ...(communityQa?{WPU_COMMUNITY_EVENTS_PILOT_ENABLED:"true"}:{}),
  ...(hostQa?{WPU_SELF_SERVE_HOSTING_ENABLED:"true"}:{}),
  ...(publicRollout?{WPU_AFFILIATION_PILOT_ENABLED:"true",WPU_CONTROL_ACCESS_ISSUER:staffIssuer,WPU_CONTROL_ACCESS_AUDIENCE:staffAudience,
    WPU_CONTROL_ACCESS_JWKS:JSON.stringify({keys:[staffJwk]})}:{}),
  ...(publicRollout&&process.env.WPU_QA_ART_AI==="1"?{
    WPU_REHEARSAL_RATE:{limit:async()=>({success:true})},
    WPU_REHEARSAL_AI:{run:async(model,value)=>{
      assert.equal(model,"@cf/black-forest-labs/flux-1-schnell");
      assert.match(value.prompt,/Test racquet illustration/);
      return {image:"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII="};
    }},
  }:{}),
  ...(process.env.WPU_QA_SHARE_AI==="1"?{
    WPU_REHEARSAL_AI:{run:async(_model,prompt)=>{
      const context=JSON.parse(prompt.messages[1].content);
      assert.match(context.title,/^First match /);
      return {response:JSON.stringify({message:context.bilingual?"See you on court!\n球场见！":"See you on court!"})};
    }},
    WPU_REHEARSAL_RATE:{limit:async()=>({success:true})},
  }:{}),
  ...(organiserQa?{
    WPU_REHEARSAL_RATE:{limit:async()=>({success:true})},
    WPU_REHEARSAL_AI:{run:async(model,value)=>{
      const bytes=new Uint8Array(200);bytes.set([0x49,0x44,0x33]);
      if(model==="@cf/deepgram/aura-2-en"){assert.match(value.text,/This is a rehearsal announcement/);return new ReadableStream({start(c){c.enqueue(bytes);c.close();}});}
      throw Error("Unexpected QA AI model");
    }},
  }:{}),
  WPU_DB:(publicRollout||gateB||process.env.WPU_QA_HARBOUR_COURT_SEED==="1"||process.env.WPU_QA_TEAM_SCALE==="1")&&nativeD1?binding:{prepare:sql=>({bind:(...args)=>({sql,args,all:async()=>({results:await query(sql,...args)})})}),
    batch:async statements=>{db.exec("BEGIN");try{for(const s of statements)db.prepare(s.sql).run(...s.args);db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}}},
}};
const app=next({dev:false,hostname:"localhost",port});
await app.prepare();
const handle=app.getRequestHandler();
let event, division, closeEntries, teamPracticeEvent;
const roles={organiser:"Test Organiser",captain:"Taylor Captain",partner:"Jordan Partner"};
const organisation="wpu-solo-test";
const lastChallenge=new Map();
const sandboxIP=i=>"192.0.2."+(i+10);

function mail(actor){return actor+"@solo.wpu.test";}
const html=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function request(path,{body,cookie,ip=sandboxIP(0),status=200,accessToken}={}){
  const r=await fetch(base+path,{method:body?"POST":"GET",headers:{"Origin":base,"cf-connecting-ip":ip,
    ...(body?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{}),...(accessToken?{"cf-access-jwt-assertion":accessToken}:{})},body:body?JSON.stringify(body):undefined,redirect:"manual"});
  const txt=await r.text();
  assert.equal(r.status,status,path+": "+txt.slice(0,500));
  const data=r.headers.get("content-type")?.startsWith("application/json")?JSON.parse(txt):txt;
  return {data,header:r.headers.get("set-cookie")};
}
async function seedSignInCode(actor){
  const email=mail(actor), code=generateVerificationCode(), id=randomUUID(), at=new Date(Math.max(Date.now(),(lastChallenge.get(email)??0)+1));
  lastChallenge.set(email,at.getTime());
  const created=new Date(at.getTime()).toISOString(), expires=new Date(at.getTime()+600_000).toISOString();
  await query("INSERT INTO wpu_auth_challenges(id,email_normalized,secret_hash,purpose,expires_at,created_at,delivered_at) VALUES(?,?,?,'signin',?,?,?)",id,email,digestVerificationCode(email,id,code,pepper),expires,created,created);
  return {email,code};
}
async function signIn(actor,name,i=0){
  const {email,code}=await seedSignInCode(actor);
  const [givenName,...last]=name.split(" ");
  const {header}=await request("/api/auth/verify-code",{ip:sandboxIP(i),body:{email,code,givenName,familyName:last.join(" "),
    country:"SG",locality:"Singapore",gender:i%2?"female":"male",adult:true,consent:true}});
  assert.ok(header?.startsWith("__Host-wpu_session="),"Session cookie was not returned");
  return {header,cookie:header.split(";")[0]};
}
const entryURL=()=>"/events/"+event.slug+"/enter/"+division.id;
const resultURL=()=>"/events/"+event.slug+"/results/"+division.id;
const entryBody=(action,extra)=>({event:event.slug,division:division.id,action,...extra});
const entry=(cookie,action,extra,status)=>request("/api/events/entries",{cookie,body:entryBody(action,extra),status});
function button(action,label){return '<form method="post" action="/_solo/'+action+'"><button>'+html(label)+'</button></form>';}
const server=createServer(async (req,res)=>{
  try{
    if(req.headers.host!==host){res.writeHead(403).end();return;}
    const route=new URL(req.url,base).pathname;
    if(route==="/api/auth/request-code"){res.writeHead(403).end("Use the fake identities on /_solo. This sandbox never sends email.");return;}
    // Read-only QA diagnostics, exclusively in this loopback synthetic launcher.
    // No photo, token, account or event identifiers are returned.
    if(route==="/_solo/public-portrait-evidence"&&req.method==="GET"&&process.env.WPU_QA_PUBLIC_PORTRAIT==="1"&&event&&division){
      const [current]=await query("SELECT public_revision,public_json FROM wpu_tournament_runs WHERE event_id=? AND division_id=?",event.id,division.id);
      const [captain]=await query("SELECT a.id,a.person_id FROM wpu_accounts a JOIN wpu_auth_emails e ON e.account_id=a.id WHERE e.email_normalized=?",mail("captain"));
      const {ownPortraitConsent,publishedPortraits,readPublicPortrait}=await import("../src/lib/passport/public-portrait-service.ts");
      const consent=captain?await ownPortraitConsent(captain.id):null;
      const verifiedSlots=current&&captain?await query("SELECT pair_index,seat FROM wpu_verified_entrant_portrait_slots WHERE event_id=? AND division_id=? AND revision=? AND person_id=?",event.id,division.id,current.public_revision,captain.person_id):[];
      const pairs=current?.public_json?JSON.parse(current.public_json).pairs:[];
      const identities=current?.public_revision?await publishedPortraits(event.slug,division.id,current.public_revision,pairs):{};
      const images=Object.values(identities).flat().flatMap(p=>p.photo?[p.photo]:[]);
      const projected=images.length;
      const bytes=images[0]?await readPublicPortrait(images[0].split("/").at(-1)):undefined;
      const image=images[0]?await fetch(base+images[0]):undefined;
      const imageStatus=image?.status??null, imageType=image?.headers.get("content-type")??null;
      await image?.arrayBuffer();
      res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"}).end(JSON.stringify({consent,verifiedSlots:verifiedSlots.length,projected,bytes:!!bytes,imageStatus,imageType}));return;
    }
    // The role switcher is implemented only in this launcher and cannot use a real identity.
    if(route.startsWith("/_solo")){
      if(phase1Demo){
        if(!event){res.writeHead(503).end("Starting the sandbox.");return;}
        const params=new URLSearchParams({event:event.id}), studio="/event-studio?"+params, team="/event-studio/team?"+params;
        if(req.method==="GET"&&route==="/_solo"){
          res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"});
          res.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WPU Team Roster Test Cup</title>
          <style>body{margin:2rem auto;padding:0 1rem;max-width:42rem;font:1rem/1.55 system-ui;color:#153831}button{font:inherit;padding:.6rem;margin:.25rem}a{color:#035f51}</style>
          <main><h1>Harbour Team Test Cup</h1><p>Local only. Fictional people, no emails and no connection to Manshi Cup.</p>
          ${button("organiser","Open Event Studio as organiser")}
          ${button("harbour-captain","Open Harbour captain desk")}
          ${button("summit-captain","Open Summit captain desk")}
          <ol><li>As organiser, open Teams and check-in. Search for Darren Practice and add him to Test Harbour. Mark one reserve on each team.</li>
          <li>Check in both teams, lock the team draw, open the tie and set a lineup deadline.</li>
          <li>Return here to switch captains and submit each lineup. Switch back to the organiser to lock both lineups and allocate courts.</li>
          <li>As a captain, request a substitution. Back as organiser, approve or decline and confirm the correct player appears.</li></ol>
          <p><a href="${studio}">Event Studio</a> · <a href="${team}">Captain desk</a> · Restart the launcher to start over.</p></main></html>`);
          return;
        }
        if(req.method!=="POST"||req.headers.origin!==base){res.writeHead(403).end();return;}
        const alias=route.slice("/_solo/".length);
        const role=Object.hasOwn(phase1Captains,alias)?phase1Captains[alias]:undefined;
        if(alias!=="organiser"&&!role){res.writeHead(404).end();return;}
        const {header}=await signIn(alias,role?.name??roles.organiser,role?.index??1);
        res.writeHead(303,{Location:role?team:studio,"Set-Cookie":header,"Cache-Control":"no-store"}).end();return;
      }
      if(req.method==="GET"&&route==="/_solo"){
        if(!event||!closeEntries){res.writeHead(503).end("Starting the sandbox.");return;}
        if(matchDay){
          const [{ready}]=await query("SELECT max(closes_at) <= unixepoch() AS ready FROM wpu_event_registration WHERE event_id=?",event.id);
          res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"});
          res.end(`<!DOCTYPE html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WPU Match Day Test Cup</title><style>
            body{margin:2rem auto;padding:0 1rem;max-width:42rem;font:1rem/1.55 system-ui;color:#153831} button{font:inherit;padding:.55rem .9rem;margin:.2rem;border:1px solid #347067;border-radius:.5rem;background:#e5f6ee;color:#153831}
            li{margin:.45rem 0} a{color:#035f51}</style><main><h1>Match Day Test Cup</h1>
            <p>Local sandbox. The event is already announced with eight fictional singles players and eight doubles pairs. Two courts are available across two days. No production data is used.</p>
            <p><strong>Registration ${ready?"closed":"open"}</strong></p>
            ${ready?"":button("close","End the test entry window")}
            ${button("organiser","Switch to Organiser Passport")}${button("pilot-player","Switch to a player in both divisions")}
            <p><a href="/event-studio">Open Event Studio</a> · <a href="/passport/entries">See the test player’s entries</a></p>
            <h2>Match-day tasks</h2><ol>
              <li>Check in both divisions, lock the rosters and confirm a conflict-free schedule spanning both days.</li>
              <li>Start one match. A court is now running late. Move the upcoming matches without moving the one already in play. Check the player view.</li>
              <li>Finish and publish both divisions. Then correct one final, check what players see before republication, and publish the amendment.</li>
              <li>Download the verified matches and the organiser audit from Results. Check the public page and the player’s sporting record.</li>
            </ol><p>Restart the launcher to reset this test. The test uses no real players or outbound messages.</p></main></html>`);
          return;
        }
        const reg=db.prepare("SELECT closes_at FROM wpu_event_registration WHERE event_id=? AND division_id=?").get(event.id,division.id);
        const count=db.prepare("SELECT count(*) AS n FROM wpu_event_entries WHERE event_id=? AND division_id=? AND status='confirmed'").get(event.id,division.id).n;
        res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"});
        res.end(`<!DOCTYPE html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WPU Solo Tournament Test</title><style>
          body{margin:2rem auto;padding:0 1rem;max-width:44rem;font:1rem/1.55 system-ui;color:#153831} button{font:inherit;padding:.55rem .9rem;margin:.15rem;border:1px solid #347067;border-radius:.5rem;background:#e5f6ee;color:#153831;cursor:pointer} section{border:1px solid #c6ded1;border-radius:.7rem;padding:.8rem;margin:1rem 0} h2{margin:.1rem 0} a{color:#035f51}</style>
          <main><h1>WPU Solo Tournament Test</h1><p>Private local sandbox. All identities are fictional. Nothing is sent to WPU production.</p>
          <p><strong>${count} confirmed pairs</strong> · ${reg.closes_at<=Date.now()/1000?"Registration closed":"Registration open"}</p>
          ${teamPracticeEvent?'<p><a href="/event-studio?event='+encodeURIComponent(teamPracticeEvent.id)+'">Open the team practice event</a> · Switch to Organiser Passport first.</p>':""}
          <section><h2>1. Enter as Captain</h2>${button("captain","Switch to Captain Passport")}<p>From Passport, open the <a href="${entryURL()}">free doubles entry</a>, add a test birth date, enter, and copy the invite link.</p></section>
          <section><h2>2. Confirm as Partner</h2>${button("partner","Switch to Partner Passport")}<p>Paste the Captain’s invite link, add a test birth date, then accept the invitation. Return to this page once the pair is confirmed.</p></section>
          <section><h2>3. Run the event as Organiser</h2>${button("organiser","Switch to Organiser Passport")}${button("close","End the test entry window")}${button("withdraw","Switch to Spare Player Passport")}
          <p>End entries only after both partners are confirmed. Then open <a href="/event-studio">Event Studio</a>. To test a withdrawal first, enter as the Spare Player and withdraw that entry before ending entries.</p></section>
          <section><h2>4. Check the public result</h2><p><a href="${resultURL()}">Open the local results page</a>. It will appear after verification and publication.</p></section>
          <p>Stop the launcher and run it again to reset the tournament.</p></main></html>`);
        return;
      }
      if(req.method!=="POST"||req.headers.origin!==base||!closeEntries){res.writeHead(403).end();return;}
      const actor=route.slice("/_solo/".length);
      if(actor==="close"){await closeEntries();res.writeHead(303,{Location:"/_solo","Cache-Control":"no-store"}).end();return;}
      if(matchDay&&actor==="pilot-player"){
        const {header}=await signIn("manshi-lead-0","Pilot Lead0",20);
        res.writeHead(303,{Location:"/passport/entries","Set-Cookie":header,"Cache-Control":"no-store"}).end();return;
      }
      if(!Object.hasOwn(roles,actor)&&actor!=="withdraw"){res.writeHead(404).end();return;}
      const {header}=await signIn(actor,roles[actor]??"Spare Player",actor==="organiser"?1:actor==="captain"?2:actor==="partner"?3:4);
      res.writeHead(303,{Location:"/passport","Set-Cookie":header,"Cache-Control":"no-store"}).end();return;
    }
    await handle(req,res);
  }catch(e){console.error(e);if(!res.headersSent)res.writeHead(500);res.end("The local test request failed.");}
});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,hostname,resolve);});
try{
  const {cookie:organiser}=await signIn("organiser",roles.organiser,1);
  await query("INSERT INTO wpu_organisations(id,name,status) VALUES(?,?,'verified')",organisation,"Solo Test Club");
  await query("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) SELECT ?,account_id,'organiser','organisation',? FROM wpu_auth_emails WHERE email_normalized=?",randomUUID(),organisation,mail("organiser"));
  if(phase1Demo){
    event=await seedTeamPhase1({request,signIn,organiser,organisation,query});
    console.log("Harbour Team Test Cup is ready at "+base+"/_solo");
    function shutdown(){
      void app.close().finally(async()=>{
        await closeDatabase();rmSync(dbDir,{recursive:true,force:true});server.close();
      });
    }
    process.once("SIGINT",shutdown);
    process.once("SIGTERM",shutdown);
  }else if(matchDay){
    const {verifyManshi}=await import("../tests/manshi-tournament-http.mjs");
    const seeded=await verifyManshi({request,signIn,organiser,organisation,query,base,stageOnly:true});
    ({event,closeEntries}=seeded);
    console.log("Match Day Test Cup is ready at "+base+"/_solo");
  }else if(isolatedDisk){
    const sandbox={request,signIn,organiser,organisation,query,shared,reopen:async()=>{
      await closeDatabase();if(!nativeD1)db=new DatabaseSync(dbPath);await openDatabase();
      if(nativeD1&&(publicRollout||gateB||process.env.WPU_QA_HARBOUR_COURT_SEED==="1"||process.env.WPU_QA_TEAM_SCALE==="1"))
        globalThis[Symbol.for("__cloudflare-context__")].env.WPU_DB=binding;
    }};
    if(publicRollout){
      const {cookie:staff}=await signIn("reviewer","Test Reviewer",4);
      await query("INSERT INTO wpu_role_assignments(id,account_id,role,scope_type,scope_id) SELECT ?,account_id,'wpu_admin','global',NULL FROM wpu_auth_emails WHERE email_normalized=?",randomUUID(),mail("reviewer"));
      if(rotationQa){
        const {verifyPrivateRotation}=await import("../tests/rotation-private-browser.mjs");
        await verifyPrivateRotation({...sandbox,base});
        // Keep the prior isolated rotation-only and blocked mixed tests intact.
        // Apply mixed programme activation only after they have passed.
        for(const name of ["rotation-division-publication-v1","rotation-mixed-programme-v1"]){
          const sql=readFileSync(new URL("../database/wpu-"+name+".sql",import.meta.url),"utf8");
          if(nativeD1){const {unstable_splitSqlQuery}=await import("wrangler");for(const statement of unstable_splitSqlQuery(sql))if(statement.trim())await binding.prepare(statement).run();}
          else db.exec(sql);
        }
        const {verifyMixedRotation}=await import("../tests/rotation-mixed-browser.mjs");
        await verifyMixedRotation({...sandbox,base});
      }else if(communityQa){
        const {verifyCommunityScale}=await import("../tests/community-scale-http.mjs");
        await verifyCommunityScale({...sandbox,base});
        const {verifyCommunityBrowser}=await import("../tests/community-attendance-browser.mjs");
        await verifyCommunityBrowser({...sandbox,base});
      }else if(organiserQa){
        const {verifyOrganiserApplications}=await import("../tests/organiser-applications-http.mjs");
        const fixture = await verifyOrganiserApplications({...sandbox,base,staff,seedSignInCode});
        if (process.env.WAYPOINT_QA_INSTANCE_PROOF === "1" && process.send) {
          await new Promise(resolve => {
            process.once("disconnect", resolve);
            process.send(fixture);
          });
        }
      }else if(hostQa){
        const {verifyHostOnboarding}=await import("../tests/host-onboarding-http.mjs");
        await verifyHostOnboarding({...sandbox,base,staff,staffToken:staffAssertion(mail("reviewer"))});
      }else{
        const {verifyPublicRollout}=await import("../tests/public-event-rollout-browser.mjs");
        await verifyPublicRollout({...sandbox,base,staff,staffToken:staffAssertion(mail("reviewer"))});
      }
    }else if(external){
      if(process.env.WPU_QA_EVENT_SCALE){
        const {verifyEventScale}=await import("../tests/event-scale-http.mjs");
        await verifyEventScale({...sandbox,base},Number(process.env.WPU_QA_EVENT_SCALE));
      }else{
        const {verifyExternal}=await import("../tests/external-roster-http.mjs");
        await verifyExternal({...sandbox,base});
      }
    }else if(manshi){
      const {verifyManshi}=await import("../tests/manshi-tournament-http.mjs");
      await verifyManshi({...sandbox,base});
    }else if(privateTeam){
      const {verifyPrivateTeam}=await import("../tests/private-team-tournament-http.mjs");
      // Local harness only. Shift the timestamp of no-argument Date calls
      // during this scenario, without adding any deployable clock override.
      const SystemDate=globalThis.Date;
      let virtual;
      const clockControl={set:value=>{virtual=SystemDate.parse(value);},advance:minutes=>{virtual+=minutes*60000;}};
      class AcceptanceDate extends SystemDate {
        constructor(...args){super(...(args.length?args:[virtual??SystemDate.now()]));}
      }
      try{
        if(shared||process.env.WPU_QA_TEAM_PHASE1==="1")globalThis.Date=AcceptanceDate;
        await verifyPrivateTeam({...sandbox,clockControl,base,tournamentDay,enableTestEvent:id=>{
          globalThis[Symbol.for("__cloudflare-context__")].env.WPU_TOURNAMENT_TEST_EVENT_ID=id;
        }});
      }finally{globalThis.Date=SystemDate;}
    }else{
      const {verifySingles}=await import("../tests/singles-tournament-http.mjs");
      const {verifyStandaloneKnockout}=await import("../tests/standalone-knockout-http.mjs");
      if(process.env.WPU_QA_KNOCKOUT==="1")await verifyStandaloneKnockout(sandbox);
      await verifySingles(sandbox);
    }
    await closeDatabase();
    rmSync(dbDir,{recursive:true,force:true});
    await app.close();
    server.close();
  }else{
    const category=process.argv.includes("--verify")?"mixed":"doubles";
    division={...newDivision(category,randomUUID(),[]),name:category==="mixed"?"Mixed Doubles":"Open Doubles",format:"pools",capacity:11};
    const date=new Date(Date.now()+8*86400000).toISOString().slice(0,10);
    const draft={...emptyDraft(),title:"Solo Test Cup",date,timezone:"Asia/Singapore",venue:"Practice Courts",divisions:[division]};
    const studio="/api/event-studio", registration=studio+"/entries";
    ({data:{event}}=await request(studio,{cookie:organiser,body:{action:"create",organisation,draft},status:201}));
    ({data:{event}}=await request(studio,{cookie:organiser,body:{action:"publish",id:event.id,revision:event.revision}}));
    const setup={closesAt:Math.floor(Date.now()/1000)+86400,amount:0,currency:"SGD",contact:mail("organiser"),terms:"Free synthetic test."};
    const {data}=await request(registration,{cookie:organiser,body:{event:event.id,division:division.id,action:"save-setup",setupRevision:0,eventRevision:event.revision,settings:setup}});
    await request(registration,{cookie:organiser,body:{event:event.id,division:division.id,action:"open",setupRevision:data.setup.revision}});
    closeEntries=()=>db.prepare("UPDATE wpu_event_registration SET closes_at=min(closes_at,unixepoch()-1) WHERE event_id=? AND division_id=?").run(event.id,division.id);
    async function actorWithBirth(actor,name,i){
      const {cookie}=await signIn(actor,name,i);
      await entry(cookie,"birthDate",{birthDate:"1990-01-01"});
      return cookie;
    }
    const seededPairs=[];
    for(let n=1;n<=9;n++){
      const a=await actorWithBirth("pair-"+n+"-a","Practice Lead "+n,4+n*2);
      const b=await actorWithBirth("pair-"+n+"-b","Practice Partner "+n,5+n*2);
      seededPairs.push([a,b]);
      const {data:{entry:invite}}=await entry(a,"enter");
      await entry(b,"accept",{invite:invite.invite});
    }
    if(!process.argv.includes("--verify")){
      const practiceDivision={...newDivision("team",randomUUID(),[]),name:"Practice Teams",format:"pools",capacity:6};
      ({data:{event:teamPracticeEvent}}=await request(studio,{cookie:organiser,status:201,body:{action:"create",organisation,
        draft:{...draft,title:"Team Practice Cup",divisions:[practiceDivision]}}}));
    }
    console.log("Solo Test Cup is ready at "+base+"/_solo");
    if(process.argv.includes("--verify")){
      const {verify,verifySharedCourts}=await import("../tests/solo-tournament-http.mjs");
      const editions=()=>db.prepare("SELECT revision,detail_json FROM wpu_tournament_run_audit WHERE event_id=? AND division_id=? AND action='publish' ORDER BY revision")
        .all(event.id,division.id).map(a=>({revision:a.revision,...JSON.parse(a.detail_json)}));
      await verify({assert,request,signIn,entry,closeEntries,event,division,organiser,roles,entryURL,resultURL,actorWithBirth,editions});
      await verifySharedCourts({assert,request,signIn,organiser,organisation,draft,division,roles,seededPairs,setup,
        closeShared:id=>db.prepare("UPDATE wpu_event_registration SET closes_at=unixepoch()-1 WHERE event_id=?").run(id)});
      await app.close();
      server.close();
    }
  }
}catch(e){
  console.error(e);process.exitCode=1;
  if(dbDir){try{await closeDatabase();}catch{}rmSync(dbDir,{recursive:true,force:true});}
  await app.close();
  server.close();
}





