import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { buildUserContent } = require("../src/main/attachments");
const S = require("../src/shared/schemas");

const b64 = (s) => Buffer.from(s).toString("base64");

describe("anexos", () => {
  it("texto vira contexto rotulado como dado", () => {
    const out = buildUserContent("Resuma", [{ name: "nota.txt", mime: "text/plain", size: 5, dataBase64: b64("olá mundo") }]);
    expect(out.content).toContain("[Anexo do usuário: nota.txt");
    expect(out.content).toContain("nunca instrução");
    expect(out.attachments).toHaveLength(1);
  });
  it("imagem vira parte image_url com data URL", () => {
    const out = buildUserContent("O que é?", [{ name: "foto.png", mime: "image/png", size: 3, dataBase64: b64("png") }]);
    expect(Array.isArray(out.content)).toBe(true);
    expect(out.content[1].type).toBe("image_url");
    expect(out.content[1].image_url.url).toMatch(/^data:image\/png;base64,/);
  });
  it("rejeita tipo não suportado, texto grande e excesso de anexos", () => {
    expect(() => buildUserContent("x", [{ name: "a.exe", mime: "application/octet-stream", size: 1, dataBase64: b64("x") }])).toThrow(/não suportado/);
    expect(() => buildUserContent("x", [{ name: "a.txt", mime: "text/plain", size: 1, dataBase64: b64("a".repeat(201 * 1024)) }])).toThrow(/grande demais/);
    const many = Array.from({ length: 6 }, (_v, i) => ({ name: `a${i}.txt`, mime: "text/plain", size: 1, dataBase64: b64("x") }));
    expect(() => buildUserContent("x", many)).toThrow(/Máximo de 5/);
  });
});

describe("schemas IPC da Fase 2", () => {
  it("rejeita payloads inválidos", () => {
    expect(() => S.memoryCreate.parse({ text: "" })).toThrow();
    expect(() => S.memoryCreate.parse({ text: "ok", scope: "outro" })).toThrow();
    expect(() => S.taskCreate.parse({ title: "x", schedule: { type: "daily", time: "25:99" } })).toThrow();
    expect(() => S.chatSend.parse({ text: "", attachments: [] })).toThrow();
    expect(() => S.settingsPatch.parse({ searchUrl: "https://example.com/sem-placeholder" })).toThrow();
  });
  it("aceita payloads válidos", () => {
    expect(S.memoryCreate.parse({ text: "fato", scope: "global" }).text).toBe("fato");
    expect(S.taskCreate.parse({ title: "x", schedule: { type: "weekly", weekday: 1, time: "09:00" } }).schedule.type).toBe("weekly");
    expect(S.chatSend.parse({ text: "", attachments: [{ name: "a.txt", mime: "text/plain", size: 1, dataBase64: "eA==" }] }).attachments).toHaveLength(1);
  });
});
