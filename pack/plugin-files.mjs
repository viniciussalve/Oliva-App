import { readFileSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const read = (name) => readFileSync(new URL(name, import.meta.url));
export const files = {
  "plugin.json": read("../plugin/oliva/plugin.json"),
  "mcp.json": read("../plugin/oliva/mcp.json"),
  "skills/oliva-notes/SKILL.md": read("../plugin/oliva/workflow.txt"),
  "assets/oliva.png": new Resvg(read("./oliva.svg")).render().asPng(),
  "server/mcp.cjs": read("../desktop/mcp.cjs"),
};

export function writePluginBundle(file) {
  const entries = Object.entries(files).map(([name, data]) => [
    name,
    data.toString("base64"),
  ]);
  writeFileSync(
    file,
    JSON.stringify({
      catalog: JSON.parse(read("../plugin/marketplace.json")),
      files: Object.fromEntries(entries),
    }),
  );
}
