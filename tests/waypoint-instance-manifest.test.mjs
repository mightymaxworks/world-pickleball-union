import assert from "node:assert/strict";
import {test} from "node:test";
import {WPU_INSTANCE,parseWaypointInstanceManifest,configuredWaypointInstance,brandForeground} from "../src/lib/waypoint/instance-manifest.ts";
import {parseWaypointLocale,resolveWaypointLocale,formatWaypointDate,formatWaypointNumber} from "../src/lib/waypoint/locale.ts";
test("distinct branding manifests contain no secrets and cannot inject theme or alternate resources",()=>{
 const partner={...WPU_INSTANCE,instanceId:"fictional-partner",displayName:"Fictional Partner",publicOrigin:"https://partner.invalid",defaultLocale:"zh-Hans",timezone:"Asia/Shanghai",theme:{primary:"#7C2237",accent:"#FFDD99",link:"#A0364D"},logoPath:undefined};
 delete partner.logoPath;
 assert.deepEqual(configuredWaypointInstance(JSON.stringify(partner)),partner);
 for(const bad of [{...partner,db:"secret"},{...partner,publicOrigin:"https://evil.invalid/path"},{...partner,publicOrigin:"http://partner.invalid"},{...partner,logoPath:"/brand/../secret.svg"},{...partner,theme:{...partner.theme,primary:"red;url(x)"}},{...partner,timezone:"Mars/Unknown"},{...partner,defaultLocale:"zh-Hant"},{...partner,instanceId:"FORGED"}])assert.equal(parseWaypointInstanceManifest(bad),undefined);
 assert.throws(()=>configuredWaypointInstance("{broken"),/Invalid Waypoint/);
 assert.throws(()=>configuredWaypointInstance(JSON.stringify({...partner,token:"should-never-be-here"})),/Invalid Waypoint/);
 assert.equal(configuredWaypointInstance(undefined),undefined);assert.equal(brandForeground("#FFFFFF"),"#000000");assert.equal(brandForeground("#000000"),"#FFFFFF");
 assert.deepEqual(parseWaypointInstanceManifest(WPU_INSTANCE),WPU_INSTANCE);
});
test("language preference is separate from timezone and sporting values",()=>{
 assert.equal(parseWaypointLocale("zh-CN"),"zh-Hans");assert.equal(parseWaypointLocale("zh-TW"),undefined);
 assert.equal(resolveWaypointLocale("en","zh-Hans"),"en");assert.equal(resolveWaypointLocale(null,"zh-Hans"),"zh-Hans");
 assert.equal(resolveWaypointLocale("fr","zh-Hant"),"en");
 assert.equal(formatWaypointDate("2030-02-30","zh-Hans"),undefined);
 assert.match(formatWaypointDate("2030-05-25","zh-Hans"),/2030/);
 assert.equal(formatWaypointNumber(.5,"zh-Hans",{style:"percent"}),"50%");
});
test("organiser navigation catalogue has parity and stable terminology",async()=>{
 const {studioMessages,competitionGlossary}=await import("../src/lib/waypoint/studio-messages.ts");
 const en=studioMessages("en"),zh=studioMessages("zh-Hans");
 assert.deepEqual(Object.keys(en),Object.keys(zh));
 assert.equal(zh.courtBoard,"场地看板");assert.equal(zh.reviewPublish,"审核并发布");
 assert.equal(competitionGlossary.rotationalDoubles,"轮转双打");
 assert.ok(Object.values(zh).every(v=>/[\u3400-\u9fff]/u.test(v)));
});
