import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { decide, canAlwaysAllow } = require("../src/main/security/permissions");
const { classifyCommand } = require("../src/main/security/commandPolicy");
const { redact, redactDeep } = require("../src/main/security/secrets");
const { ApprovalManager } = require("../src/main/security/approvals");

describe("política de permissões", () => {
  it("leitura é permitida; escrita pergunta", () => {
    expect(decide({ toolName: "fs_read", risk: "leitura", settings: {} })).toBe("allow");
    expect(decide({ toolName: "fs_write", risk: "escrita", settings: {} })).toBe("ask");
  });

  it("terminal e envio perguntam sempre, mesmo com override allow", () => {
    const settings = { toolPermissions: { terminal_run: "allow" } };
    expect(decide({ toolName: "terminal_run", risk: "execucao", settings })).toBe("ask");
    expect(decide({ toolName: "notify", risk: "envio", settings: {} })).toBe("ask");
  });

  it("deny do usuário vence tudo", () => {
    const settings = { toolPermissions: { fs_read: "deny" } };
    expect(decide({ toolName: "fs_read", risk: "leitura", settings })).toBe("deny");
  });

  it("permitir sempre vale só para o escopo aprovado", () => {
    const settings = { alwaysAllow: ["fs_write:D:\\a"] };
    expect(decide({ toolName: "fs_write", risk: "escrita", settings, scopeKey: "D:\\a" })).toBe("allow");
    expect(decide({ toolName: "fs_write", risk: "escrita", settings, scopeKey: "D:\\b" })).toBe("ask");
  });

  it("forceAsk (sobrescrever) ignora o permitir sempre", () => {
    const settings = { alwaysAllow: ["fs_write:D:\\a"] };
    expect(decide({ toolName: "fs_write", risk: "escrita", settings, scopeKey: "D:\\a", forceAsk: true })).toBe("ask");
    expect(canAlwaysAllow({ risk: "escrita", forceAsk: true, scopeKey: "D:\\a" })).toBe(false);
    expect(canAlwaysAllow({ risk: "execucao", scopeKey: "D:\\a" })).toBe(false);
    expect(canAlwaysAllow({ risk: "escrita", scopeKey: "D:\\a" })).toBe(true);
  });
});

describe("política de comandos", () => {
  it("bloqueia comandos destrutivos óbvios", () => {
    expect(classifyCommand("format C:").level).toBe("blocked");
    expect(classifyCommand("diskpart").level).toBe("blocked");
  });
  it("exige aprovação reforçada", () => {
    expect(classifyCommand("shutdown /s /t 0").level).toBe("reinforced");
    expect(classifyCommand("Remove-Item -Recurse -Force .\\x").level).toBe("reinforced");
    expect(classifyCommand("rd /s /q pasta").level).toBe("reinforced");
  });
  it("comandos comuns são normais", () => {
    expect(classifyCommand("Get-ChildItem").level).toBe("normal");
    expect(classifyCommand("node -v").level).toBe("normal");
  });
});

describe("mascaramento de segredos", () => {
  it("mascara chaves e tokens em texto", () => {
    expect(redact("use sk-abcdefghijklmnop1234 agora")).not.toContain("abcdefghijklmnop");
    expect(redact("Authorization: Bearer abc.def.ghi12345")).toContain("[REDACTED]");
    expect(redact("password=hunter2senha")).toContain("[REDACTED]");
  });
  it("mascara campos sensíveis em objetos", () => {
    const out = redactDeep({ apiKey: "segredo", nested: { token: "x", ok: "texto" } });
    expect(out.apiKey).toBe("[REDACTED]");
    expect(out.nested.token).toBe("[REDACTED]");
    expect(out.nested.ok).toBe("texto");
  });
});

describe("aprovações", () => {
  it("aprova, nega, expira e cancela", async () => {
    const events = [];
    const mgr = new ApprovalManager({ emit: (e) => events.push(e), timeoutMs: 50 });

    const p1 = mgr.request({ tool: "fs_write", summary: "s", details: "d", canAlways: true });
    mgr.respond(events[0].approval.id, "approve", true);
    expect(await p1).toMatchObject({ approved: true, always: true });

    const p2 = mgr.request({ tool: "terminal_run", summary: "s", details: "d" });
    mgr.respond(events.find((e) => e.type === "approval" && e.approval.tool === "terminal_run").approval.id, "deny");
    expect(await p2).toMatchObject({ approved: false, reason: "denied" });

    expect(await mgr.request({ tool: "x", summary: "s", details: "d" })).toMatchObject({ reason: "expired" });

    const ctrl = new AbortController();
    const mgr2 = new ApprovalManager({ timeoutMs: 5000 });
    const p4 = mgr2.request({ tool: "x", summary: "s", details: "d" }, ctrl.signal);
    ctrl.abort();
    expect(await p4).toMatchObject({ reason: "cancelled" });
  });

  it("'sempre' só vale quando o cartão permite", async () => {
    const events = [];
    const mgr = new ApprovalManager({ emit: (e) => events.push(e) });
    const p = mgr.request({ tool: "terminal_run", summary: "s", details: "d", canAlways: false });
    mgr.respond(events[0].approval.id, "approve", true);
    expect((await p).always).toBe(false);
  });
});
