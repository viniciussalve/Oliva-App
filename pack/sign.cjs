// The private release key stays in the publisher's profile, outside the source tree.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const folder = path.join(require("node:os").homedir(), ".oliva-publisher");
const key = path.join(folder, "release.pem");
const pub = path.join(__dirname, "../desktop/release-key.cjs");
function init() {
  if (fs.existsSync(pub)) throw Error("Já existe uma chave pública.");
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(key)) {
    const pair = crypto.generateKeyPairSync("ed25519");
    fs.writeFileSync(
      key,
      pair.privateKey.export({ format: "pem", type: "pkcs8" }),
      { flag: "wx", mode: 0o600 },
    );
  }
  const pem = crypto
    .createPublicKey(fs.readFileSync(key))
    .export({ format: "pem", type: "spki" });
  fs.writeFileSync(pub, "module.exports = " + JSON.stringify(pem) + ";\n", {
    flag: "wx",
  });
}
function signingKey() {
  const pem =
    process.env.OLIVA_RELEASE_KEY ||
    (fs.existsSync(key) && fs.readFileSync(key));
  if (!pem)
    throw Error(
      "Chave ausente. Use o perfil de publicação ou configure OLIVA_RELEASE_KEY.",
    );
  const privateKey = crypto.createPrivateKey(pem);
  const derived = crypto.createPublicKey(privateKey);
  if (
    privateKey.asymmetricKeyType !== "ed25519" ||
    !derived.equals(crypto.createPublicKey(require(pub)))
  )
    throw Error("A chave não corresponde ao Oliva instalado.");
  return privateKey;
}

function signedRelease(
  version,
  bytes,
  privateKey = signingKey(),
  publicKey = require(pub),
) {
  const { payload, newer } = require("../desktop/updates.cjs");
  if (
    !newer(version, "0.0.0") ||
    !bytes.length ||
    bytes.length > 512 * 1024 * 1024
  )
    throw Error("Versão ou tamanho de instalador inválido.");
  const data = {
    version,
    size: bytes.length,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  };
  const signature = crypto.sign(null, payload(data), privateKey);
  if (!crypto.verify(null, payload(data), publicKey, signature))
    throw Error("Chave de publicação incompatível.");
  return { ...data, signature: signature.toString("base64") };
}

module.exports = { signingKey, signedRelease };
if (require.main === module) {
  if (process.argv.includes("--init")) init();
  const key = signingKey();
  console.log("Chave compatível com o Oliva.");
  if (process.argv.includes("--installer")) {
    const dir = path.join(__dirname, "../instalador");
    const bytes = fs.readFileSync(path.join(dir, "Oliva-Setup.exe"));
    const data = signedRelease(require("./package.json").version, bytes, key);
    const checksum = fs
      .readFileSync(path.join(dir, "Oliva-Setup.exe.sha256"), "utf8")
      .trim();
    if (
      checksum !== data.sha256 + "  Oliva-Setup.exe" ||
      bytes.toString("ascii", 0, 2) !== "MZ"
    )
      throw Error("O instalador não corresponde ao SHA-256 da versão.");
    fs.writeFileSync(path.join(dir, "Oliva-update.json"), JSON.stringify(data));
    console.log("Manifesto assinado para o Oliva", data.version);
  }
}
