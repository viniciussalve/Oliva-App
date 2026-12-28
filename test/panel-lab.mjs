import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
  const p=await browser.newPage({offline:true,viewport:{width:1240,height:900}});
  p.setDefaultTimeout(3500);
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.log(e.message)});
  await p.goto(new URL("../../../outputs/Oliva-Exemplos.html",import.meta.url).href);
  const f=p.frameLocator("iframe");
  for(const [i,selector,count] of [
    [0,".ol-row-content",3],[1,".who textarea",1],[2,".rich input",50],
    [3,".ol-row-content",150],[4,".item-tab",25],[5,".ol-row-content",150]
  ]){
    await p.locator("nav button").nth(i).click();
    await f.locator("#current-item").waitFor();
    assert.equal(await f.locator(selector).count(),count);
    if(!i){
      await p.waitForTimeout(450);
      const position=()=>f.locator(".structure").evaluate(el=>el.getBoundingClientRect().top);
      const before=await position();
      for(let j=0;j<2;j++){
        await f.locator(".rich input[type=checkbox]").nth(1).click();
        await p.waitForTimeout(180);
        assert.equal(await position(),before,"A lista deslocou a estrutura");
      }
      await p.screenshot({path:"../lab.png",animations:"disabled"});
    }
  }
  await f.locator(".who textarea").fill("Nota temporária");
  await p.selectOption("#size",{label:"320 × 568"});
  await f.locator(".mobile #current-item").waitFor();
  await p.locator("#theme").click();
  await f.locator(".mobile #current-item").waitFor();
  assert.equal(await f.locator("html").evaluate(el=>el.style.colorScheme),"light");
  assert.equal(await f.locator(".who textarea").inputValue(),"Nota temporária");
  await p.locator("#reset").click();
  assert.equal(await f.locator(".who textarea").inputValue(),"Planejamento".repeat(22));
  assert.deepEqual(errors,[]);
  console.log("OK 6 exemplos, tema, largura e restauração");
}finally{await browser.close()}
