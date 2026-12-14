const path = require("node:path");
const { readJson, writeJsonAtomic } = require("./jsonStore");

const DEFAULTS = {
  baseUrl: "https://api-ia.luispauloloureirodev.com.br",
  model: "claude-opus-5-5",
  theme: "dark",
  maxIterations: 10,
  authorizedFolders: [],
  projects: [],
  toolPermissions: {},
  alwaysAllow: [],
  autoSaveMemories: false,
  searchUrl: "https://lite.duckduckgo.com/lite/?q={query}",
  globalShortcut: "CommandOrControl+Shift+M",
  browserAllowLocal: false,
};

class SettingsStore {
  constructor(dir) {
    this.file = path.join(dir, "settings.json");
    this.data = { ...DEFAULTS, ...readJson(this.file, {}) };
  }

  get() {
    return JSON.parse(JSON.stringify(this.data));
  }

  update(patch) {
    this.data = { ...this.data, ...patch };
    writeJsonAtomic(this.file, this.data);
    return this.get();
  }

  addFolder(folder) {
    if (!this.data.authorizedFolders.some((f) => f.toLowerCase() === folder.toLowerCase())) {
      this.update({ authorizedFolders: [...this.data.authorizedFolders, folder] });
    }
    return this.get();
  }

  removeFolder(folder) {
    const prefix = folder.toLowerCase();
    return this.update({
      authorizedFolders: this.data.authorizedFolders.filter((f) => f.toLowerCase() !== prefix),
      alwaysAllow: this.data.alwaysAllow.filter((k) => !k.toLowerCase().includes(`:${prefix}`)),
    });
  }

  /** Cria um projeto e já autoriza a pasta dele. */
  addProject(folder, name) {
    const exists = this.data.projects.find((p) => p.folder.toLowerCase() === folder.toLowerCase());
    if (!exists) {
      const project = { id: require("node:crypto").randomUUID(), name: name || require("node:path").basename(folder), folder };
      this.update({ projects: [...this.data.projects, project] });
    }
    return this.addFolder(folder);
  }

  /** Remove o projeto e a autorização da pasta dele (os arquivos não são tocados). */
  removeProject(id) {
    const project = this.data.projects.find((p) => p.id === id);
    if (!project) return this.get();
    this.update({ projects: this.data.projects.filter((p) => p.id !== id) });
    return this.removeFolder(project.folder);
  }

  addAlwaysAllow(key) {
    if (!this.data.alwaysAllow.includes(key)) this.update({ alwaysAllow: [...this.data.alwaysAllow, key] });
  }
}

module.exports = { SettingsStore, DEFAULTS };
