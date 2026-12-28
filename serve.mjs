import http from "node:http";
import fs from "node:fs";
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4173);
const app = fs.readFileSync(new URL("./dist/index.html", import.meta.url));
http
  .createServer((req, res) => {
    if (!["/", "/index.html"].includes(req.url.split("?")[0])) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(app);
  })
  .listen(port, host, () =>
    console.log("Oliva em http://" + host + ":" + port),
  );
