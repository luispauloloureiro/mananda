import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { MemoryStore, looksLikeSecret } = require("../src/main/storage/memories");
const { buildSystemPrompt, formatMemories } = require("../src/main/agent/systemPrompt");

let dir, store;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mananda-mem-"));
  store = new MemoryStore(dir);
});

describe("memória persistente", () => {
  it("salva, persiste e busca por termo e etiqueta", () => {
    store.save({ text: "Meu cliente principal é a Marcenaria X", tags: ["cliente"] });
    const reopened = new MemoryStore(dir);
    expect(reopened.search("marcenaria")).toHaveLength(1);
    expect(reopened.search("cliente")).toHaveLength(1);
    expect(reopened.list()[0].scope).toBe("global");
  });
  it("deduplica textos praticamente idênticos", () => {
    store.save({ text: "Prefiro respostas curtas" });
    const again = store.save({ text: "  prefiro   respostas curtas " });
    expect(again.deduplicated).toBe(true);
    expect(store.list()).toHaveLength(1);
  });
  it("rejeita segredos", () => {
    expect(looksLikeSecret("minha api_key = abc123456789")).toBe(true);
    expect(() => store.save({ text: "senha: hunter2secreta" })).toThrow(/segredos/);
    expect(store.list()).toHaveLength(0);
  });
  it("edita e apaga", () => {
    const { memory } = store.save({ text: "Fato antigo" });
    store.update(memory.id, { text: "Fato novo", tags: ["x"] });
    expect(store.get(memory.id).text).toBe("Fato novo");
    store.remove(memory.id);
    expect(store.list()).toHaveLength(0);
    expect(() => store.remove(memory.id)).toThrow(/não encontrada/);
  });
  it("escopo de projeto exige projectId e filtra", () => {
    expect(() => store.save({ text: "x", scope: "project" })).toThrow(/projectId/);
    store.save({ text: "Do projeto A", scope: "project", projectId: "p1" });
    store.save({ text: "Global" });
    expect(store.list({ scope: "project" })).toHaveLength(1);
    expect(store.forPrompt({}).map((m) => m.text)).toEqual(["Global"]);
    expect(store.forPrompt({ projectId: "p1" })).toHaveLength(2);
  });
  it("limite de injeção no system prompt (20 itens / 3000 caracteres)", () => {
    for (let i = 0; i < 30; i++) store.save({ text: `Fato número ${i} ${"x".repeat(150)}` });
    const selected = store.forPrompt({});
    expect(selected.length).toBeLessThanOrEqual(20);
    expect(selected.reduce((n, m) => n + m.text.length, 0)).toBeLessThanOrEqual(3000);
    const prompt = buildSystemPrompt({ memories: selected, authorizedFolders: [] });
    expect(prompt).toContain("Memórias do usuário");
    expect(formatMemories(selected).split("\n").length).toBeLessThanOrEqual(21);
  });
});
