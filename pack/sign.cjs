// The private release key stays in the publisher's profile, outside the source tree.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const folder = path.join(require("node:os").homedir(),".oliva-publisher");
const key = path.join(folder,"release.pem");
const pub = path.join(__dirname,"../desktop/release-key.cjs");
function init() {
  if(fs.existsSync(pub)) throw Error("Já existe uma chave pública.");
  fs.mkdirSync(folder,{recursive:true,mode:0o700});
  if(!fs.existsSync(key)) {
    const pair=crypto.generateKeyPairSync("ed25519");
    fs.writeFileSync(key,pair.privateKey.export({format:"pem",type:"pkcs8"}),{flag:"wx",mode:0o600});
  }
  const pem=crypto.createPublicKey(fs.readFileSync(key)).export({format:"pem",type:"spki"});
  fs.writeFileSync(pub,"module.exports = "+JSON.stringify(pem)+";\n",{flag:"wx"});
}
if(require.main===module && process.argv.includes("--init")) init();
exports.sign = data=>{
 const signature=crypto.sign(null,data,fs.readFileSync(key));
 if(!crypto.verify(null,data,require(pub),signature)) throw Error("Chave de publicação incompatível.");
 return signature.toString("base64");
};
