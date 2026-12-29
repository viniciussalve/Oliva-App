import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { extractFile } from "@electron/asar";
import { getPath7za } from "app-builder-lib/out/toolsets/7zip.js";

const read = (name) => readFileSync(new URL(name, import.meta.url));
const bytes = read("../instalador/Oliva-Setup.exe");
const version = JSON.parse(read("package.json")).version;
const digest = createHash("sha256").update(bytes).digest("hex");
assert.equal(
  read("../instalador/Oliva-Setup.exe.sha256").toString().trim(),
  digest + "  Oliva-Setup.exe",
);
assert.equal(bytes.toString("ascii", 0, 2), "MZ");
const start = bytes.indexOf(Buffer.from("377abcaf271c0004", "hex"));
assert(
  start > 0,
  "Instalador inválido. Confira se o Git LFS baixou o executável.",
);
const end =
  start +
  32 +
  Number(bytes.readBigUInt64LE(start + 12) + bytes.readBigUInt64LE(start + 20));
assert(end <= bytes.length);
const temp = mkdtempSync(join(tmpdir(), "oliva-inspect-"));
try {
  const archive = join(temp, "setup.7z");
  writeFileSync(archive, bytes.subarray(start, end));
  execFileSync(await getPath7za(), [
    "x",
    archive,
    "resources/app.asar",
    "-o" + temp,
    "-y",
  ]);
  const app = join(temp, "resources", "app.asar");
  const pkg = JSON.parse(extractFile(app, "package.json"));
  assert.equal(pkg.name, "oliva");
  assert.equal(
    pkg.version,
    version,
    "A versão do instalador não corresponde a pack/package.json.",
  );
  const normalize = (bytes) =>
    bytes.toString("utf8").replaceAll("\r\n", "\n").trim();
  assert.equal(
    normalize(extractFile(app, "desktop/release-key.cjs")),
    normalize(read("../desktop/release-key.cjs")),
    "O instalador usa outra chave de atualização.",
  );
  console.log("Instalador conferido", version, digest);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
