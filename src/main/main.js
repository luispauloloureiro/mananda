const { app, BrowserWindow, safeStorage, shell, globalShortcut } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const C = require("../shared/channels");
const { setTrustedCheck } = require("./ipc/handle");
const { registerSettingsIpc } = require("./ipc/settingsIpc");
const { registerChatIpc } = require("./ipc/chatIpc");
const { SettingsStore } = require("./storage/settings");
const { ConversationStore } = require("./storage/conversations");
const { ActivityLog } = require("./storage/activityLog");
const { SecretStore } = require("./security/secrets");
const { ApprovalManager } = require("./security/approvals");
const { createTray } = require("./tray");


const DEV_URL = process.env.MANANDA_DEV_URL || "";
const INDEX_FILE = path.join(__dirname, "..", "..", "dist", "renderer", "index.html");
const INDEX_URL = pathToFileURL(INDEX_FILE).toString();

let win = null;
let tray = null;
let quitting = false;

function isTrustedUrl(url) {
  if (DEV_URL) return url.startsWith(DEV_URL);
  return url.toLowerCase().startsWith(INDEX_URL.toLowerCase().split("#")[0]);
}

function isSafeExternal(url) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 760,
    minHeight: 520,
    title: "Mananda",
    backgroundColor: "#0f1115",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  win.once("ready-to-show", () => win.show());

  // Bloqueia navegação e novas janelas; links externos só http(s)
  win.webContents.on("will-navigate", (e, url) => {
    if (!isTrustedUrl(url)) {
      e.preventDefault();
      if (isSafeExternal(url)) shell.openExternal(url);
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternal(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  // Fechar a janela mantém o app na bandeja
  win.on("close", (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on("closed", () => {
    win = null;
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(INDEX_FILE);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", showWindow);

  app.whenReady().then(() => {
    const userData = app.getPath("userData");
    const settings = new SettingsStore(userData);
    const secrets = new SecretStore(userData, safeStorage);
    const conversations = new ConversationStore(userData);
    const activity = new ActivityLog(userData);

    const emit = (event) => {
      if (win && !win.isDestroyed()) win.webContents.send(C.CHAT_EVENT, event);
    };
    const approvals = new ApprovalManager({ emit });

    setTrustedCheck(isTrustedUrl);
    registerSettingsIpc({ settings, secrets });
    registerChatIpc({ settings, secrets, conversations, activity, approvals, emit });

    createWindow();
    tray = createTray({
      onOpen: showWindow,
      onQuit: () => {
        quitting = true;
        app.quit();
      },
    });
    globalShortcut.register("CommandOrControl+Shift+M", showWindow);
  });

  app.on("before-quit", () => {
    quitting = true;
  });
  app.on("will-quit", () => globalShortcut.unregisterAll());
  // não encerra ao fechar a janela: continua na bandeja
  app.on("window-all-closed", () => {});
}
