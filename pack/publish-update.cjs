"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { join } = require("node:path");
const { check, newer } = require("../desktop/updates.cjs");
const { version } = require("./package.json");
const repo = "viniciussalve/Oliva-App";
const tag = "v" + version;
const dir = join(__dirname, "../instalador");
const exe = "Oliva-Setup.exe";
const meta = "Oliva-update.json";
const checksum = exe + ".sha256";
const gh = (...args) => execFileSync("gh", args, { encoding: "utf8" }).trim();
const api = (path) =>
  JSON.parse(
    gh("api", "--hostname", "github.com", "repos/" + repo + "/" + path),
  );

async function publish() {
  const {
    GITHUB_SHA: sha,
    GITHUB_REF: ref,
    GITHUB_REPOSITORY: repository,
  } = process.env;
  assert.equal(repository?.toLowerCase(), repo.toLowerCase());
  assert.equal(ref, "refs/heads/main");
  assert.equal(
    api("git/ref/heads/main").object.sha,
    sha,
    "A main mudou. Inicie outra execução.",
  );
  assert.equal(
    (await check(dir, "0.0.0")).version,
    version,
    "Assinatura ou instalador inválido.",
  );
  const files = new Map([exe, checksum, meta].map(name => [name, join(dir, name)]));
  const sum = (name) => "sha256:" +
    createHash("sha256").update(fs.readFileSync(files.get(name))).digest("hex");
  assert.equal(
    fs.readFileSync(files.get(checksum), "utf8").trim(),
    sum(exe).slice(7) + "  " + exe,
    "Soma SHA-256 incorreta.",
  );
  const matches = (release, name) =>
    release.assets.some(
      (a) =>
        a.name === name && a.state === "uploaded" && a.digest === sum(name),
    );
  const latest = api("releases/latest");
  const target = ["-R", "github.com/" + repo];
  if (latest.tag_name === tag) {
    assert(
      matches(latest, exe),
      "O executável remoto é diferente. Não assinar.",
    );
    if (process.argv.includes("--check")) {
      console.log("Instalador publicado idêntico. Nenhum arquivo enviado.");
      return;
    }
    if (!matches(latest, meta)) {
      assert(
        !latest.immutable && !latest.assets.some((a) => a.name === meta),
        "Manifesto existente ou release imutável.",
      );
      gh("release", "upload", tag, ...target, join(dir, meta));
    }
  } else {
    assert(newer(version, latest.tag_name.slice(1)), "A versão deve avançar.");
    assert.equal(
      api("git/matching-refs/tags/" + tag).some(
        (r) => r.ref === "refs/tags/" + tag,
      ),
      false,
    );
    if (process.argv.includes("--check")) return;
    const kit = "oliva-desktop-kit-" + require("../plugin/oliva/plugin.json").version + ".zip";
    for (const name of [kit, kit + ".sha256"]) {
      files.set(name, join(__dirname, "release", "chatgpt", name));
    }
    assert.equal(
      fs.readFileSync(files.get(kit + ".sha256"), "utf8").trim(),
      sum(kit).slice(7) + "  " + kit,
      "Soma SHA-256 do kit incorreta.",
    );
    gh(
      "release",
      "create",
      tag,
      ...target,
      "--target",
      sha,
      "--latest",
      "--title",
      "Oliva " + version + " para Windows x64",
      "--generate-notes",
      ...files.values(),
    );
  }
  const published = api("releases/latest");
  assert.equal(published.tag_name, tag);
  assert(
    [...files.keys()].every(name => matches(published, name)),
    "Falha na conferência dos anexos publicados.",
  );
  console.log(published.html_url);
}
publish().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
