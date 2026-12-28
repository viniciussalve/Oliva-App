const fs = require("node:fs/promises");
const {createReadStream} = require("node:fs");
const path = require("node:path");
const {createHash} = require("node:crypto");

async function hash(file) {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest("hex");
}

// A host may keep this process running across several desktop upgrades.
async function runtime(bridge, root) {
  const source = path.join(bridge,"node.exe");
  const digest = await hash(source);
  const folder = path.join(root,"OlivaMCP",digest.slice(0,16));
  await fs.mkdir(folder,{recursive:true});
  for (const name of ["LICENSE-node.txt","node.exe"]) {
    try {
      await fs.copyFile(path.join(bridge,name),path.join(folder,name),fs.constants.COPYFILE_EXCL);
    } catch(e) { if(e.code!=="EEXIST") throw e; }
  }
  const exe=path.join(folder,"node.exe");
  if(await hash(exe)!==digest) throw Error("Cópia do Node inválida");
  return exe;
}
module.exports={runtime};
