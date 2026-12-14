const { app, BrowserWindow, safeStorage, shell, globalShortcut, Notification } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const C = require("../shared/channels");
const { setTrustedCheck } = require("./ipc/handle");
const { registerSettingsIpc } = require("./ipc/settingsIpc");
const { registerChatIpc } = require("./ipc/chatIpc");
const { registerPhase2Ipc } = require("./ipc/phase2Ipc");
const { registerBrowserIpc } = require("./ipc/browserIpc");
const { BrowserManager } = require("./browser/browserManager");
const { MemoryStore } = require("./storage/memories");
const { TaskStore } = require("./storage/tasks");
const { Scheduler } = require("./scheduler/scheduler");
const { runAgent } = require("./agent/agentLoop");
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
let browserRef = null;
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

function toggleWindow() {
  if (win && win.isVisible() && win.isFocused()) win.hide();
  else showWindow();
}

let shortcutRegistered = true;
function registerShortcut(accelerator) {
  globalShortcut.unregisterAll();
  try {
    shortcutRegistered = globalShortcut.register(accelerator || "CommandOrControl+Shift+M", toggleWindow);
  } catch {
    shortcutRegistered = false;
  }
  return shortcutRegistered;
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
  // Painel do browser embutido acompanha a janela principal
  win.on("resize", () => browserRef?.applyBounds());
  win.on("minimize", () => browserRef?.applyBounds());
  win.on("restore", () => browserRef?.applyBounds());
  win.on("show", () => { browserRef?.attachToHost(); browserRef?.applyBounds(); });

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
    const memories = new MemoryStore(userData);
    const tasks = new TaskStore(userData);

    const emit = (event) => {
      if (win && !win.isDestroyed()) win.webContents.send(C.CHAT_EVENT, event);
    };
    const approvals = new ApprovalManager({ emit });

    const notify = (title, body) => {
      if (!Notification.isSupported()) return;
      const n = new Notification({ title, body });
      n.on("click", showWindow);
      n.show();
    };

    const browser = new BrowserManager({ userData, settings, emit, notify, getHostWindow: () => win });
    browserRef = browser;
    const scheduler = new Scheduler({
      tasks,
      onFire: (task) => {
        activity.add({
          tool: task.kind === "agent_task" ? "task_agent" : "task_reminder",
          args: { id: task.id, title: task.title },
          permission: "agendado pelo usuário",
          status: "ok",
          result: `Disparou: ${task.title}`,
          conversationId: null,
        });
        emit({ type: "task_fired", task: { id: task.id, title: task.title, kind: task.kind } });
        if (task.kind !== "agent_task") {
          notify("Mananda — lembrete", task.title);
          return;
        }
        // Tarefa do agente: conversa própria; ações sensíveis esperam aprovação.
        const conv = conversations.create();
        conversations.rename(conv.id, `Agendada: ${task.title}`);
        conversations.append(conv.id, { role: "user", content: task.prompt || task.title });
        notify("Mananda — tarefa agendada", `Executando: ${task.title}`);
        emit({ type: "run_start", conversationId: conv.id });
        const ctrl = new AbortController();
        runAgent({
          conversationId: conv.id,
          history: conversations.get(conv.id).messages,
          deps: { settings, secrets, approvals, activity, emit, memories, tasks, scheduler, browser },
          signal: ctrl.signal,
          persist: (m) => conversations.append(conv.id, m),
        }).catch((e) => {
          if (e?.name !== "AbortError") emit({ type: "error", conversationId: conv.id, text: e?.message || "Erro na tarefa agendada." });
        }).finally(() => {
          emit({ type: "run_end", conversationId: conv.id, title: conversations.get(conv.id)?.title });
          notify("Mananda — tarefa concluída", task.title);
        });
      },
    });

    setTrustedCheck(isTrustedUrl);
    registerSettingsIpc({
      settings,
      secrets,
      shortcutStatus: () => shortcutRegistered,
      onSettingsChanged: (patch) => {
        if (patch.globalShortcut) registerShortcut(patch.globalShortcut);
      },
    });
    registerChatIpc({ settings, secrets, conversations, activity, approvals, emit, memories, tasks, scheduler, browser });
    registerBrowserIpc({ browser });
    registerPhase2Ipc({ memories, tasks, scheduler });
    scheduler.start();

    createWindow();
    tray = createTray({
      onOpen: showWindow,
      onQuit: () => {
        quitting = true;
        app.quit();
      },
    });
    registerShortcut(settings.get().globalShortcut);
  });

  app.on("before-quit", () => {
    quitting = true;
  });
  app.on("will-quit", () => globalShortcut.unregisterAll());
  // não encerra ao fechar a janela: continua na bandeja
  app.on("window-all-closed", () => {});
}
