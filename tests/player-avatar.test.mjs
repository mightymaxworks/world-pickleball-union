import test from "node:test";
import assert from "node:assert/strict";
import {playerAvatar,illustrativeAvatar,sportingAvatars} from "../src/lib/tournaments/player-avatar.ts";
import {existsSync} from "node:fs";
test("authorized local photo precedes a selected illustrated avatar and then generic art",()=>{
 const avatar=sportingAvatars[2],photo="/player-photos/approved.webp";
 assert.equal(playerAvatar({name:"Test",photo,avatar}),photo);
 assert.equal(playerAvatar({name:"Test",avatar}),avatar);
 assert.equal(playerAvatar({name:"测试",photo:"https://not-authorized.example/photo.jpg",avatar:"/private/a.webp"},2),avatar);
 assert.equal(playerAvatar({name:"One name"},2),playerAvatar({name:"Different name"},2));
 assert.equal(illustrativeAvatar(-1),sportingAvatars[0]);
 for(const path of sportingAvatars)assert.equal(existsSync(new URL("../public"+path,import.meta.url)),true);
});
