const path = require("node:path");
const crypto = require("node:crypto");
const { readJson, writeJsonAtomic } = require("./jsonStore");
const { validateSchedule, nextRun, formatSchedule } = require("../scheduler/schedule");

class TaskStore {
  constructor(dir) {
    this.file = path.join(dir, "tasks.json");
    const data = readJson(this.file, { version: 1, tasks: [], history: [] });
    this.data = {
      version: 1,
      tasks: Array.isArray(data.tasks) ? data.tasks : [],
      history: Array.isArray(data.history) ? data.history : [],
    };
  }
  _save() { writeJsonAtomic(this.file, this.data); }
  list() {
    return [...this.data.tasks].sort((a, b) => (a.nextRunAt || Infinity) - (b.nextRunAt || Infinity));
  }
  history(limit = 50) { return [...this.data.history].sort((a, b) => b.firedAt - a.firedAt).slice(0, limit); }
  get(id) { return this.data.tasks.find((t) => t.id === id) || null; }
  create({ title, kind = "reminder", prompt = "", schedule }) {
    const cleanTitle = String(title || "").trim();
    if (!cleanTitle) throw new Error("A tarefa precisa de um título.");
    validateSchedule(schedule);
    const now = new Date();
    const next = nextRun(schedule, now);
    if (!next) throw new Error("Esse horário já passou. Escolha um horário futuro.");
    const task = {
      id: crypto.randomUUID(), title: cleanTitle, kind, prompt: String(prompt || ""),
      schedule, nextRunAt: next.getTime(), lastRunAt: null, enabled: true, createdAt: now.getTime(),
    };
    this.data.tasks.push(task);
    this._save();
    return task;
  }
  update(id, patch) {
    const t = this.get(id);
    if (!t) throw new Error("Tarefa não encontrada.");
    if (patch.title !== undefined) t.title = String(patch.title).trim() || t.title;
    if (patch.enabled !== undefined) t.enabled = !!patch.enabled;
    if (patch.schedule !== undefined) { validateSchedule(patch.schedule); t.schedule = patch.schedule; }
    if (t.enabled) {
      const next = nextRun(t.schedule, new Date());
      t.nextRunAt = next ? next.getTime() : null;
      if (!next && t.schedule.type === "once") t.enabled = false;
    }
    this._save();
    return t;
  }
  remove(id) {
    const before = this.data.tasks.length;
    this.data.tasks = this.data.tasks.filter((t) => t.id !== id);
    if (this.data.tasks.length === before) throw new Error("Tarefa não encontrada.");
    this._save();
    return true;
  }
  /** Marca disparo, registra histórico e calcula a próxima (ou desativa se única). */
  markFired(id, firedAt = Date.now()) {
    const t = this.get(id);
    if (!t) return null;
    t.lastRunAt = firedAt;
    this.data.history.push({ id: crypto.randomUUID(), taskId: t.id, title: t.title, kind: t.kind, firedAt });
    if (this.data.history.length > 500) this.data.history = this.data.history.slice(-500);
    if (t.schedule.type === "once") { t.enabled = false; t.nextRunAt = null; }
    else {
      const next = nextRun(t.schedule, new Date(firedAt));
      t.nextRunAt = next ? next.getTime() : null;
      if (!next) t.enabled = false;
    }
    this._save();
    return t;
  }
  describe(task) {
    return { ...task, scheduleText: formatSchedule(task.schedule) };
  }
}
module.exports = { TaskStore };
