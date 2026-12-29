import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  readdirSync,
  mkdtempSync,
} from "node:fs";
import { resolve, dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { Resvg } from "@resvg/resvg-js";
import { writePluginBundle } from "./plugin-files.mjs";
import pngToIco from "png-to-ico";
import { build, Platform, Arch } from "electron-builder";
import { getPath7za } from "app-builder-lib/out/toolsets/7zip.js";
import { extractFile } from "@electron/asar";
import assert from "node:assert/strict";
import {signingKey,signedRelease} from "./sign.cjs";
import { newer } from "../desktop/updates.cjs";

process.chdir(import.meta.dirname);
const pkg = JSON.parse(readFileSync("package.json"));
const releaseMode = process.argv[2] === "--release";
const lock = releaseMode && JSON.parse(readFileSync("package-lock.json"));
if (releaseMode) {
  const [major, minor, patch] = pkg.version.split(".").map(Number);
  const next = process.argv[3] ?? `${major}.${minor}.${patch + 1}`;
  assert(
    process.argv.length <= 4 && newer(next, pkg.version) &&
      next.split(".").every(n => String(Number(n)) === n && Number(n) <= 65535),
    "Informe uma versão maior no formato X.Y.Z ou omita para incrementar a correção.",
  );
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[""].version, pkg.version);
  pkg.version = lock.version = lock.packages[""].version = next;
}
const test = process.argv.includes("--sample");
const prepareOnly = process.argv.includes("--prepare-only");
if (!prepareOnly && (process.platform !== "win32" || process.arch !== "x64")) {
  throw new Error(
    "Use Node.js para Windows x64 para gerar o instalador. Para preparar apenas o app, use --prepare-only.",
  );
}
if (!test && !prepareOnly) signingKey();
const temp = resolve(".build");
mkdirSync(temp, { recursive: true });
const dir = mkdtempSync(join(temp, test ? "sample-" : "app-"));
const app = join(dir, "app");
const bridge = join(dir, "bridge");
for (const folder of [bridge, join(app, "desktop"), join(app, "dist")])
  mkdirSync(folder, { recursive: true });
const icon = join(app, "desktop/oliva.ico");
const svg = readFileSync("oliva.svg", "utf8");
writeFileSync(
  icon,
  await pngToIco(
    [16, 20, 24, 32, 40, 48, 64, 96, 128, 256].map((width) =>
      new Resvg(svg, { fitTo: { mode: "width", value: width } })
        .render()
        .asPng(),
    ),
  ),
);
const { name, version, description, author, main } = pkg;
writeFileSync(
  join(app, "package.json"),
  JSON.stringify({ name, version, description, author, main }),
);
if (test) {
  writeFileSync(join(app, main), 'require("electron").app.quit()');
  writeFileSync(join(app, "desktop/mcp.cjs"), "process.exit(0)");
  writeFileSync(join(app, "dist/index.html"), "<title>Teste</title>");
} else {
  console.log("Compilando a interface do Oliva para o instalador...");
  writePluginBundle(join(app, "desktop/chatgpt-package.json"));
  execFileSync(process.execPath, ["build.mjs", "--outdir", join(app, "dist")], {
    cwd: resolve(".."),
    stdio: "inherit",
    env: { ...process.env, DEBUG_APP: "" },
  });
  for (const file of readdirSync("../desktop").filter((f) =>
    f.endsWith(".cjs"),
  )) {
    execFileSync(process.execPath, ["--check", "../desktop/" + file]);
    copyFileSync("../desktop/" + file, join(app, "desktop", file));
  }
}
if (prepareOnly) {
  console.log("App preparado em", app);
  process.exit(0);
}
copyFileSync(join(app, "desktop/mcp.cjs"), join(bridge, "mcp.cjs"));
copyFileSync(process.execPath, join(bridge, "node.exe"));
copyFileSync(
  process.env.NODE_LICENSE || join(dirname(process.execPath), "LICENSE"),
  join(bridge, "LICENSE-node.txt"),
);
execFileSync(process.execPath, ["node_modules/electron/install.js"], {
  stdio: "inherit",
});
const output = join(dir, "release");
process.env.ELECTRON_BUILDER_COMPRESSION_LEVEL ??= "1";
const appId = test
  ? "com.oliva.sample"
  : readFileSync(join(app, main), "utf8").match(
      /setAppUserModelId\(\s*["']([\w.-]+)["']/,
    )?.[1];
assert(appId, "Defina o ID do aplicativo em main.cjs");
await build({
  targets: Platform.WINDOWS.createTarget(["nsis"], Arch.x64),
  publish: "never",
  config: {
    directories: { app, output },
    appId,
    productName: "Oliva",
    electronDist: resolve("node_modules/electron/dist"),
    electronVersion: pkg.devDependencies.electron,
    npmRebuild: false,
    extraResources: [{ from: bridge, to: "bridge" }],
    win: { icon },
    nsis: {
      oneClick: true,
      perMachine: false,
      installerLanguages: ["pt_BR"],
      artifactName: "Oliva-Setup.exe",
      differentialPackage: false,
      deleteAppDataOnUninstall: false,
      runAfterFinish: true,
    },
  },
});
console.log(output);
// O NSIS incorpora a carga 7z sem recompressão. Confira a cópia final sem rodar o instalador.
const bytes = readFileSync(join(output, "Oliva-Setup.exe"));
const offset = bytes.indexOf(Buffer.from("377abcaf271c0004", "hex"));
assert(offset > 0, "Arquivo 7z ausente no instalador");
const end =
  offset +
  32 +
  Number(
    bytes.readBigUInt64LE(offset + 12) + bytes.readBigUInt64LE(offset + 20),
  );
assert(end <= bytes.length, "Arquivo 7z truncado");
const archive = join(dir, "check.7z");
const check = join(dir, "check");
writeFileSync(archive, bytes.subarray(offset, end));
execFileSync(await getPath7za(), ["x", archive, "-o" + check, "-y"], {
  stdio: "inherit",
});
for (const file of [
  "Oliva.exe",
  "resources/app.asar",
  "resources/bridge/node.exe",
  "resources/bridge/mcp.cjs",
  "resources/bridge/LICENSE-node.txt",
]) {
  const source = file.startsWith("resources/bridge/")
    ? join(dir, file.slice(10))
    : join(output, "win-unpacked", file);
  assert(readFileSync(join(check, file)).equals(readFileSync(source)), file);
}
for (const file of [
  "dist/index.html",
  "package.json",
  ...readdirSync(join(app, "desktop")).map((f) => "desktop/" + f),
]) {
  assert(
    extractFile(join(check, "resources/app.asar"), file).equals(
      readFileSync(join(app, file)),
    ),
    file,
  );
}
console.log("Conteúdo do instalador validado.");
if (!test) {
  const dest = releaseMode ? resolve("../instalador") : resolve(process.argv[2] || "release");
  mkdirSync(dest, { recursive: true });
  const release=signedRelease(version,bytes);
  copyFileSync(join(output, "Oliva-Setup.exe"), join(dest, "Oliva-Setup.exe"));
  writeFileSync(join(dest,"Oliva-Setup.exe.sha256"),release.sha256+"  Oliva-Setup.exe\n");
  if (releaseMode) {
    writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
    writeFileSync("package-lock.json", JSON.stringify(lock, null, 2) + "\n");
  }
  writeFileSync(join(dest,"Oliva-update.json"),JSON.stringify(release));
  console.log("Instalador e atualização do Oliva", version, "gerados em", dest);
  if (releaseMode)
    console.log("Envie pack/package.json, pack/package-lock.json e instalador juntos para a main.");
}
