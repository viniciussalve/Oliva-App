const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame)
  contextBridge.exposeInMainWorld("olivaDesktop", {
    list: () => ipcRenderer.invoke("oliva:list"),
    diagnose: () => ipcRenderer.invoke("oliva:diagnose"),
    updates: action => ipcRenderer.invoke("oliva:updates",action),
    onUpdateProgress: (cb) => {
      const listener = (_e, progress) => cb(progress);
      ipcRenderer.on("oliva:updateProgress", listener);
      return () => ipcRenderer.removeListener("oliva:updateProgress", listener);
    },
    create: (name) => ipcRenderer.invoke("oliva:create", name),
    createHttp: (name) => ipcRenderer.invoke("oliva:createHttp", name),
    connectCodex: () => ipcRenderer.invoke("oliva:connectCodex"),
    connectCursor: (opts) =>
      ipcRenderer.invoke("oliva:connectCursor", { replace: !!opts?.replace }),
    ...(process.platform === "win32" && {
      connectChatGPT: (opts) =>
        ipcRenderer.invoke("oliva:connectChatGPT", { replace: !!opts?.replace }),
    }),
    ...(process.argv.includes("--oliva-plugin-catalog") && {
      prepareChatGPT: () => ipcRenderer.invoke("oliva:prepareChatGPT"),
    }),
    revoke: (id) => ipcRenderer.invoke("oliva:revoke", id),
    subscribe: (clients, request) => {
      const changed = (_e, list) => clients(list);
      const received = async (_e, { id, task }) => {
        try {
          ipcRenderer.send("oliva:reply", { id, result: await request(task) });
        } catch (e) {
          ipcRenderer.send("oliva:reply", {
            id,
            error: String(e.message || "Pedido inválido"),
          });
        }
      };
      ipcRenderer.on("oliva:clients", changed);
      ipcRenderer.on("oliva:request", received);
      return () => {
        ipcRenderer.removeListener("oliva:clients", changed);
        ipcRenderer.removeListener("oliva:request", received);
      };
    },
  });
