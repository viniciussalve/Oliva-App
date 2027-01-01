const fs = require("node:fs/promises");
const path = require("node:path");
const { createWriteStream } = require("node:fs");
const { pipeline } = require("node:stream/promises");
const { newer, manifest, check, install } = require("./updates.cjs");
const repo = "viniciussalve/Oliva-App";
const metadata = "Oliva-update.json";
const installer = "Oliva-Setup.exe";

function githubUpdates(dir, current, request = fetch, launch, progress = () => {}) {
  const folder = path.join(dir, "github-update");
  const pending = path.join(folder, "pending");
  const source = "GitHub Releases";
  let last, inFlight, expires = 0;

  async function fetchRelease() {
    const response = await request("https://api.github.com/repos/" + repo + "/releases/latest", {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Oliva/" + current },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error("GitHub " + response.status);
    const release = await response.json();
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
    async function download(name) {
      let lastPercent = 0;
      if (name === installer) progress({ version, percent: 0 });
      const url = "https://github.com/" + repo + "/releases/download/" + tag + "/" + name;
      const asset = await request(url, {signal: AbortSignal.timeout(600000)});
      if (!asset.ok) throw Error("GitHub " + asset.status);
      let remaining = size(name);
      await pipeline(asset.body, async function* (chunks) {
        for await (const chunk of chunks) {
          remaining -= chunk.length;
          if (remaining < 0) throw Error("Arquivo maior que o publicado");
          if (name === installer) {
            const percent = Math.floor(100 * (size(name) - remaining) / size(name));
            if (percent !== lastPercent) {
              lastPercent = percent;
              progress({ version, percent });
            }
          }
          yield chunk;
        }
        if (remaining !== 0) throw Error("Download incompleto");
      }, createWriteStream(path.join(temp, name), {flags:"wx"}));
    }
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
    } catch {
      result = { error: "Não foi possível obter a atualização do GitHub. Tente novamente mais tarde." };
    } finally {
      progress(null);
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
    await install(folder, current, version, dir, launch);
    await fs.rm(pending, {force:true}).catch(() => {});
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
