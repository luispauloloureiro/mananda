import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { nextRun, validateSchedule, formatSchedule } = require("../src/main/scheduler/schedule");
const { TaskStore } = require("../src/main/storage/tasks");
const { Scheduler } = require("../src/main/scheduler/scheduler");

describe("cálculo de próxima execução", () => {
  const from = new Date(2026, 11, 14, 8, 0, 0); // segunda, 14/12/2026 08:00 local
  it("once futuro e passado", () => {
    expect(nextRun({ type: "once", at: new Date(2026, 11, 14, 9).toISOString() }, from).getHours()).toBe(9);
    expect(nextRun({ type: "once", at: new Date(2026, 11, 14, 7).toISOString() }, from)).toBeNull();
  });
  it("diário hoje ou amanhã conforme o horário", () => {
    expect(nextRun({ type: "daily", time: "09:00" }, from).getDate()).toBe(14);
    expect(nextRun({ type: "daily", time: "07:00" }, from).getDate()).toBe(15);
  });
  it("semanal no dia certo", () => {
    const next = nextRun({ type: "weekly", weekday: 1, time: "09:00" }, from);
    expect(next.getDay()).toBe(1);
    expect(next.getDate()).toBe(14);
    const nextWeek = nextRun({ type: "weekly", weekday: 1, time: "07:00" }, from);
    expect(nextWeek.getDate()).toBe(21);
  });
  it("valida e formata em pt-BR", () => {
    expect(() => validateSchedule({ type: "daily", time: "25:00" })).toThrow(/Horário inválido/);
    expect(formatSchedule({ type: "daily", time: "09:00" })).toBe("Todos os dias às 09:00");
    expect(formatSchedule({ type: "weekly", weekday: 0, time: "10:00" })).toContain("domingo");
  });
});

describe("tarefas e agendador", () => {
  let dir, tasks;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "mananda-tasks-"));
    tasks = new TaskStore(dir);
  });
  it("cria, persiste, cancela e rejeita horário passado", () => {
    const t = tasks.create({ title: "Ligar", schedule: { type: "once", at: new Date(Date.now() + 3600e3).toISOString() } });
    expect(new TaskStore(dir).list()).toHaveLength(1);
    expect(() => tasks.create({ title: "x", schedule: { type: "once", at: new Date(Date.now() - 1000).toISOString() } })).toThrow(/já passou/);
    tasks.remove(t.id);
    expect(tasks.list()).toHaveLength(0);
  });
  it("vencido ao abrir dispara uma vez e reagenda o recorrente", () => {
    const daily = tasks.create({ title: "Resumo", schedule: { type: "daily", time: "09:00" } });
    const once = tasks.create({ title: "Uma vez", schedule: { type: "once", at: new Date(Date.now() + 3600e3).toISOString() } });
    // simula app fechado: força vencimento no passado
    tasks.data.tasks.find((t) => t.id === daily.id).nextRunAt = Date.now() - 86400e3;
    tasks.data.tasks.find((t) => t.id === once.id).nextRunAt = Date.now() - 1000;
    tasks._save();
    const fired = [];
    const scheduler = new Scheduler({ tasks, onFire: (t) => fired.push(t.title), setTimer: () => 0, clearTimer: () => {} });
    scheduler.start();
    expect(fired.sort()).toEqual(["Resumo", "Uma vez"]);
    const after = tasks.list();
    expect(after.find((t) => t.id === daily.id).nextRunAt).toBeGreaterThan(Date.now());
    expect(after.find((t) => t.id === once.id).enabled).toBe(false);
    expect(tasks.history()).toHaveLength(2);
    scheduler.stop();
  });
});
