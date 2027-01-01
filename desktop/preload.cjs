const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame) {
  let progress = null;
  const subscribers = new Set();
  ipcRenderer.on("oliva:update-progress", (_, state) => {
    progress = state;
    for (const callback of subscribers) callback(state);
  });
  contextBridge.exposeInMainWorld("olivaDesktop", {
    list: () => ipcRenderer.invoke("oliva:list"),
    updates: action => ipcRenderer.invoke("oliva:updates",action),
    onUpdateProgress: callback => {
      callback(progress);
      subscribers.add(callback);
      return () => subscribers.delete(callback);
    },
    create: (name) => ipcRenderer.invoke("oliva:create", name),
    createHttp: (name) => ipcRenderer.invoke("oliva:createHttp", name),
    connectCodex: () => ipcRenderer.invoke("oliva:connectCodex"),
    ...(process.platform === "win32" && {
      connectChatGPT: () => ipcRenderer.invoke("oliva:connectChatGPT"),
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
}
