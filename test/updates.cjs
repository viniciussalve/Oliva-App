const {chromium}=require("playwright-core"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {check,newer,install,cleanup}=require("../desktop/updates.cjs");
const {EventEmitter}=require("node:events");
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"oliva-update-"));
 const folder=path.resolve(process.argv[2] || "../../outputs");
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
     return {current:"1.0.3",version:"1.0.4",source:"GitHub Releases",automatic:true}
   },subscribe(cb,task){window.task=task;return ()=>{}}}
 });
 await p.goto(require("url").pathToFileURL(path.resolve("dist/index.html")).href);
 const btn=name=>p.getByRole("button",{name,exact:true});
 await btn("Usar exemplos").click();
 const update=p.getByRole("menuitem",{name:"Atualizar agora"});
 await btn("Atualização disponível").click();
 await update.waitFor();
 await p.waitForTimeout(200);
 await p.locator(".action-menu").screenshot({path:"../update-ui.png"});
 await update.click();
 await p.getByText(/Falha ao atualizar/).waitFor();
 assert.equal(await p.evaluate(()=>window.install),"1.0.4");
 await p.keyboard.press("Escape");
 await p.mouse.click(900,690);
 await p.evaluate(()=>window.task({action:"start",mode:"new",name:"test",session:"1"}));
 await p.locator(".ai-busy").waitFor(); await p.waitForTimeout(600);
 await btn("Atualização disponível").click();
 assert(await update.isDisabled());
 console.log("OK updates");
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

