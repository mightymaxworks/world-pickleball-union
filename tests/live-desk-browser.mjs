import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function verifyLiveDesk({cookie}){
 const port=Number(process.env.WPU_SOLO_PORT??3100);
 const base="http://localhost:"+port;
 const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
 try{
   const page=await browser.newPage({viewport:{width:390,height:850}});
   page.setDefaultTimeout(12000);
   const split=cookie.indexOf("=");
   await page.context().addCookies([{url:"https://localhost",name:cookie.slice(0,split),value:cookie.slice(split+1),secure:true,httpOnly:true}]);
   await page.goto(base+"/event-studio");
   await page.getByRole("button",{name:/Private Teams QA/}).click();
   await page.getByRole("button",{name:"Event day",exact:true}).click();
   await page.getByLabel("View",{exact:true}).selectOption("courts");
   await page.getByRole("button",{name:"All divisions",exact:true}).click();
   const board=page.getByRole("region",{name:"All division courts"});
   await board.getByText("Shared Singles",{exact:true}).first().waitFor();
   await page.getByRole("combobox",{name:"Division",exact:true}).waitFor({state:"detached"});
   await board.getByRole("combobox",{name:"Court",exact:true}).selectOption("Court 4");
   await board.getByText("Shared Doubles",{exact:true}).first().waitFor();
   await board.getByRole("combobox",{name:"Court",exact:true}).selectOption("Court 1");
   await board.getByRole("button",{name:"Detailed timeline",exact:true}).click();
   assert.equal(await board.getByRole("combobox",{name:"Court",exact:true}).inputValue(),"Court 1");
   await board.getByRole("button",{name:"Open division",exact:true}).first().click();
   await page.getByRole("combobox",{name:"Division",exact:true}).waitFor();
   await page.getByLabel("View",{exact:true}).selectOption("entries");
   await page.getByText("3 players are locked in this division.",{exact:true}).waitFor();
   await page.getByLabel("View",{exact:true}).selectOption("courts");
   await page.getByRole("button",{name:"Running late?",exact:true}).first().click();
   await page.getByRole("dialog").getByRole("button",{name:"Preview delay",exact:true}).click();
   const preview=page.getByRole("dialog");
   await preview.getByText("Nothing has changed yet.",{exact:false}).waitFor();
   await preview.getByRole("button",{name:"Close",exact:true}).click();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
   console.log("Mobile live desk shows both disciplines and opens the saved singles workspace and delay preview.");
 } finally{await browser.close();}
}

