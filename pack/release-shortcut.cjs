"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = process.argv[3]
  ? path.resolve(process.argv[3])
  : path.resolve(__dirname, "..");
const app = "Oliva - Preparar próxima versão";
const ps = (script, env) =>
  execFileSync(
    path.join(
      process.env.SystemRoot,
      "System32/WindowsPowerShell/v1.0/powershell.exe",
    ),
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "$ErrorActionPreference='Stop'; " + script,
    ],
    { env: { ...process.env, OLIVA_TITLE: app, ...env }, encoding: "utf8" },
  ).trim();

function install() {
  ps(
    `
    $desktop = [Environment]::GetFolderPath('DesktopDirectory')
    $file = Join-Path $desktop ($env:OLIVA_TITLE + '.lnk')
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut($file)
    if ((Test-Path -LiteralPath $file) -and $link.Arguments -ne $env:OLIVA_ARGS) {
      throw 'Ja existe um atalho de outra pasta com esse nome.'
    }
    $link.TargetPath = $env:OLIVA_NODE
    $link.WorkingDirectory = $env:OLIVA_ROOT
    $link.Arguments = $env:OLIVA_ARGS
    $link.IconLocation = (Join-Path $env:OLIVA_ROOT 'pack/oliva.ico') + ',0'
    $link.Description = 'Gerar e assinar o instalador do Oliva sem publicar'
    $link.Save()
  `,
    {
      OLIVA_ROOT: root,
      OLIVA_NODE: process.execPath,
      OLIVA_ARGS: '"' + __filename + '" --prepare "' + root + '"',
    },
  );
  console.log("Atalho criado na área de trabalho:", app);
}

function dialog(message, buttons = 16) {
  return ps(
    "(New-Object -ComObject WScript.Shell).Popup($env:OLIVA_MESSAGE,0,$env:OLIVA_TITLE," +
      buttons +
      ")",
    { OLIVA_MESSAGE: message },
  );
}

async function prepare() {
  process.chdir(root);
  const version = JSON.parse(fs.readFileSync("pack/package.json")).version;
  const [major, minor, patch] = version.split(".").map(Number);
  const next = [major, minor, patch + 1].join(".");
  const git = (...args) =>
    execFileSync("git", args, { encoding: "utf8" }).trim();
  const pending = git(
    "status",
    "--porcelain",
    "--",
    "pack/package.json",
    "pack/package-lock.json",
    "instalador",
  );
  if (pending) {
    dialog(
      "Há alterações nos arquivos de versão ou no instalador. Confira antes de preparar outra versão.",
      48,
    );
    return;
  }
  const branch =
    git("branch", "--show-current") || git("rev-parse", "--short", "HEAD");
  if (
    dialog(
      `Preparar o Oliva ${next} a partir da versão ${version}?\n\n${root}\nBranch: ${branch}\n\nO instalador e o manifesto serão gerados localmente. Nenhum arquivo será publicado.`,
      292,
    ) !== "6"
  )
    return;
  git("lfs", "version");
  if (
    !fs.existsSync(
      process.env.NODE_LICENSE ||
        path.join(path.dirname(process.execPath), "LICENSE"),
    )
  )
    throw Error("Indique a licença do Node.js na variável NODE_LICENSE.");
  if (
    !fs.existsSync("node_modules/esbuild") ||
    !fs.existsSync("pack/node_modules/electron-builder")
  )
    throw Error(
      "Instale as dependências na raiz do projeto com npm ci e npm ci --prefix pack.",
    );
  if (
    JSON.parse(fs.readFileSync("package.json")).scripts["release:prepare"] !==
    "node pack/build.mjs --release"
  )
    throw Error(
      "Atualize esta cópia do Oliva para a versão da main que inclui release:prepare.",
    );
  execFileSync(process.execPath, ["pack/build.mjs", "--release", next], {
    stdio: "inherit",
  });
  const result = await require(path.join(root, "desktop/updates.cjs")).check(
    "instalador",
    version,
  );
  if (result.version !== next)
    throw Error("Falha ao conferir o instalador e a assinatura.");
  dialog(
    `Oliva ${next} pronto. A assinatura e o instalador foram verificados.\n\nEnvie os arquivos de versão e a pasta instalador juntos para a main quando quiser publicar.`,
    64,
  );
  ps("Start-Process -FilePath $env:OLIVA_FOLDER", {
    OLIVA_FOLDER: path.join(root, "instalador"),
  });
}

async function main() {
  if (process.argv[2] === "--install") return install();
  process.title = app;
  const lock = path.join(root, "pack/.build/prepare.lock");
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  try {
    fs.mkdirSync(lock);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    dialog(
      "Já existe uma preparação em andamento. Se foi interrompida, remova a pasta pack/.build/prepare.lock.",
      48,
    );
    return;
  }
  try {
    await prepare();
  } finally {
    fs.rmdirSync(lock);
  }
}

if (process.platform !== "win32") throw Error("Execute no Windows.");
main().catch((error) => {
  console.error(error.message);
  if (process.argv[2] !== "--install")
    dialog("Não foi possível preparar a versão.\n\n" + error.message);
  process.exitCode = 1;
});
