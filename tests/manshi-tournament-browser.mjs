import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function verifyManshiBrowser({base,organiser,title}){
  const browser=await chromium.launch({headless:true,...(process.env.WPU_SOLO_CHROMIUM?{executablePath:process.env.WPU_SOLO_CHROMIUM}:{})});
  try{
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:900}});
      page.setDefaultTimeout(12000);
      const split=organiser.indexOf("=");
      await page.context().addCookies([{url:"https://localhost",name:organiser.slice(0,split),value:organiser.slice(split+1),secure:true,httpOnly:true}]);
      await page.goto(base+"/event-studio");
      await page.getByRole("button",{name:new RegExp(title)}).click();
      await page.getByRole("button",{name:"Live",exact:true}).click();
      const navigate=(view,label)=>width===390?page.getByLabel("View",{exact:true}).selectOption(view):
        page.getByRole("navigation",{name:"Tournament progress"}).getByRole("button",{name:new RegExp("^"+label)}).click();
      await navigate("courts","Courts");
      await page.getByRole("button",{name:"All divisions",exact:true}).click();
      const board=page.getByRole("region",{name:"All division courts"});
      await board.getByText("Men’s Singles",{exact:true}).first().waitFor();
      const court=board.getByRole("article",{name:"Court 1",exact:true});
      await court.getByText(/^\d+ later matches$/).click();
      await court.getByText("Open Doubles",{exact:true}).first().waitFor();
      await board.getByRole("button",{name:"Open division",exact:true}).first().click();
      const select=page.getByRole("combobox",{name:"Division",exact:true});
      await select.selectOption({label:"Men’s Singles"});
      await navigate("entries","Players");
      await page.getByText("8 players are locked in this division.",{exact:true}).waitFor();
      await select.selectOption({label:"Open Doubles"});
      await page.getByText("8 pairs are locked in this division.",{exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
      await page.context().close();
    }
    console.log("Manshi organiser desk passed at phone and desktop sizes.");
  }finally{await browser.close();}
}
