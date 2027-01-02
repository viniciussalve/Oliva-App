import { launchChromium } from "./chromium.mjs";
import assert from "node:assert/strict";
import { initial, node, column } from "../src/model.js";

const browser = await launchChromium();
const failures = [];
const range = n => Array.from({length:n},(_,i)=>i);
const long = "Planejamento".repeat(22);
const paragraph = text => ({type:"paragraph",content:[{type:"text",text}]});
const tasks = {type:"taskList",content:range(50).map(i=>({
  type:"taskItem",attrs:{checked:i%3===0},content:[paragraph(i===1 ? long : "Revisar a etapa "+(i+1))]
}))};
const children = range(150).map(i=>node(i===0 ? long : "Fotografia "+(i+1)));
const target = node(long,"item",children,{type:"doc",content:[
  paragraph("Anotações da oficina"),paragraph(long),
  {type:"heading",attrs:{level:3},content:[{type:"text",text:"Próximos passos"}]},tasks
]});
let root = target;
for(const i of range(12)) root=node("Grupo "+i+" "+long,"item",[root]);
const col=column("Oficina de fotografia",[root]);
const fixture={...initial(),active:col.id,closed:[root.id],selected:target.id,
  tabs:[...children.slice(0,24).map(n=>n.id),target.id],version:"stress"};
fixture.book.cols=[col];
const sizes=[[280,520],[320,568],[360,640],[390,844],[568,320],[640,240],[760,580],
  [761,580],[800,340],[1024,768],[1366,768],[1920,1080],[3840,2160],[320,480]];
try {
  for (const colorScheme of ["dark","light"]) {
    const p=await browser.newPage({offline:true,reducedMotion:"reduce",colorScheme});
    p.setDefaultTimeout(3500);
    p.on("pageerror",error=>failures.push(error.message));
    await p.goto(new URL("../dist/index.html",import.meta.url).href);
    await p.locator(".entry").first().waitFor();
    await p.evaluate(fixture=>new Promise((resolve,reject)=>{
      const req=indexedDB.open("keyval-store");
      req.onsuccess=()=>{
        const tx=req.result.transaction("keyval","readwrite");
        const store=tx.objectStore("keyval");
        store.clear();
        store.put(fixture,"oliva-space-v1");
        tx.oncomplete=()=>{req.result.close();resolve()};
        tx.onerror=()=>reject(tx.error);
      };
    }),fixture);
    await p.reload();
    const panel=p.locator("#current-item");
    await panel.waitFor();
    await p.evaluate(()=>document.fonts.ready);
    assert.equal(await p.locator(".item-tab").count(),25);
    assert.equal(await p.locator(".ol-list .ol-row").count(),150);
    assert.equal(await p.locator(".rich input").count(),50);
    for(const [width,height] of sizes) {
      const key=colorScheme+"-"+width+"x"+height;
      await p.setViewportSize({width,height});
      await p.waitForFunction(mobile=>!!document.querySelector(".app.mobile")===mobile,width<=760);
      await panel.evaluate(el=>{el.scrollTop=0});
      await p.waitForTimeout(120);
      const issues=await panel.evaluate(el=>{
        const errors=[];
        const drawer=el.closest("aside");
        const rect=e=>e.getBoundingClientRect();
        const footer=drawer.querySelector("footer");
        const title=drawer.querySelector(".who textarea");
        if(title.clientHeight % parseFloat(getComputedStyle(title).lineHeight))errors.push("partial title");
        if(rect(footer).bottom>innerHeight+1 || rect(el).bottom>rect(footer).top+1) errors.push("footer");
        if(el.clientHeight<90) errors.push("viewport "+el.clientHeight);
        for(const node of drawer.querySelectorAll(".path,.item-tabs,#current-item,.who,.rich,.ol-group,footer,.ProseMirror")) {
          if(node.scrollWidth>node.clientWidth+1) errors.push(node.className+" overflow "+(node.scrollWidth-node.clientWidth));
        }
        for(const btn of drawer.querySelectorAll(".path button,footer button,.item-tabs>button")){
          if(rect(btn).left<rect(drawer).left-1 || rect(btn).right>innerWidth+1) errors.push("cut "+btn.ariaLabel);
        }
        const active=drawer.querySelector('[aria-selected="true"][role="tab"]');
        if(active){
          const list=active.closest(".tab-track");
          if(rect(active).left<rect(list).left-1||rect(active).right>rect(list).right+1)errors.push("active tab");
        }
        return errors;
      });
      if(colorScheme==="dark" && [280,640,761].includes(width))await p.locator(".detail").screenshot({path:"dist/test-artifacts/stress-"+width+".png"});
      await panel.locator(".ProseMirror p").first().dblclick();
      const bar=p.locator(".note-tools .ol-toolbar");
      await bar.waitFor();
      if(width<=760)await bar.locator("button[aria-expanded]").click();
      await p.waitForTimeout(60);
      if(!await bar.evaluate(el=>{
        const bounds=el.getBoundingClientRect(), view=el.closest("#current-item").getBoundingClientRect();
        return bounds.top>=view.top-1 && bounds.bottom<=view.bottom+1 && el.scrollWidth<=el.clientWidth+1;
      }))issues.push("toolbar");
      await p.keyboard.press("ArrowRight");
      // Let the editor scroll its caret into view before exercising the scroll container.
      await bar.waitFor({ state: "hidden" });
      await panel.evaluate(el=>{el.scrollTop=el.scrollHeight});
      const last=await p.locator(".ol-row-content").last().boundingBox();
      const bottom=await p.locator(".detail footer").boundingBox();
      if(last.y+last.height>bottom.y+1 || last.y<(await panel.boundingBox()).y-1)issues.push("last row");
      if(issues.length)failures.push([key,issues]);
    }
    await p.locator(".ol-row-content").last().click();
    await p.getByLabel("Nome do item",{exact:true}).filter({visible:true}).waitFor();
    await p.waitForFunction(()=>document.querySelector(".who textarea").value==="Fotografia 150");
    await p.close();
  }
  console.log(JSON.stringify(failures));
  assert.equal(failures.length,0);
  console.log("OK",sizes.length*2,"layouts");
}finally{await browser.close()}
