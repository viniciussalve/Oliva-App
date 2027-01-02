const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { EventEmitter } = require("node:events");

test("GitHub Releases → cache → reinício com instalador verificado", async (t) => {
  const dir = await fs.mkdtemp(
    path.join(require("node:os").tmpdir(), "oliva-gh-"),
  );
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const keys = crypto.generateKeyPairSync("ed25519");
  const pem = keys.publicKey.export({ type: "spki", format: "pem" });
  await fs.writeFile(
    path.join(dir, "release-key.cjs"),
    "module.exports=" + JSON.stringify(pem),
  );
  for (const name of ["updates.cjs", "github-updates.cjs"])
    await fs.copyFile(
      path.resolve(__dirname, "../desktop", name),
      path.join(dir, name),
    );
  const { payload } = require(path.join(dir, "updates.cjs"));
  const { signedRelease } = require("../pack/sign.cjs");
  const { githubUpdates } = require(path.join(dir, "github-updates.cjs"));
  const version = "1.0.25";
  const exe = "signed sample";
  const data = signedRelease(version, Buffer.from(exe), keys.privateKey, pem);
  assert(
    crypto.verify(
      null,
      payload(data),
      pem,
      Buffer.from(data.signature, "base64"),
    ),
  );
  assert.throws(() =>
    signedRelease(
      version,
      Buffer.from(exe),
      crypto.generateKeyPairSync("ed25519").privateKey,
      pem,
    ),
  );
  assert.throws(() =>
    signedRelease("v1", Buffer.from(exe), keys.privateKey, pem),
  );
  const files = {
    "Oliva-update.json": JSON.stringify(data),
    "Oliva-Setup.exe": exe,
  };
  const release = {
    tag_name: "v" + version,
    body: "## Novidades\n- Animações com mola\n- Setup em 1 clique no Cursor",
    html_url: "https://github.com/viniciussalve/Oliva-App/releases/tag/v" + version,
    assets: Object.entries(files).map(([name, body]) => ({
      name,
      size: body.length,
    })),
  };
  let downloads = 0,
    launches = 0;
  async function request(url, opts) {
    assert.equal(opts.headers?.Authorization, undefined);
    if (
      url ===
      "https://api.github.com/repos/viniciussalve/Oliva-App/releases/latest"
    )
      return Response.json(release);
    const name = url.split("/").at(-1);
    assert.equal(
      url,
      "https://github.com/viniciussalve/Oliva-App/releases/download/v" +
        version +
        "/" +
        name,
    );
    if (name.endsWith(".exe")) downloads++;
    return new Response(files[name]);
  }
  function launch() {
    launches++;
    const child = new EventEmitter();
    child.unref = () => {};
    process.nextTick(() => child.emit("spawn"));
    return child;
  }
  const events = [];
  const client = (track = false) =>
    githubUpdates(
      dir,
      "1.0.24",
      request,
      launch,
      track ? (p) => events.push(p) : undefined,
    );
  assert.equal(
    (await githubUpdates(dir, version, request).refresh()).version,
    undefined,
  );
  const offline = githubUpdates(
    dir,
    "1.0.24",
    async () => new Response("", { status: 503 }),
  );
  assert.ok((await offline.refresh()).error);
  release.prerelease = true;
  assert.ok((await client().refresh()).error);
  release.prerelease = false;
  const metadata = release.assets.shift();
  assert.ok((await client().refresh()).error);
  assert.equal(downloads, 0);
  release.assets.unshift(metadata);
  files["Oliva-update.json"] = JSON.stringify({ ...data, version: "1.0.26" });
  assert.ok((await client().refresh()).error);
  assert.equal(downloads, 0);
  files["Oliva-update.json"] = JSON.stringify(data);
  files["Oliva-Setup.exe"] = exe.toUpperCase();
  assert.ok((await client().refresh()).error);
  assert.equal(await client().resume(), false);
  files["Oliva-Setup.exe"] = exe;
  const ready = await client(true).refresh();
  assert.equal(ready.version, version);
  assert.match(ready.notes, /Animações com mola/);
  assert.equal(ready.url, release.html_url);
  assert(events.some((e) => e.phase === "checking"));
  assert(events.some((e) => e.phase === "downloading" && e.percent === 100));
  assert(events.some((e) => e.phase === "verifying"));
  assert(events.some((e) => e.phase === "ready" && e.version === version));
  // Cached release preserves release notes even if subsequent metadata lacks body
  const originalBody = release.body;
  release.body = "";
  const cachedReady = await client().refresh();
  assert.equal(cachedReady.version, version);
  assert.match(cachedReady.notes, /Animações com mola/);
  release.body = originalBody;
  await fs.writeFile(
    path.join(ready.folder, "Oliva-Setup.exe"),
    exe.toUpperCase(),
  );
  assert.equal(await client().resume(), false);
  assert.equal(launches, 0);
  assert.equal((await client().refresh()).version, version);
  const blocked = githubUpdates(dir, "1.0.24", request, () => {
    const child = new EventEmitter();
    process.nextTick(() => child.emit("error", Error("Windows busy")));
    return child;
  });
  assert.equal(await blocked.resume(), false);
  assert.equal((await client().refresh()).automatic, true);
  assert.equal(await client().resume(), true);
  assert.equal(await client().resume(), false);
  assert.equal(launches, 1);
  await assert.rejects(fs.access(path.join(dir, "updates-folder.txt")));
});
