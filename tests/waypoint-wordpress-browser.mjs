import {chromium} from "playwright";
import assert from "node:assert/strict";
const [en,zh]=process.env.WPU_WP_PAGE_IDS?.split(",")??[];
assert.match(en??"",/^\d+$/);assert.match(zh??"",/^\d+$/);
const browser=await chromium.launch({headless:true});
try{for(const [id,locale,width] of [[en,"en",1440],[zh,"zh-Hans",390],[zh,"zh-Hans",320]]){
 const page=await browser.newPage({viewport:{width,height:850}});
 await page.goto("http://127.0.0.1:8088/?page_id="+id,{waitUntil:"domcontentloaded"});
 const board=page.locator(".waypoint-public-scores");
 await board.waitFor({timeout:30000});
 assert.equal(await board.getAttribute("lang"),locale);
 await board.getByText(locale==="zh-Hans"?"虚构演练赛事":"Fictional rehearsal",{exact:true}).waitFor();
 await board.getByText("3 – 2",{exact:true}).waitFor();
 assert.equal(await board.locator(".waypoint-score-card").count(),2);
 assert.ok(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 assert.ok(await board.locator("a").evaluate(el=>el.getBoundingClientRect().height>=44));
 assert.equal(await board.getByText(locale==="zh-Hans"?"Upcoming":"待开始",{exact:false}).count(),0);
 await page.close();
}}finally{await browser.close();}
console.log("Real disposable WordPress plugin activation, page render, locale, score and 320/390/1440px geometry passed.");
