"use strict";
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const crypto = require("node:crypto");
const {
  lines,
  pipe,
  proof,
  hash,
  check,
  uuid,
  secretPattern,
} = require("./mcp.cjs");

function createBroker({ dir, request, changed = () => {}, httpPort = 0 }) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "oliva-clients.json");
  let data = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : { endpoint: crypto.randomUUID(), clients: [] };
  function save(clients) {
    const next = { endpoint: data.endpoint, clients };
    if (clients.some((c) => c.http)) next.httpPort = web.port();
    fs.writeFileSync(file + ".tmp", JSON.stringify(next), {
      mode: 0o600,
      flush: true,
    });
    fs.renameSync(file + ".tmp", file);
    data = next;
  }
  const connections = new Map();
  const web = require("./mcp-http.cjs").createHttpServer({
    request,
    changed,
    clients: () => data.clients.filter((c) => c.http),
  });
  let httpError = null;
  async function openHttp(preferredPort) {
    try {
      await web.open(preferredPort ?? httpPort);
      httpError = null;
    } catch (error) {
      if (
        preferredPort &&
        (error?.code === "EADDRINUSE" || error?.code === "EACCES")
      ) {
        await web.open(0);
        httpError = null;
        if (data.clients.some((c) => c.http)) save(data.clients);
      } else {
        httpError = error?.code || "ERROR";
        throw error;
      }
    }
  }
  const httpReady = data.clients.some((c) => c.http)
    ? openHttp(data.httpPort).then(changed, changed)
    : Promise.resolve();
  function list() {
    const online = new Set([...connections.values()].map((s) => s?.clientId));
    return data.clients.map(({ id, name, codex, cursor, http, chatgpt }) => ({
      id,
      name,
      ...(codex && { codex: true }),
      ...(cursor && { cursor: true }),
      ...(chatgpt && { chatgpt: true }),
      ...(http && { http: true, url: web.url(), recent: web.recent(id) }),
      connected: online.has(id),
    }));
  }
  function prepare(name) {
    if (typeof name !== "string" || !name.trim() || name.length > 100)
      throw Error("Informe um nome de até 100 caracteres.");
    const id = crypto.randomUUID();
    const secret = crypto.randomBytes(32).toString("base64url");
    const grant = { id, token: [data.endpoint, id, secret].join(".") };
    function commit({ codex, cursor, http, chatgpt } = {}) {
      save([
        ...data.clients,
        {
          id,
          name: name.trim(),
          digest: hash(secret),
          codex,
          cursor,
          http,
          chatgpt,
        },
      ]);
      changed();
      return grant;
    }
    return { ...grant, commit };
  }
  const create = (name) => prepare(name).commit();
  async function createHttp(name) {
    const grant = prepare(name);
    await httpReady;
    await openHttp(data.httpPort ?? httpPort);
    try {
      const { id, token } = grant.commit({ http: true });
      return {
        id,
        url: web.url(),
        token: token.slice(data.endpoint.length + 1),
      };
    } finally {
      if (!data.clients.some((c) => c.http)) web.stop();
    }
  }
  function drop(socket) {
    const identity = connections.get(socket);
    connections.delete(socket);
    socket.destroy();
    if (identity) {
      try {
        Promise.resolve(request({ ...identity, action: "disconnect" })).catch(
          () => {},
        );
      } catch {}
      changed();
    }
  }
  function revoke(id) {
    const client = data.clients.find((c) => c.id === id);
    if (!client) return;
    save(data.clients.filter((client) => client.id !== id));
    if (client.http) {
      web.revoke(id);
      if (!data.clients.some((c) => c.http)) web.stop();
    }
    for (const [socket, identity] of connections) {
      if (identity?.clientId === id) drop(socket);
    }
    changed();
    return { codex: client.codex, cursor: client.cursor, chatgpt: client.chatgpt };
  }
  async function serve(socket) {
    connections.set(socket, null);
    socket.on("error", () => drop(socket));
    socket.once("close", () => drop(socket));
    socket.once("end", () => drop(socket));
    socket.setTimeout(5000, () => drop(socket));
    const send = (msg) => {
      if (socket.destroyed) return;
      const line = JSON.stringify(msg);
      socket.write(
        line.length > 2 ** 24
          ? '{"error":"Coluna grande demais."}\n'
          : line + "\n",
      );
    };
    let client, identity;
    for await (const line of lines(socket)) {
      if (socket.destroyed) return;
      const msg = JSON.parse(line);
      if (!client) {
        if (!uuid.test(msg.clientId) || !secretPattern.test(msg.nonce)) return;
        client = data.clients.find((c) => !c.http && c.id === msg.clientId);
        if (!client) return;
        send({ proof: proof(client.digest, msg.nonce) });
        continue;
      }
      if (!identity) {
        if (
          !data.clients.includes(client) ||
          typeof msg.secret !== "string" ||
          !secretPattern.test(msg.secret) ||
          !crypto.timingSafeEqual(
            Buffer.from(hash(msg.secret)),
            Buffer.from(client.digest),
          )
        )
          return;
        identity = {
          clientId: client.id,
          name: client.name,
          session: crypto.randomUUID(),
        };
        connections.set(socket, identity);
        socket.setTimeout(0);
        send({ ready: true });
        changed();
        continue;
      }
      let timer;
      try {
        const args = check(msg.action, msg.args);
        const timeout = new Promise((_, reject) => {
          timer = setTimeout(() => {
            drop(socket);
            reject(Error("Tempo excedido."));
          }, 15000);
        });
        const value = await Promise.race([
          timeout,
          request({ ...identity, action: msg.action, ...args }),
        ]);
        send({ value: value ?? {} });
      } catch (error) {
        send({ error: error?.message || "O Oliva recusou a solicitação." });
      } finally {
        clearTimeout(timer);
      }
    }
  }
  const server = net.createServer((socket) => {
    serve(socket)
      .catch(() => {})
      .finally(() => drop(socket));
  });
  server.maxConnections = 64;
  server.on("error", (error) => console.error("Oliva IPC:", error.code));
  server.listen(pipe(data.endpoint));
  function close() {
    web.stop();
    for (const socket of connections.keys()) drop(socket);
    return new Promise((resolve) => server.close(() => resolve()));
  }
  function diagnose() {
    const items = list();
    return {
      pipeReady: !!server.listening,
      httpUrl: web.url(),
      httpError,
      clients: items,
      connectedCount: items.filter((c) => c.connected || c.recent).length,
    };
  }
  return {
    list,
    create,
    prepare,
    revoke,
    close,
    createHttp,
    httpReady,
    httpUrl: web.url,
    diagnose,
  };
}
module.exports = { createBroker };
