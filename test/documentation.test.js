import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const read = (file) => readFileSync(file, "utf8");
const { scripts } = JSON.parse(read(new URL("package.json", root)));
const guides = ["README.md", "AI-GUIDE.md", "pack/README.md", "plugin/README.txt"];

test("documentation links and local assets resolve in the checkout", () => {
  for (const guide of guides) {
    const file = new URL(guide, root);
    const links = read(file).matchAll(/\]\(([^)]+)\)|(?:href|src)="([^"]+)"/g);
    for (const [, markdown, html] of links) {
      const url = new URL(markdown || html, file);
      if (url.protocol !== "file:") continue;
      assert(url.href.startsWith(root.href), guide + " links outside the project");
      assert(statSync(url).isFile(), url.href);
      if (!url.hash) continue;
      const headings = [...read(url).matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
        title.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").replaceAll(" ", "-"),
      );
      assert(headings.includes(url.hash.slice(1)), guide + " has a broken link to " + url.hash);
    }
  }
});

test("maintainer commands refer to registered npm scripts", () => {
  for (const guide of guides) {
    const commands = read(new URL(guide, root)).matchAll(/\bnpm(?:\.cmd)? run ([\w:-]+)/g);
    for (const [, command] of commands)
      assert(Object.hasOwn(scripts, command), guide + " names an unknown script " + command);
  }
});
