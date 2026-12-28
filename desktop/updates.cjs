const fs = require("node:fs/promises");
const {createReadStream} = require("node:fs");
const path = require("node:path");
const {createHash,verify} = require("node:crypto");
const publicKey=require("./release-key.cjs");
const payload=({version,sha256,size})=>Buffer.from(JSON.stringify(["oliva-win-x64",version,sha256,size]));
const {spawn}=require("node:child_process");
async function digest(file) {
  const hash=createHash("sha256");
  for await(const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

function newer(candidate, installed) {
  if (![candidate,installed].every(v=>typeof v==="string" && /^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(v))) return false;
  const current=installed.split(".").map(Number);
  const diff=candidate.split(".").map((n,i)=>Number(n)-current[i]).find(n=>n!==0);
  return diff>0;
}
async function manifest(folder) {
  const meta=path.join(folder,"Oliva-update.json");
  if((await fs.stat(meta)).size>4096) throw Error();
  const data=JSON.parse(await fs.readFile(meta,"utf8"));
  const {version,sha256,signature}=data;
  if(!newer(version,"0.0.0") || typeof sha256!=="string" || !/^[a-f0-9]{64}$/.test(sha256)) throw Error();
  if(!verify(null,payload(data),publicKey,Buffer.from(signature,"base64"))) throw Error();
  return data;
}
async function check(folder,current,stage) {
  const file=path.join(folder,"Oliva-Setup.exe");
  try {
    const {version,sha256,size}=await manifest(folder);
    const stat=await fs.lstat(file);
    if(!stat.isFile() || size!==stat.size || size<=0) throw Error();
    if(!newer(version,current)) return {current,folder};
    if(stage) {
      if(version!==stage.expected) throw Error();
      await fs.copyFile(file,stage.file,fs.constants.COPYFILE_EXCL);
    }
    if(await digest(stage?.file || file)!==sha256) throw Error();
    return {current,folder,version};
  } catch(e) {
    return {current,folder,error:e.code==="ENOENT"?"Não encontrei a atualização. Confira se Oliva-update.json e Oliva-Setup.exe estão juntos na pasta.":"Não foi possível validar os arquivos da atualização."};
  }
}
async function install(folder,current,expected,dir,launch=spawn) {
  const work=await fs.mkdtemp(path.join(dir,"upgrade-"));
  const file=path.join(work,"Oliva-Setup.exe");
  try {
    const result=await check(folder,current,{file,expected});
    if(!result.version) throw Error("Versão inválida");
    await new Promise((resolve,reject)=>{
      const child=launch(file,["/S","--updated","--force-run"],{
        cwd:work,detached:true,windowsHide:true,stdio:"ignore"
      });
      child.once("error",reject);
      child.once("spawn",()=>{ child.unref(); resolve() });
    });
  } catch(e) {
    await fs.unlink(file).catch(()=>{});
    await fs.rmdir(work).catch(()=>{});
    throw e;
  }
}
async function cleanup(dir) {
  for(const name of await fs.readdir(dir)){
    if(/^github-download-[a-zA-Z0-9]{6}$/.test(name)) {
      await fs.rm(path.join(dir,name),{recursive:true,force:true});
      continue;
    }
    if(!/^upgrade-[a-zA-Z0-9]{6}$/.test(name)) continue;
    const work=path.join(dir,name);
    if(!(await fs.lstat(work)).isDirectory()) continue;
    await fs.unlink(path.join(work,"Oliva-Setup.exe")).catch(()=>{});
    await fs.rmdir(work).catch(()=>{});
  }
}
module.exports={check,newer,payload,install,cleanup,manifest};
