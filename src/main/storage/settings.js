const path = require("node:path");
const { readJson, writeJsonAtomic } = require("./jsonStore");

const DEFAULTS = {
  baseUrl: "https://api-ia.luispauloloureirodev.com.br",
  model: "claude-opus-5-5",
  theme: "dark",
  maxIterations: 10,
  authorizedFolders: [],
  toolPermissions: {},
  alwaysAllow: [],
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

  addAlwaysAllow(key) {
    if (!this.data.alwaysAllow.includes(key)) this.update({ alwaysAllow: [...this.data.alwaysAllow, key] });
  }
}

module.exports = { SettingsStore, DEFAULTS };
