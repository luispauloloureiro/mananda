/**
 * Agendador no processo main. Timers recalculados a cada mudança.
 * Vencidos com o app fechado disparam uma vez ao abrir (sem rajada):
 * tarefas recorrentes vencidas disparam uma vez e já calculam a próxima futura.
 */
class Scheduler {
  constructor({ tasks, onFire, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout }) {
    this.tasks = tasks;
    this.onFire = onFire;
    this.now = now;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.timer = null;
    this.started = false;
  }
  start() {
    this.started = true;
    this._fireOverdue();
    this.refresh();
  }
  stop() {
    this.started = false;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = null;
  }
  _fireOverdue() {
    const now = this.now();
    for (const task of this.tasks.list()) {
      if (task.enabled && task.nextRunAt && task.nextRunAt <= now) {
        this.tasks.markFired(task.id, now);
        this.onFire(task);
      }
    }
  }
  refresh() {
    if (!this.started) return;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = null;
    const now = this.now();
    const upcoming = this.tasks.list().filter((t) => t.enabled && t.nextRunAt && t.nextRunAt > now);
    if (!upcoming.length) return;
    const nextAt = Math.min(...upcoming.map((t) => t.nextRunAt));
    const delay = Math.min(nextAt - now, 2 ** 31 - 1);
    this.timer = this.setTimer(() => {
      this._fireOverdue();
      this.refresh();
    }, delay);
    if (this.timer && typeof this.timer.unref === "function") this.timer.unref();
  }
}
module.exports = { Scheduler };
