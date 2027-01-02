const fs = require("node:fs/promises");
const path = require("node:path");
const { createWriteStream } = require("node:fs");
const { pipeline } = require("node:stream/promises");
const { newer, manifest, check, install } = require("./updates.cjs");
const repo = "viniciussalve/Oliva-App";
const metadata = "Oliva-update.json";
const installer = "Oliva-Setup.exe";
const notesFile = "release-notes.json";

function extractNotes(release) {
  const raw = typeof release?.body === "string" ? release.body.trim() : "";
  const notes = raw.length > 2400 ? raw.slice(0, 2400).trimEnd() + "…" : raw;
  const url =
    typeof release?.html_url === "string" &&
    release.html_url.startsWith("https://github.com/")
      ? release.html_url
      : "";
  const publishedAt =
    typeof release?.published_at === "string" ? release.published_at : "";
  return {
    ...(notes && { notes }),
    ...(url && { url }),
    ...(publishedAt && { publishedAt }),
  };
}

function githubUpdates(dir, current, request = fetch, launch, onProgress) {
  const folder = path.join(dir, "github-update");
  const pending = path.join(folder, "pending");
  const source = "GitHub Releases";
  let last,
    inFlight,
    expires = 0;
  let state = { phase: "idle", current, source };

  function report(next) {
    state = { current, source, ...next };
    try {
      onProgress?.(state);
    } catch {}
  }

  async function readCachedNotes(targetDir, version) {
    try {
      const saved = JSON.parse(
        await fs.readFile(path.join(targetDir, notesFile), "utf8"),
      );
      if (saved?.version !== version) return {};
      return {
        ...(typeof saved.notes === "string" && saved.notes && { notes: saved.notes }),
        ...(typeof saved.url === "string" && saved.url && { url: saved.url }),
        ...(typeof saved.publishedAt === "string" &&
          saved.publishedAt && { publishedAt: saved.publishedAt }),
      };
    } catch {
      return {};
    }
  }

  async function fetchRelease() {
    report({ phase: "checking" });
    const response = await request(
      "https://api.github.com/repos/" + repo + "/releases/latest",
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Oliva/" + current,
        },
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!response.ok) throw Error("GitHub " + response.status);
    const release = await response.json();
    const tag = release.tag_name;
    const version = tag?.slice(1);
    if (
      release.draft ||
      release.prerelease ||
      !tag?.startsWith("v") ||
      !newer(version, "0.0.0")
    )
      return { error: "A versão publicada no GitHub é inválida." };
    if (!newer(version, current)) {
      await fs.rm(folder, { recursive: true, force: true });
      return {};
    }
    const size = (name) => release.assets.find((a) => a.name === name)?.size;
    if (
      !(
        size(metadata) > 0 &&
        size(metadata) <= 4096 &&
        size(installer) > 0 &&
        size(installer) <= 512 * 1024 * 1024
      )
    )
      return {
        error: "A release precisa do instalador e do manifesto assinado.",
      };
    const info = extractNotes(release);
    const cached = await check(folder, current);
    if (cached.version === version) {
      const automatic =
        (await fs.readFile(pending, "utf8").catch(() => "")) === version;
      const savedInfo = {
        ...(await readCachedNotes(folder, version)),
        ...info,
      };
      if (savedInfo.notes || savedInfo.url) {
        await fs
          .writeFile(
            path.join(folder, notesFile),
            JSON.stringify({ version, ...savedInfo }),
          )
          .catch(() => {});
      }
      return { ...cached, ...savedInfo, automatic };
    }

    const temp = await fs.mkdtemp(path.join(dir, "github-download-"));
    async function download(name, trackProgress = false) {
      const url =
        "https://github.com/" + repo + "/releases/download/" + tag + "/" + name;
      const asset = await request(url, { signal: AbortSignal.timeout(600000) });
      if (!asset.ok) throw Error("GitHub " + asset.status);
      const total = size(name);
      let remaining = total;
      let received = 0;
      let lastEmit = 0;
      let lastPercent = -1;
      if (trackProgress) {
        report({
          phase: "downloading",
          version,
          received: 0,
          total,
          percent: 0,
          ...info,
        });
      }
      await pipeline(
        asset.body,
        async function* (chunks) {
          for await (const chunk of chunks) {
            remaining -= chunk.length;
            received += chunk.length;
            if (remaining < 0) throw Error("Arquivo maior que o publicado");
            if (trackProgress) {
              const percent = Math.min(
                100,
                Math.floor((received / total) * 100),
              );
              const now = Date.now();
              if (
                percent !== lastPercent &&
                (now - lastEmit >= 120 || remaining === 0)
              ) {
                lastEmit = now;
                lastPercent = percent;
                report({
                  phase: "downloading",
                  version,
                  received,
                  total,
                  percent,
                  ...info,
                });
              }
            }
            yield chunk;
          }
          if (remaining !== 0) throw Error("Download incompleto");
        },
        createWriteStream(path.join(temp, name), { flags: "wx" }),
      );
    }
    const invalid = {
      error: "Não foi possível validar os arquivos da atualização.",
    };
    try {
      await download(metadata, false);
      const data = await manifest(temp).catch(() => null);
      if (data?.version !== version || data.size !== size(installer))
        return invalid;
      await download(installer, true);
      report({
        phase: "verifying",
        version,
        received: size(installer),
        total: size(installer),
        percent: 100,
        ...info,
      });
      if ((await check(temp, current)).version !== version) return invalid;
      await fs.writeFile(path.join(temp, "pending"), version);
      if (info.notes || info.url) {
        await fs.writeFile(
          path.join(temp, notesFile),
          JSON.stringify({ version, ...info }),
        );
      }
      await fs.rm(folder, { recursive: true, force: true });
      await fs.rename(temp, folder);
      return { folder, version, automatic: true, ...info };
    } finally {
      await fs.rm(temp, { recursive: true, force: true }).catch(() => {});
    }
  }

  async function refreshRelease() {
    let result;
    try {
      result = await fetchRelease();
    } catch {
      result = {
        error:
          "Não foi possível obter a atualização do GitHub. Tente novamente mais tarde.",
      };
    }
    expires = Date.now() + (result.error ? 5 : 60) * 60000;
    last = { current, source, ...result };
    if (result.version) {
      report({ phase: "ready", ...result });
    } else if (result.error) {
      report({ phase: "error", error: result.error });
    } else {
      report({ phase: "idle" });
    }
    return last;
  }

  async function refresh(force = false) {
    if (!force && Date.now() < expires) return last;
    inFlight ??= refreshRelease().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  async function apply(version) {
    await install(folder, current, version, dir, launch);
    await fs.rm(pending, { force: true }).catch(() => {});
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
  return { refresh, apply, resume, status: () => state };
}
module.exports = { githubUpdates };
