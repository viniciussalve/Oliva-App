const { app, BrowserWindow, ipcMain, shell, session } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { randomUUID } = require("node:crypto");
const { createBroker } = require("./broker.cjs");
const { check,install,cleanup } = require("./updates.cjs");
const fs = require("node:fs/promises");
const { dialog } = require("electron");
app.setName("Oliva");
app.setAppUserModelId("app.oliva.desktop");
const page = pathToFileURL(path.resolve(__dirname, "../dist/index.html")).href;
const bridge = app.isPackaged
  ? path.join(process.resourcesPath, "bridge")
  : __dirname;
const pending = new Map();
let win,
  broker,
  ready = false;
function send(event, value) {
  if (!ready || !win || win.isDestroyed()) return false;
  win.webContents.send(event, value);
  return true;
}
function request(task) {
  return new Promise((resolve, reject) => {
    const id = randomUUID();
    if (!send("oliva:request", { id, task }))
      return reject(Error("Abra o Oliva antes de iniciar."));
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(Error("O Oliva não respondeu."));
    }, 12000);
    pending.set(id, { resolve, reject, timer });
  });
}
function valid(e) {
  return (
    win &&
    !win.isDestroyed() &&
    e.sender === win.webContents &&
    e.senderFrame === win.webContents.mainFrame &&
    e.senderFrame.url === page
  );
}
function bind(channel, fn) {
  ipcMain.handle("oliva:" + channel, (e, arg) => {
    if (!valid(e)) throw Error("Origem inválida");
    return fn(arg);
  });
}
function clear() {
  ready = false;
  for (const p of pending.values()) {
    clearTimeout(p.timer);
    p.reject(Error("Janela fechada"));
  }
  pending.clear();
}
async function start() {
  const dir = app.getPath("userData");
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 400,
    minHeight: 480,
    backgroundColor: "#242622",
    autoHideMenuBar: true,
    show: false,
    title: "Oliva",
    icon: path.join(
      __dirname,
      app.isPackaged ? "oliva.ico" : "../pack/oliva.ico",
    ),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("did-start-loading", clear);
  win.webContents.on("render-process-gone", clear);
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  const changed = () => {
    if (broker) send("oliva:clients", broker.list());
  };
  broker = createBroker({ dir, request, changed });
  const preference = path.join(dir,"updates-folder.txt");
  const cleaned=cleanup(dir).catch(()=>{});
  let installing=false;
  async function source() {
    const folder = await fs.readFile(preference,"utf8").catch(() =>
      fs.readFile(path.join(path.dirname(process.execPath),"update-source.txt"),"utf16le").catch(()=>""));
    return folder.replace(/^\uFEFF/,"") || app.getPath("downloads");
  }
  bind("updates",async action=>{
    if(installing) throw Error("Atualização em curso");
    if(action?.install){
      if(!app.isPackaged || process.platform!=="win32") throw Error("Use o aplicativo instalado");
      installing=true;
      try {
        await cleaned;
        await install(await source(),app.getVersion(),action.install,dir);
        app.quit();
        return;
      } catch(e) {
        installing=false;
        throw e;
      }
    }
    if(action==="choose"){
      const pick=await dialog.showOpenDialog(win,{title:"Pasta de atualizações do Oliva",properties:["openDirectory"]});
      if(!pick.canceled) await fs.writeFile(preference,pick.filePaths[0]);
    }
    const folder=await source();
    const result=await check(folder,app.getVersion());
    return result;
  });
  bind("list", () => {
    ready = true;
    return broker.list();
  });
  const runtime = async () =>
    app.isPackaged
      ? require("./runtime.cjs").runtime(bridge, process.env.LOCALAPPDATA)
      : path.resolve(__dirname, "../../node-v22.16.0-win-x64/node.exe");
  const connector = path.join(bridge, "mcp.cjs");
  const codex = require("./codex.cjs").codexSetup({
    broker,
    dir,
    bridge: connector,
    runtime,
  });
  bind("connectCodex", () => codex.install());
  bind("create", async (name) => {
    if (typeof name !== "string" || !name.trim() || name.length > 48)
      throw Error("Nome inválido");
    const command = await runtime();
    const { id, token } = broker.create(name.trim());
    return {
      id,
      command,
      args: [connector],
      env: { OLIVA_TOKEN: token },
    };
  });
  bind("revoke", (id) => codex.revoke(id));
  ipcMain.on("oliva:reply", (e, msg) => {
    if (!valid(e)) return;
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    clearTimeout(p.timer);
    if (msg.error) p.reject(Error(msg.error));
    else p.resolve(msg.result);
  });
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => {
    clear();
    broker?.close();
    app.quit();
  });
  await win.loadURL(page);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      console.error(e);
      app.quit();
    });
}
