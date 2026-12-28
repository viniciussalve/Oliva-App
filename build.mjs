import { build } from "esbuild";
import fs from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CheckIcon, LinkIcon } from "@heroicons/react/24/outline";
import { checkIconImports } from "./test/icons.mjs";

// O editor gerencia seu próprio DOM. As máscaras usam os mesmos Heroicons do app.
function iconMask(Icon, strokeWidth) {
  const svg = renderToStaticMarkup(createElement(Icon, { strokeWidth }));
  return (
    "url(data:image/svg+xml;base64," + Buffer.from(svg).toString("base64") + ")"
  );
}
const masks = `:root{--task-mark:${iconMask(CheckIcon, 2)};--note-link:${iconMask(LinkIcon, 1.8)}}`;
const lab = process.argv.includes("--panel-lab");
const outdir = process.argv[2] === "--outdir" ? process.argv[3] : "dist";
const result = await build({
  plugins: lab ? [{
    name: "panel-fixtures",
    setup(builder) {
      builder.onResolve({filter:/^\.\/storage$/}, () => ({
        path: fs.realpathSync("test/panel-examples.js")
      }));
    }
  }] : [],
  entryPoints: ["src/main.jsx"],
  outdir,
  bundle: true,
  metafile: true,
  write: false,
  minify: !process.env.DEBUG_APP,
  legalComments: "inline",
  loader: { ".woff2": "dataurl" },
  define: { "process.env.NODE_ENV": '"production"', ...(lab ? {localStorage:"demoStorage"} : {}) },
});
checkIconImports(result.metafile.inputs);
const part = (ext) => result.outputFiles.find((f) => f.path.endsWith(ext)).text;

const libs = Object.keys(
  JSON.parse(fs.readFileSync("package-lock.json")).packages,
);
const credits = libs
  .flatMap((p) => {
    if (!p) return [];
    const name = p.split("node_modules/").pop();
    const license = ["LICENSE", "LICENSE.md", "LICENSE.txt"].find((n) =>
      fs.existsSync(p + "/" + n),
    );
    return license &&
      JSON.parse(fs.readFileSync(p + "/package.json")).name &&
      !JSON.parse(fs.readFileSync("package-lock.json")).packages[p].dev
      ? [name + "\n" + fs.readFileSync(p + "/" + license, "utf8")]
      : [];
  })
  .join("\n");
const html =
  '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#f7f8f3"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Oliva"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; frame-src https://www.youtube-nocookie.com; img-src data: blob:; style-src \'unsafe-inline\'; font-src data:; script-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>Oliva · Meu espaço</title><style>' +
  masks +
  part(".css") +
  '</style></head><body><main id="root"></main><script>' +
  part(".js").replaceAll("</script", "<\\/script") +
  "</script></body><!--" +
  credits.replaceAll("--", "—") +
  "--></html>";
if (lab) {
  const shell = fs.readFileSync("test/panel-lab.html","utf8");
  const source = JSON.stringify(html).replaceAll("<","\\u003c");
  fs.writeFileSync("../../outputs/Oliva-Exemplos.html",shell.replace("/*APP*/",()=>source));
} else {
  fs.mkdirSync(outdir, { recursive: true });
  fs.writeFileSync(join(outdir, "index.html"), html);
}
console.log(
  "Oliva pronto • " + Math.round(Buffer.byteLength(html) / 1024) + " KB",
);
