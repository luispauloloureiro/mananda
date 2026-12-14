import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { resolveInside, validateFolderToAuthorize, PathGuardError } = require("../src/main/security/pathGuard");

let base, root, outside;

beforeAll(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), "mananda-pg-"));
  root = path.join(base, "autorizada");
  outside = path.join(base, "fora");
  fs.mkdirSync(root);
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(root, "a.txt"), "ok");
  fs.writeFileSync(path.join(outside, "segredo.txt"), "x");
});

afterAll(() => fs.rmSync(base, { recursive: true, force: true }));

describe("pathGuard", () => {
  it("aceita arquivo dentro da pasta autorizada", () => {
    const r = resolveInside(path.join(root, "a.txt"), [root]);
    expect(r.path.toLowerCase()).toContain("a.txt");
  });

  it("resolve caminho relativo a partir da primeira pasta", () => {
    const r = resolveInside("a.txt", [root]);
    expect(path.basename(r.path)).toBe("a.txt");
  });

  it("aceita arquivo novo (inexistente) dentro da pasta", () => {
    const r = resolveInside("novo/resumo.txt", [root]);
    expect(path.basename(r.path)).toBe("resumo.txt");
  });

  it("bloqueia traversal com ..", () => {
    expect(() => resolveInside("..\\fora\\segredo.txt", [root])).toThrow(PathGuardError);
    expect(() => resolveInside(path.join(root, "..", "fora", "segredo.txt"), [root])).toThrow(/fora das pastas/);
  });

  it("bloqueia caminho absoluto fora do escopo", () => {
    expect(() => resolveInside(path.join(outside, "segredo.txt"), [root])).toThrow(PathGuardError);
  });

  it("bloqueia prefixo parecido (autorizada-evil)", () => {
    const evil = path.join(base, "autorizada-evil");
    fs.mkdirSync(evil, { recursive: true });
    expect(() => resolveInside(evil, [root])).toThrow(PathGuardError);
  });

  it("bloqueia symlink/junction que aponta para fora", () => {
    const link = path.join(root, "atalho");
    try {
      fs.symlinkSync(outside, link, "junction");
    } catch {
      return; // ambiente sem permissão para criar links
    }
    expect(() => resolveInside(path.join(link, "segredo.txt"), [root])).toThrow(/fora das pastas/);
  });

  it("bloqueia fluxos alternativos NTFS e caminhos de dispositivo", () => {
    expect(() => resolveInside(path.join(root, "a.txt:stream"), [root])).toThrow(PathGuardError);
    expect(() => resolveInside("\\\\.\\C:\\Windows", [root])).toThrow(PathGuardError);
  });

  it("falha sem pastas autorizadas e com entrada inválida", () => {
    expect(() => resolveInside("a.txt", [])).toThrow(/Nenhuma pasta autorizada/);
    expect(() => resolveInside("", [root])).toThrow(PathGuardError);
    expect(() => resolveInside("a\0b", [root])).toThrow(PathGuardError);
  });

  it("não permite autorizar raiz de disco nem pasta inexistente", () => {
    expect(() => validateFolderToAuthorize(path.parse(root).root)).toThrow(PathGuardError);
    expect(() => validateFolderToAuthorize(path.join(base, "nao-existe"))).toThrow(/não existe/);
    expect(validateFolderToAuthorize(root)).toBeTruthy();
  });
});
