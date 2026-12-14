// Preload em sandbox: só pode usar `electron`. Os canais são replicados aqui
// (tests/channels.test.js garante consistência com src/shared/channels.js).
const { contextBridge, ipcRenderer } = require("electron");

const CH = {
  SETTINGS_GET: "settings:get",
  SETTINGS_UPDATE: "settings:update",
  SETTINGS_SET_API_KEY: "settings:setApiKey",
  SETTINGS_CLEAR_API_KEY: "settings:clearApiKey",
  SETTINGS_TEST: "settings:testConnection",
  SETTINGS_MODELS: "settings:listModels",
  SETTINGS_ADD_FOLDER: "settings:addFolder",
  SETTINGS_REMOVE_FOLDER: "settings:removeFolder",
  PROJECT_CREATE: "projects:create",
  PROJECT_REMOVE: "projects:remove",
  CHAT_SEND: "chat:send",
  CHAT_STOP: "chat:stop",
  CHAT_EVENT: "chat:event",
  APPROVAL_RESPOND: "approvals:respond",
  APPROVAL_PENDING: "approvals:pending",
  CONV_LIST: "conversations:list",
  CONV_GET: "conversations:get",
  CONV_DELETE: "conversations:delete",
  CONV_RENAME: "conversations:rename",
  ACTIVITY_LIST: "activity:list",
  ACTIVITY_EXPORT: "activity:export",
  APP_OPEN_EXTERNAL: "app:openExternal",
  MEMORY_LIST: "memories:list",
  MEMORY_CREATE: "memories:create",
  MEMORY_UPDATE: "memories:update",
  MEMORY_DELETE: "memories:delete",
  TASK_LIST: "tasks:list",
  TASK_CREATE: "tasks:create",
  TASK_UPDATE: "tasks:update",
  TASK_DELETE: "tasks:delete",
  TASK_HISTORY: "tasks:history",
  BROWSER_STATE: "browser:state",
  BROWSER_FOCUS: "browser:focus",
  BROWSER_CLOSE: "browser:close",
  BROWSER_RESUME: "browser:resume",
  BROWSER_CLEAR_PROFILE: "browser:clearProfile",
  BROWSER_SET_BOUNDS: "browser:setBounds",
  BROWSER_SET_VISIBLE: "browser:setVisible",
  BROWSER_NAVIGATE: "browser:navigate",
};

const invoke = (channel) => (payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld("mananda", {
  settings: {
    get: invoke(CH.SETTINGS_GET),
    update: invoke(CH.SETTINGS_UPDATE),
    setApiKey: (apiKey) => ipcRenderer.invoke(CH.SETTINGS_SET_API_KEY, { apiKey }),
    clearApiKey: invoke(CH.SETTINGS_CLEAR_API_KEY),
    testConnection: invoke(CH.SETTINGS_TEST),
    listModels: invoke(CH.SETTINGS_MODELS),
    addFolder: invoke(CH.SETTINGS_ADD_FOLDER),
    removeFolder: (folder) => ipcRenderer.invoke(CH.SETTINGS_REMOVE_FOLDER, { folder }),
  },
  projects: {
    create: invoke(CH.PROJECT_CREATE),
    remove: (id) => ipcRenderer.invoke(CH.PROJECT_REMOVE, { id }),
  },
  chat: {
    send: (conversationId, text, attachments) => ipcRenderer.invoke(CH.CHAT_SEND, { conversationId, text, attachments }),
    stop: invoke(CH.CHAT_STOP),
    onEvent: (cb) => {
      const listener = (_e, data) => cb(data);
      ipcRenderer.on(CH.CHAT_EVENT, listener);
      return () => ipcRenderer.removeListener(CH.CHAT_EVENT, listener);
    },
  },
  approvals: {
    respond: (id, decision, always) => ipcRenderer.invoke(CH.APPROVAL_RESPOND, { id, decision, always }),
    pending: invoke(CH.APPROVAL_PENDING),
  },
  conversations: {
    list: (query) => ipcRenderer.invoke(CH.CONV_LIST, query ? { query } : undefined),
    get: (id) => ipcRenderer.invoke(CH.CONV_GET, { id }),
    remove: (id) => ipcRenderer.invoke(CH.CONV_DELETE, { id }),
    rename: (id, title) => ipcRenderer.invoke(CH.CONV_RENAME, { id, title }),
  },
  activity: {
    list: (filter) => ipcRenderer.invoke(CH.ACTIVITY_LIST, filter),
    export: (format) => ipcRenderer.invoke(CH.ACTIVITY_EXPORT, { format }),
  },
  memories: {
    list: (filter) => ipcRenderer.invoke(CH.MEMORY_LIST, filter),
    create: (data) => ipcRenderer.invoke(CH.MEMORY_CREATE, data),
    update: (id, patch) => ipcRenderer.invoke(CH.MEMORY_UPDATE, { id, ...patch }),
    remove: (id) => ipcRenderer.invoke(CH.MEMORY_DELETE, { id }),
  },
  tasks: {
    list: invoke(CH.TASK_LIST),
    create: (data) => ipcRenderer.invoke(CH.TASK_CREATE, data),
    update: (id, patch) => ipcRenderer.invoke(CH.TASK_UPDATE, { id, ...patch }),
    remove: (id) => ipcRenderer.invoke(CH.TASK_DELETE, { id }),
    history: invoke(CH.TASK_HISTORY),
  },
  browser: {
    state: invoke(CH.BROWSER_STATE),
    focus: invoke(CH.BROWSER_FOCUS),
    close: invoke(CH.BROWSER_CLOSE),
    resume: invoke(CH.BROWSER_RESUME),
    clearProfile: invoke(CH.BROWSER_CLEAR_PROFILE),
    setBounds: (bounds) => ipcRenderer.invoke(CH.BROWSER_SET_BOUNDS, bounds),
    setVisible: (visible) => ipcRenderer.invoke(CH.BROWSER_SET_VISIBLE, { visible }),
    navigate: (action) => ipcRenderer.invoke(CH.BROWSER_NAVIGATE, { action }),
  },
  app: {
    openExternal: (url) => ipcRenderer.invoke(CH.APP_OPEN_EXTERNAL, { url }),
  },
});
