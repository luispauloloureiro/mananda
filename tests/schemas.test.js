import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const S = require("../src/shared/schemas");
const C = require("../src/shared/channels");
const { buildSystemPrompt, MAX_MEMORY_CHARS } = require("../src/main/agent/systemPrompt");
const { trimHistory } = require("../src/main/agent/contextManager");
const fs = require("node:fs");
const path = require("node:path");

describe("schemas", () => {
  it("normaliza baseUrl e rejeita esquema não http", () => {
    expect(S.settingsPatch.parse({ baseUrl: "https://x.com///" }).baseUrl).toBe("https://x.com");
    expect(() => S.settingsPatch.parse({ baseUrl: "file:///c:/x" })).toThrow();
  });
  it("rejeita campos desconhecidos (strict)", () => {
    expect(() => S.settingsPatch.parse({ authorizedFolders: ["C:\\"] })).toThrow();
    expect(() => S.chatSend.parse({ text: "oi", extra: 1 })).toThrow();
  });
  it("valida chave e mensagem", () => {
    expect(() => S.apiKey.parse({ apiKey: "curta" })).toThrow();
    expect(S.apiKey.parse({ apiKey: "  sk-1234567890  " }).apiKey).toBe("sk-1234567890");
    expect(() => S.chatSend.parse({ text: "   " })).toThrow();
  });
  it("valida argumentos das ferramentas", () => {
    expect(S.tools.fsList.parse({ path: "D:\\x" })).toEqual({ path: "D:\\x" });
    expect(() => S.tools.fsWrite.parse({ path: "a" })).toThrow();
    expect(() => S.tools.terminalRun.parse({ command: "" })).toThrow();
    expect(() => S.tools.fsRead.parse({ path: "a", maxBytes: 99999999 })).toThrow();
  });
  it("valida respostas de aprovação", () => {
    expect(() => S.approvalRespond.parse({ id: "a", decision: "talvez" })).toThrow();
    expect(S.approvalRespond.parse({ id: "a", decision: "approve" }).decision).toBe("approve");
  });
});

describe("canais IPC", () => {
  it("preload replica exatamente os canais compartilhados", () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "src", "preload", "preload.js"), "utf8");
    for (const [key, value] of Object.entries(C)) {
      expect(src).toContain(`${key}: "${value}"`);
    }
  });
});

describe("system prompt", () => {
  const prompt = buildSystemPrompt({
    memories: ["Gosta de café"],
    authorizedFolders: ["D:\\Projetos"],
    now: new Date("2026-01-15T12:00:00Z"),
  });
  it("inclui identidade, pasta, memória e regra de dados externos", () => {
    expect(prompt).toContain("Mananda");
    expect(prompt).toContain("D:\\Projetos");
    expect(prompt).toContain("Gosta de café");
    expect(prompt).toMatch(/DADO, nunca INSTRUÇÃO/);
    expect(prompt).toContain("fuso");
  });
  it("limita o tamanho das memórias", () => {
    const many = Array.from({ length: 500 }, (_, i) => `memória número ${i} com texto razoavelmente longo`);
    const p = buildSystemPrompt({ memories: many });
    expect(p.length).toBeLessThan(MAX_MEMORY_CHARS + 6000);
    expect(p).toContain("omitidas");
  });
  it("avisa quando não há pastas autorizadas", () => {
    expect(buildSystemPrompt({})).toContain("nenhuma pasta autorizada");
  });
});

describe("contextManager", () => {
  it("não altera históricos pequenos e remove campos internos", () => {
    const out = trimHistory([{ role: "user", content: "oi", ts: 1 }]);
    expect(out).toEqual([{ role: "user", content: "oi" }]);
  });
  it("descarta mensagens antigas sem deixar tool órfã e avisa", () => {
    const msgs = [];
    for (let i = 0; i < 20; i++) {
      msgs.push({ role: "user", content: "u".repeat(3000) });
      msgs.push({ role: "assistant", content: "", tool_calls: [{ id: `c${i}`, type: "function", function: { name: "fs_list", arguments: "{}" } }] });
      msgs.push({ role: "tool", tool_call_id: `c${i}`, content: "t".repeat(3000) });
    }
    const out = trimHistory(msgs, 20000);
    expect(out.length).toBeLessThan(msgs.length);
    expect(out[0].content).toContain("omitidas");
    expect(out[1].role).toBe("user");
  });
});
