import assert from "node:assert/strict";

export const divisionSwitcher=page=>page.getByRole("region",{name:"Switch division",exact:true});
export const selectedDivision=page=>divisionSwitcher(page).getAttribute("data-selected-division");

export async function switchDivision(page,{id,label}){
  const region=divisionSwitcher(page);
  await region.waitFor();
  const select=region.getByRole("combobox",{name:"Division",exact:true});
  if(await select.count()){
    await select.selectOption(label?{label}:id);
  }else{
    assert.ok(id||label);
    const target=label?region.getByRole("button",{name:label,exact:true}):region.locator("button[data-division-id="+JSON.stringify(id)+"]");
    await target.click();
    assert.equal(await target.getAttribute("aria-pressed"),"true");
  }
  if(id)assert.equal(await selectedDivision(page),id);
}
