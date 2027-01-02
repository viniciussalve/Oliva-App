const { _electron } = require("playwright-core");
const { join, resolve } = require("node:path");

// Keep app data, IPC sockets and test credentials inside the temporary profile.
module.exports = function launchOliva(dir) {
  const installed = process.env.OLIVA_EXE;
  const headless = process.platform === "linux" && !process.env.DISPLAY;
  return _electron.launch({
    executablePath: installed || process.env.OLIVA_ELECTRON || require("../pack/node_modules/electron"),
    cwd: dir,
    args: [
      ...(installed ? [] : [resolve("desktop/main.cjs")]),
      "--user-data-dir=" + join(dir, "profile"),
      ...(headless ? ["--disable-gpu", "--ozone-platform=headless"] : []),
      ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
    ],
    timeout: 20000,
  });
};
