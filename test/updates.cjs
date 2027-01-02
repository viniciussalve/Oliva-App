const {chromium}=require("playwright-core"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {check,newer,install,cleanup}=require("../desktop/updates.cjs");
const {EventEmitter}=require("node:events");
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"oliva-update-"));
 try {
 const folder=path.resolve(process.argv[2] || "instalador");
 const version=JSON.parse(fs.readFileSync(path.join(folder,"Oliva-update.json"))).version;
 assert(newer("1.10.0","1.9.9"));
 assert(!newer("1.2.0","1.10.0"));
 assert((await check(dir,"1.0.0")).error);
 assert.equal((await check(folder,"1.0.0")).version,version);
 assert(!(await check(folder,version)).version);
 let count=0;
 function fake(file,args){
   assert.deepEqual(args,["/S","--updated","--force-run"]);
   assert(file.startsWith(dir+path.sep));
   count++;
   const child=new EventEmitter();
   child.unref=()=>{};
   process.nextTick(()=>child.emit("spawn"));
   return child;
 }
 await install(folder,"1.0.0",version,dir,fake);
 await cleanup(dir);
 await assert.rejects(install(folder,"1.0.0","9.8.7",dir,fake));
 fs.copyFileSync(path.join(folder,"Oliva-update.json"),path.join(dir,"Oliva-update.json"));
 const file=path.join(dir,"Oliva-Setup.exe");
 fs.writeFileSync(file,"incomplete");
 assert((await check(dir,"1.0.0")).error);
 fs.truncateSync(file,fs.statSync(path.join(folder,"Oliva-Setup.exe")).size);
 await assert.rejects(install(dir,"1.0.0",version,dir,fake));
 fs.writeFileSync(path.join(dir,"Oliva-update.json"),JSON.stringify({...JSON.parse(fs.readFileSync(path.join(folder,"Oliva-update.json"))),version:"9.8.7"}));
 await assert.rejects(install(dir,"1.0.0","9.8.7",dir,fake));
 assert.equal(count,1);
 fs.unlinkSync(file);
 const b=await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {channel:"msedge"});
 try{
 const p=await b.newPage({colorScheme:"dark",viewport:{width:1260,height:800}});
 p.setDefaultTimeout(3500);
 await p.addInitScript(()=>{
   window.olivaDesktop={list:async()=>[],updates:async a=>{
     if(a?.install){window.install=a.install;throw Error()}
     return {current:"1.0.3",version:"1.0.4",source:"GitHub Releases",automatic:true,
       notes:"- Melhorias no editor",url:"https://github.com/viniciussalve/Oliva-App/releases/latest"}
   },onUpdateProgress(cb){window.progress=cb;return ()=>{}},
   subscribe(cb,task){window.task=task;return ()=>{}}}
 });
 await p.goto(require("url").pathToFileURL(path.resolve("dist/index.html")).href);
 const btn=name=>p.getByRole("button",{name,exact:true});
 await btn("Usar exemplos").click();
 const dialog=p.getByRole("dialog",{name:"Atualizações"});
 const update=dialog.getByRole("button",{name:"Reiniciar e atualizar"});
 const badge=btn("Atualizar para Oliva 1.0.4");
 const banner=p.locator(".update-banner");
 await p.setViewportSize({width:320,height:700});
 await p.locator(".mobile .update-banner").waitFor();
 await banner.evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished)));
 assert(await banner.evaluate(el=>{
   const frame=el.getBoundingClientRect();
   return Array.from(el.querySelectorAll("button")).every(button=>{
     const rect=button.getBoundingClientRect();
     return rect.left>=frame.left && rect.right<=frame.right && rect.height>=44;
   });
 }));
 await btn("Design").click();
 await p.getByRole("tab",{name:"Design"}).waitFor();
 assert(!await banner.isVisible());
 await btn("Concluir").click();
 await banner.getByRole("button",{name:"Reiniciar e atualizar"}).click();
 await banner.getByText(/Falha ao atualizar/).waitFor();
 await p.setViewportSize({width:1260,height:800});
 await p.evaluate(()=>window.progress({phase:"downloading",version:"1.0.4",percent:52}));
 await btn("Baixando 52% da atualização").click();
 assert.equal(await dialog.getByRole("progressbar").getAttribute("value"),"52");
 assert(await update.isDisabled());
 await p.evaluate(()=>window.progress({phase:"verifying",version:"1.0.4",percent:100}));
 await dialog.getByText("Verificando assinatura e integridade…").waitFor();
 assert(await update.isDisabled());
 await p.keyboard.press("Escape");
 await p.evaluate(()=>window.progress({phase:"ready",version:"1.0.4"}));
 await btn("Novidades").click();
 await dialog.getByText("Melhorias no editor").waitFor();
 const focused=locator=>locator.evaluate(el=>el===document.activeElement);
 assert(await focused(btn("Fechar atualizações")));
 await p.keyboard.press("Tab");
 assert(await focused(dialog.getByRole("region",{name:"Notas da versão"})));
 await p.keyboard.press("Tab");
 assert(await focused(dialog.getByRole("link",{name:"Ver notas completas no GitHub"})));
 await p.keyboard.press("Tab");
 assert(await focused(update));
 await p.keyboard.press("Escape");
 await dialog.waitFor({state:"detached"});
 assert(await focused(badge));
 await badge.click();
 await update.waitFor();
 await p.waitForTimeout(200);
 await p.locator(".action-menu").screenshot({path:"dist/test-artifacts/update-ui.png"});
 await update.click();
 await p.getByText(/Falha ao atualizar/).waitFor();
 assert.equal(await p.evaluate(()=>window.install),"1.0.4");
 await p.keyboard.press("Escape");
 await p.mouse.click(900,690);
 await btn("Dispensar aviso de atualização").click();
 assert(!await banner.isVisible());
 assert(await badge.isVisible());
 await p.evaluate(()=>window.task({action:"start",mode:"new",name:"test",session:"1"}));
 await p.locator(".ai-busy").waitFor(); await p.waitForTimeout(600);
 await btn("Atualizar para Oliva 1.0.4").click();
 assert(await update.isDisabled());
 console.log("OK updates");
 }finally{await b.close()}
 } finally {fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})

