const fs = require("node:fs/promises");
const path = require("node:path");
const execFile = require("node:util").promisify(require("node:child_process").execFile);
const { newer, manifest, check, install } = require("./updates.cjs");
const repo = "viniciussalve/Oliva-App";
const metadata = "Oliva-update.json";
const installer = "Oliva-Setup.exe";

async function github(args) {
  const bin = process.platform === "win32"
    ? path.join(process.env.ProgramFiles, "GitHub CLI", "gh.exe") : "gh";
  const { stdout } = await execFile(bin, args, {
    windowsHide: true,
    cwd: require("node:os").homedir(),
    timeout: args[0] === "api" ? 20000 : 600000,
    env: { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1" },
  });
  return stdout;
}

function githubUpdates(dir, current, run = github, launch) {
  const folder = path.join(dir, "github-update");
  const pending = path.join(folder, "pending");
  const source = "GitHub Releases";
  let last, inFlight, expires = 0;

  async function fetchRelease() {
    const release = JSON.parse(await run(["api", "--hostname", "github.com", "repos/" + repo + "/releases/latest"]));
    const tag = release.tag_name;
    const version = tag?.slice(1);
    if (release.draft || release.prerelease || !tag?.startsWith("v") || !newer(version, "0.0.0"))
      return { error: "A versão publicada no GitHub é inválida." };
    if (!newer(version, current)) {
      await fs.rm(folder, {recursive:true, force:true});
      return {};
    }
    const size = name => release.assets.find(a => a.name === name)?.size;
    if (!(size(metadata) > 0 && size(metadata) <= 4096 && size(installer) > 0 && size(installer) <= 512 * 1024 * 1024))
      return { error: "A release precisa do instalador e do manifesto assinado." };
    const cached = await check(folder, current);
    if (cached.version === version) {
      const automatic = await fs.readFile(pending, "utf8").catch(() => "") === version;
      return { ...cached, automatic };
    }

    const temp = await fs.mkdtemp(path.join(dir, "github-download-"));
    const download = name => run(["release", "download", tag, "--repo", "github.com/" + repo,
      "--pattern", name, "--output", path.join(temp, name)]);
    const invalid = { error: "Não foi possível validar os arquivos da atualização." };
    try {
      await download(metadata);
      const data = await manifest(temp).catch(() => null);
      if (data?.version !== version || data.size !== size(installer)) return invalid;
      await download(installer);
      if ((await check(temp, current)).version !== version) return invalid;
      await fs.writeFile(path.join(temp, "pending"), version);
      await fs.rm(folder, {recursive:true, force:true});
      await fs.rename(temp, folder);
      return { folder, version, automatic: true };
    } finally {
      await fs.rm(temp, {recursive:true, force:true}).catch(() => {});
    }
  }

  async function refreshRelease() {
    let result;
    try {
      result = await fetchRelease();
    } catch (e) {
      result = { error: e.code === "ENOENT" ? "Instale o GitHub CLI para receber atualizações."
        : "Confira a conexão e o acesso ao repositório com gh auth login." };
    }
    expires = Date.now() + (result.error ? 5 : 60) * 60000;
    last = { current, source, ...result };
    return last;
  }

  async function refresh(force = false) {
    if (!force && Date.now() < expires) return last;
    inFlight ??= refreshRelease().finally(() => { inFlight = null });
    return inFlight;
  }

  async function apply(version) {
    await fs.rm(pending, {force:true});
    await install(folder, current, version, dir, launch);
  }

  async function resume() {
    try {
      const version = await fs.readFile(pending, "utf8");
      await apply(version);
      return true;
    } catch {
      return false;
    }
  }
  return { refresh, apply, resume };
}
module.exports = { githubUpdates };
