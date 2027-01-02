import { launchChromium } from "./chromium.mjs";
import assert from 'node:assert/strict'
const b=await launchChromium()
try {
for(const width of [1158,320,623]){
 const p=await b.newPage({viewport:{width,height:689},colorScheme:'dark'})
 p.setDefaultTimeout(3500)
 if(width!==623) await p.addInitScript(()=>{
 const apps=[{name:'Codex',connected:true,id:'1'},{name:'Claude Desktop',connected:false,id:'2'}]
 window.olivaDesktop={subscribe(cb){cb(apps);return ()=>{}},list:async()=>apps}
 })
 await p.goto(new URL('../dist/index.html',import.meta.url).href)
 const btn=name=>p.getByRole('button',{name,exact:true})
 if(width!==623)await btn('Usar exemplos').click()
 await btn('Conectar IA').click()
 await p.waitForTimeout(400)
 const panel=p.locator('.ai-guide')
 await panel.screenshot({path:'dist/test-artifacts/menu-'+width+'.png'})
 if(width!==623)await btn('Revogar').first().click()
 assert(await panel.locator('.details-scroll').evaluate(e=>e.scrollWidth<=e.clientWidth))
 await p.close()
}
}finally{await b.close()}
