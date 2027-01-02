"use strict";
const http = require("node:http");
const crypto = require("node:crypto");
const {
  createProtocol,
  modernVersion,
  legacyVersions,
  check,
  hash,
  uuid,
  secretPattern,
} = require("./mcp.cjs");

const host = "127.0.0.1";
const limit = 2 ** 21;
const maxLegacySessionsPerClient = 8;
const legacy = legacyVersions.filter((v) => v !== "2024-11-05");

function createHttpServer({ request, changed, clients }) {
  let server, opening, port;
  const sessions = new Map();
  const activity = new Map();
  const url = () =>
    server?.listening ? "http://" + host + ":" + port + "/mcp" : null;
  function authenticate(header) {
    const [scheme, value, extra] = (header || "").split(" ");
    if (scheme.toLowerCase() !== "bearer" || !value || extra !== undefined)
      return;
    const [id, secret, ...rest] = value.split(".");
    if (!uuid.test(id) || !secret || !secretPattern.test(secret) || rest.length)
      return;
    const client = clients().find((c) => c.id === id);
    if (
      client &&
      crypto.timingSafeEqual(
        Buffer.from(client.digest),
        Buffer.from(hash(secret)),
      )
    )
      return client;
  }

  function session(client, key, version) {
    let identity;
    const responses = new Set();
    function disconnect() {
      if (!identity) return;
      const old = identity;
      identity = null;
      Promise.resolve(request({ ...old, action: "disconnect" })).catch(
        () => {},
      );
    }
    const protocol = createProtocol({
      http: true,
      connect: async () => {},
      current: () => identity,
      disconnect,
      async invoke(action, args, pending) {
        const input = check(action, args);
        if (pending.cancelled || !clients().includes(client))
          throw Error("Acesso encerrado.");
        identity ??= {
          clientId: client.id,
          name: client.name,
          session: crypto.randomUUID(),
        };
        pending.sent = true;
        return request({ ...identity, action, ...input });
      },
    });
    const entry = {
      client,
      version,
      responses,
      protocol,
      close() {
        sessions.delete(key);
        for (const res of responses) res.destroy();
        protocol.close();
      },
    };
    sessions.set(key, entry);
    return entry;
  }

  async function serve(req, res) {
    const h = req.headers;
    res.setHeader("Cache-Control", "no-store");
    const finish = (status, body) => {
      if (res.destroyed || res.writableEnded) return;
      res.statusCode = status;
      if (body) res.setHeader("Content-Type", "application/json");
      res.end(body && JSON.stringify(body));
    };
    const allowedHost =
      h.host === host + ":" + port || h.host === "localhost:" + port;
    const allowedOrigin =
      h.origin === undefined ||
      h.origin === "http://" + host + ":" + port ||
      h.origin === "http://localhost:" + port;
    if (!allowedHost || !allowedOrigin) return finish(403);
    if (req.url !== "/mcp") return finish(404);
    const client = authenticate(h.authorization);
    if (!client) {
      res.setHeader("WWW-Authenticate", 'Bearer realm="Oliva"');
      return finish(401);
    }
    const sid = h["mcp-session-id"];
    const legacyKey = (sessionId) => client.id + ":legacy:" + sessionId;
    const old = sid !== undefined ? sessions.get(legacyKey(sid)) : undefined;
    if (sid !== undefined && !old) return finish(404);
    if (req.method === "DELETE" && sid) {
      old.close();
      return finish(204);
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST, DELETE");
      return finish(405);
    }
    if (
      h["content-type"]?.split(";")[0].trim().toLowerCase() !==
      "application/json"
    )
      return finish(415);
    if (Number(h["content-length"]) > limit) return finish(413);
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) return finish(413);
      chunks.push(chunk);
    }
    if (!clients().includes(client)) return finish(401);
    if (sid && sessions.get(legacyKey(sid)) !== old) return finish(404);
    const raw = Buffer.concat(chunks).toString("utf8");
    let msg;
    const error = (code, message) =>
      finish(400, {
        jsonrpc: "2.0",
        id: msg?.id ?? null,
        error: { code, message },
      });
    try {
      msg = JSON.parse(raw);
    } catch {
      return error(-32700, "Parse error");
    }
    if (msg?.jsonrpc !== "2.0" || typeof msg.method !== "string")
      return error(-32600, "Invalid request");
    const { method, params, id } = msg;
    const init = method === "initialize";
    const version = h["mcp-protocol-version"];
    const declared = params?._meta?.["io.modelcontextprotocol/protocolVersion"];
    let negotiatedVersion = legacy[0];
    if (init) {
      if (
        sid ||
        id === undefined ||
        typeof params?.protocolVersion !== "string"
      )
        return error(-32602, "Invalid params");
      negotiatedVersion = legacy.includes(params.protocolVersion)
        ? params.protocolVersion
        : legacy[0];
    } else if (sid) {
      if (declared !== undefined || (version && version !== old.version))
        return error(-32020, "Header mismatch");
    } else {
      if (legacy.includes(version)) return finish(400);
      const name =
        method === "tools/call"
          ? params?.name
          : method === "resources/read"
            ? params?.uri
            : method === "prompts/get"
              ? params?.name
              : undefined;
      if (
        !version ||
        version !== declared ||
        h["mcp-method"] !== method ||
        h["mcp-name"] !== name ||
        Object.keys(h).some((k) => k.startsWith("mcp-param-"))
      )
        return error(-32020, "Header mismatch");
      if (version !== modernVersion)
        return finish(400, {
          jsonrpc: "2.0",
          id: id ?? null,
          error: {
            code: -32022,
            message: "Unsupported protocol version",
            data: { requested: version, supported: [modernVersion, ...legacy] },
          },
        });
    }
    if (id === undefined)
      return method.startsWith("notifications/")
        ? finish(202)
        : error(-32600, "Invalid request");
    if (typeof id !== "string" && !Number.isSafeInteger(id))
      return error(-32600, "Invalid request");
    if (res.destroyed) return;
    let entry;
    if (init) {
      const clientLegacy = [...sessions.entries()].filter(([k]) =>
        k.startsWith(client.id + ":legacy:"),
      );
      while (clientLegacy.length >= maxLegacySessionsPerClient) {
        const [, oldest] = clientLegacy.shift();
        oldest.close();
      }
      const newSid = crypto.randomUUID();
      entry = session(client, legacyKey(newSid), negotiatedVersion);
      entry.id = newSid;
      res.setHeader("Mcp-Session-Id", newSid);
    } else if (sid) {
      entry = old;
    } else {
      const key = client.id + ":modern";
      entry = sessions.get(key) || session(client, key, modernVersion);
    }
    const payload =
      init && params.protocolVersion !== negotiatedVersion
        ? JSON.stringify({
            ...msg,
            params: { ...params, protocolVersion: negotiatedVersion },
          })
        : raw;
    entry.responses.add(res);
    const cancel = entry.protocol.handle(payload, (reply) => {
      entry.responses.delete(res);
      if (!clients().includes(client)) return finish(401);
      if (reply.result?.supportedVersions)
        reply.result.supportedVersions = [modernVersion, ...legacy];
      const status =
        reply.error?.code === -32601 ? 404 : reply.error ? 400 : 200;
      finish(status, { jsonrpc: "2.0", ...reply });
    });
    res.once("close", () => {
      entry.responses.delete(res);
      if (!res.writableEnded) cancel?.();
    });
    const first = !activity.has(client.id);
    clearTimeout(activity.get(client.id));
    activity.set(
      client.id,
      setTimeout(() => {
        activity.delete(client.id);
        changed();
      }, 60000).unref(),
    );
    if (first) changed();
  }

  function open(number) {
    if (!Number.isInteger(number) || number < 0 || number > 65535)
      return Promise.reject(Error("Porta inválida."));
    if (opening) return opening;
    if (url()) return Promise.resolve();
    port = number;
    const listener = (server = http.createServer(
      { headersTimeout: 5000, requestTimeout: 10000 },
      (req, res) => {
        serve(req, res).catch(() => res.destroy());
      },
    ));
    listener.maxConnections = 32;
    listener.setTimeout(20000, (socket) => socket.destroy());
    opening = new Promise((resolve, reject) => {
      listener.once("error", reject);
      listener.listen(number, host, () => {
        if (server !== listener) {
          listener.close();
          return reject(Error("Servidor encerrado."));
        }
        port = listener.address().port;
        resolve();
      });
    }).finally(() => {
      opening = null;
    });
    return opening;
  }
  function revoke(id) {
    clearTimeout(activity.get(id));
    activity.delete(id);
    for (const entry of sessions.values())
      if (entry.client.id === id) entry.close();
  }
  function stop() {
    for (const id of activity.keys()) revoke(id);
    for (const entry of sessions.values()) entry.close();
    server?.close();
    server?.closeAllConnections();
    server = null;
  }
  return {
    open,
    stop,
    revoke,
    url,
    port: () => port,
    recent: (id) => activity.has(id),
  };
}
module.exports = { createHttpServer };
