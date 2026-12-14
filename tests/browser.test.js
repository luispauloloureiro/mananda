import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { classifyBrowserAction, isSensitiveLabel, isBlockedField, validateBrowserUrl, formatBrowserRead } =
  require("../src/main/browser/browserPolicy.js");
const schemas = require("../src/shared/schemas.js");

describe("browserPolicy — classificação", () => {
  it("navegar e ler não pedem aprovação", () => {
    for (const action of ["open", "read", "screenshot", "close"])
      expect(classifyBrowserAction({ action })).toMatchObject({ risk: "leitura", forceAsk: false });
  });
  it("clique que envia/postar/comprar/excluir exige aprovação reforçada", () => {
    for (const text of ["Enviar", "Publicar post", "Comprar agora", "Excluir conta", "Checkout"])
      expect(classifyBrowserAction({ action: "click", text })).toMatchObject({ risk: "envio", forceAsk: true });
  });
  it("clique comum por texto não força; por seletor genérico força", () => {
    expect(classifyBrowserAction({ action: "click", text: "Próxima página" }).forceAsk).toBe(false);
    expect(classifyBrowserAction({ action: "click", selector: "#btn1" }).forceAsk).toBe(true);
  });
  it("digitar sempre pede aprovação; senha/CAPTCHA é bloqueado", () => {
    expect(classifyBrowserAction({ action: "type", selector: "#busca" })).toMatchObject({ forceAsk: true });
    expect(classifyBrowserAction({ action: "type", selector: "#password" }).blocked).toBe(true);
    expect(classifyBrowserAction({ action: "type", selector: "#campo", label: "Senha" }).blocked).toBe(true);
    expect(isBlockedField("g-recaptcha-response")).toBe(true);
    expect(isSensitiveLabel("btn-enviar")).toBe(true);
    expect(isSensitiveLabel("postal")).toBe(false);
  });
});

describe("browserPolicy — URL", () => {
  it("aceita https público e bloqueia file/local/privado", () => {
    expect(validateBrowserUrl("https://example.com/x").hostname).toBe("example.com");
    expect(() => validateBrowserUrl("file:///C:/segredo.txt")).toThrow(/http/);
    expect(() => validateBrowserUrl("http://localhost:8080")).toThrow(/local/);
    expect(() => validateBrowserUrl("http://192.168.0.10")).toThrow(/local/);
    expect(() => validateBrowserUrl("não é url")).toThrow(/inválida/);
  });
  it("permite local só com autorização explícita", () => {
    expect(validateBrowserUrl("http://localhost:3000", { allowLocal: true }).port).toBe("3000");
  });
});

describe("browserPolicy — leitura formatada (página mockada)", () => {
  it("trunca texto, limita links e rotula como dado", () => {
    const r = formatBrowserRead({
      url: "https://example.com", title: "Exemplo",
      text: "a".repeat(20000),
      links: Array.from({ length: 50 }, (_, i) => ({ text: `l${i}`, href: "https://example.com" })),
    });
    expect(r.text.length).toBe(12000);
    expect(r.truncated).toBe(true);
    expect(r.links.length).toBe(30);
    expect(r.note).toMatch(/DADO/);
  });
});

describe("schemas das ferramentas browser", () => {
  it("valida argumentos e rejeita inválidos", () => {
    expect(schemas.tools.browserOpen.parse({ url: "https://example.com" })).toBeTruthy();
    expect(() => schemas.tools.browserClick.parse({})).toThrow();
    expect(schemas.tools.browserClick.parse({ text: "Enviar" })).toBeTruthy();
    expect(() => schemas.tools.browserType.parse({ selector: "#a" })).toThrow();
    expect(schemas.settingsPatch.parse({ browserAllowLocal: true })).toBeTruthy();
  });
});

describe("clampBounds — painel embutido", () => {
  const { clampBounds } = require("../src/main/browser/browserPolicy.js");
  it("mantém bounds válidos e arredonda", () => {
    expect(clampBounds({ x: 600.4, y: 44.6, width: 500.5, height: 700 }, { width: 1180, height: 780 }))
      .toEqual({ x: 600, y: 45, width: 501, height: 700 });
  });
  it("recorta o que passa da janela e rejeita área zero", () => {
    expect(clampBounds({ x: -50, y: -10, width: 200, height: 100 }, { width: 800, height: 600 }))
      .toEqual({ x: 0, y: 0, width: 150, height: 90 });
    expect(clampBounds({ x: 900, y: 0, width: 200, height: 100 }, { width: 800, height: 600 })).toBeNull();
    expect(clampBounds({ x: 0, y: 0, width: 0, height: 100 }, { width: 800, height: 600 })).toBeNull();
    expect(clampBounds(null, { width: 800, height: 600 })).toBeNull();
  });
  it("schemas IPC do painel validam payload", () => {
    expect(schemas.browserBounds.parse({ x: 1, y: 2, width: 300, height: 400 })).toBeTruthy();
    expect(() => schemas.browserBounds.parse({ x: "1", y: 2, width: 300, height: 400 })).toThrow();
    expect(schemas.browserVisible.parse({ visible: true })).toBeTruthy();
    expect(schemas.browserNavigate.parse({ action: "back" })).toBeTruthy();
    expect(() => schemas.browserNavigate.parse({ action: "home" })).toThrow();
  });
});
