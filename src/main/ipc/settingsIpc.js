const { dialog, BrowserWindow, shell } = require("electron");
const { z } = require("zod");
const C = require("../../shared/channels");
const S = require("../../shared/schemas");
const { handle } = require("./handle");
const { validateFolderToAuthorize } = require("../security/pathGuard");
const { testConnection, listModels } = require("../agent/llmClient");

function publicSettings(settings, secrets) {
  const s = settings.get();
  return {
    baseUrl: s.baseUrl,
    model: s.model,
    theme: s.theme,
    maxIterations: s.maxIterations,
    authorizedFolders: s.authorizedFolders,
    projects: s.projects,
    toolPermissions: s.toolPermissions,
    hasApiKey: secrets.hasApiKey(),
    apiKeyMask: secrets.mask(),
  };
}

function registerSettingsIpc({ settings, secrets }) {
  handle(C.SETTINGS_GET, null, () => publicSettings(settings, secrets));

  handle(C.SETTINGS_UPDATE, S.settingsPatch, (patch) => {
    settings.update(patch);
    return publicSettings(settings, secrets);
  });

  handle(C.SETTINGS_SET_API_KEY, S.apiKey, ({ apiKey }) => {
    secrets.setApiKey(apiKey);
    return publicSettings(settings, secrets);
  });

  handle(C.SETTINGS_CLEAR_API_KEY, null, () => {
    secrets.clearApiKey();
    return publicSettings(settings, secrets);
  });

  handle(C.SETTINGS_TEST, null, async () => {
    const key = secrets.getApiKey();
    if (!key) return { ok: false, message: "Nenhuma chave configurada." };
    return testConnection({ baseUrl: settings.get().baseUrl, apiKey: key });
  });

  handle(C.SETTINGS_MODELS, null, async () => {
    const key = secrets.getApiKey();
    if (!key) throw new Error("Nenhuma chave configurada.");
    return listModels({ baseUrl: settings.get().baseUrl, apiKey: key });
  });

  handle(C.SETTINGS_ADD_FOLDER, null, async (_d, event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const res = await dialog.showOpenDialog(win, { title: "Autorizar pasta para o Mananda", properties: ["openDirectory"] });
    if (res.canceled || !res.filePaths[0]) return publicSettings(settings, secrets);
    settings.addFolder(validateFolderToAuthorize(res.filePaths[0]));
    return publicSettings(settings, secrets);
  });

  // Novo projeto: o usuário escolhe (ou cria) a pasta e ela já fica autorizada.
  handle(C.PROJECT_CREATE, null, async (_d, event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const res = await dialog.showOpenDialog(win, {
      title: "Escolha ou crie a pasta do projeto",
      buttonLabel: "Usar como projeto",
      properties: ["openDirectory", "createDirectory"],
    });
    if (res.canceled || !res.filePaths[0]) return publicSettings(settings, secrets);
    settings.addProject(validateFolderToAuthorize(res.filePaths[0]));
    return publicSettings(settings, secrets);
  });

  handle(C.PROJECT_REMOVE, S.idOnly, ({ id }) => {
    settings.removeProject(id);
    return publicSettings(settings, secrets);
  });

  handle(C.SETTINGS_REMOVE_FOLDER, z.object({ folder: z.string().min(1).max(1000) }).strict(), ({ folder }) => {
    settings.removeFolder(folder);
    return publicSettings(settings, secrets);
  });

  handle(C.APP_OPEN_EXTERNAL, S.externalUrl, async ({ url }) => {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Só links http(s) são permitidos.");
    await shell.openExternal(u.toString());
  });
}

module.exports = { registerSettingsIpc, publicSettings };
