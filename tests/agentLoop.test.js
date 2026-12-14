import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { runAgent } = require("../src/main/agent/agentLoop");

const call = (name, args) => ({ id: "c1", type: "function", function: { name, arguments: JSON.stringify(args) } });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "mananda-ag-"));

function makeDeps(responses, { folder, approvals } = {}) {
  const events = [];
  const logs = [];
  let i = 0;
  return {
    events,
    logs,
    deps: {
      settings: {
        get: () => ({ baseUrl: "http://x", model: "m", maxIterations: 4, authorizedFolders: [folder], toolPermissions: {}, alwaysAllow: [] }),
        addAlwaysAllow() {},
      },
      secrets: { getApiKey: () => "k" },
      approvals: approvals || { request: async () => ({ approved: true, always: false, reason: "approved" }) },
      activity: { add: (e) => logs.push(e) },
      emit: (e) => events.push(e),
      streamImpl: async () => responses[Math.min(i++, responses.length - 1)],
    },
  };
}

const run = (deps, saved = []) =>
  runAgent({ conversationId: "k", history: [{ role: "user", content: "x" }], deps, signal: new AbortController().signal, persist: (m) => saved.push(m) });

describe("agentLoop (modelo simulado)", () => {
  it("executa fs_list, devolve o resultado ao modelo e termina", async () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, "x.txt"), "1");
    const { deps, logs } = makeDeps(
      [{ content: "", toolCalls: [call("fs_list", { path: dir })] }, { content: "Pronto", toolCalls: [] }],
      { folder: dir }
    );
    const saved = [];
    const r = await run(deps, saved);
    expect(r.finished).toBe(true);
    expect(saved.map((m) => m.role)).toEqual(["assistant", "tool", "assistant"]);
    expect(saved[1].content).toContain("x.txt");
    expect(logs[0]).toMatchObject({ tool: "fs_list", status: "ok" });
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("não escreve quando o usuário nega, e informa o modelo", async () => {
    const dir = tmp();
    const approvals = { request: async () => ({ approved: false, always: false, reason: "denied" }) };
    const { deps, logs } = makeDeps(
      [
        { content: "", toolCalls: [call("fs_write", { path: path.join(dir, "resumo.txt"), content: "oi" })] },
        { content: "Ok, não escrevi.", toolCalls: [] },
      ],
      { folder: dir, approvals }
    );
    const saved = [];
    await run(deps, saved);
    expect(fs.existsSync(path.join(dir, "resumo.txt"))).toBe(false);
    expect(saved[1].content).toMatch(/NEGOU/);
    expect(logs[0].status).toBe("negado");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("escreve quando aprovado e bloqueia leitura fora da pasta", async () => {
    const dir = tmp();
    const { deps, logs } = makeDeps(
      [
        { content: "", toolCalls: [call("fs_write", { path: path.join(dir, "resumo.txt"), content: "oi" })] },
        { content: "", toolCalls: [call("fs_read", { path: "C:\\Windows\\win.ini" })] },
        { content: "fim", toolCalls: [] },
      ],
      { folder: dir }
    );
    await run(deps);
    expect(fs.readFileSync(path.join(dir, "resumo.txt"), "utf8")).toBe("oi");
    expect(logs[1]).toMatchObject({ tool: "fs_read", status: "erro" });
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("não sobrescreve arquivo existente sem overwrite", async () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, "a.txt"), "original");
    const { deps, logs } = makeDeps(
      [{ content: "", toolCalls: [call("fs_write", { path: path.join(dir, "a.txt"), content: "novo" })] }, { content: "ok", toolCalls: [] }],
      { folder: dir }
    );
    await run(deps);
    expect(fs.readFileSync(path.join(dir, "a.txt"), "utf8")).toBe("original");
    expect(logs[0].status).toBe("erro");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("rejeita argumentos inválidos e ferramenta desconhecida sem executar", async () => {
    const dir = tmp();
    const { deps, logs } = makeDeps(
      [
        { content: "", toolCalls: [call("fs_list", { caminho: dir })] },
        { content: "", toolCalls: [call("apagar_tudo", {})] },
        { content: "fim", toolCalls: [] },
      ],
      { folder: dir }
    );
    await run(deps);
    expect(logs.map((l) => l.status)).toEqual(["erro", "erro"]);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("respeita o limite de iterações", async () => {
    const dir = tmp();
    const { deps, events } = makeDeps([{ content: "", toolCalls: [call("fs_list", { path: dir })] }], { folder: dir });
    const r = await run(deps);
    expect(r.finished).toBe(false);
    expect(events.some((e) => e.type === "notice")).toBe(true);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
