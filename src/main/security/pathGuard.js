const fs = require("node:fs");
const path = require("node:path");

class PathGuardError extends Error {
  constructor(message) {
    super(message);
    this.name = "PathGuardError";
  }
}

const BLOCKED_NAMES = new Set([
  "pagefile.sys",
  "hiberfil.sys",
  "swapfile.sys",
  "$recycle.bin",
  "system volume information",
]);

function isInside(root, target) {
  const rel = path.relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * Resolve o caminho real (seguindo symlinks/junctions) do trecho que já existe
 * e anexa o restante que ainda não existe (para escrita de novos arquivos).
 */
function realResolve(p) {
  let cur = path.resolve(p);
  const rest = [];
  for (;;) {
    try {
      const real = fs.realpathSync.native(cur);
      return rest.length ? path.join(real, ...rest.reverse()) : real;
    } catch (e) {
      if (e.code !== "ENOENT" && e.code !== "ENOTDIR") throw new PathGuardError(`Caminho inacessível: ${e.code || e.message}`);
      // link simbólico quebrado: existe como entrada, mas aponta para lugar nenhum
      try {
        fs.lstatSync(cur);
        throw new PathGuardError("Link simbólico quebrado ou inacessível.");
      } catch (e2) {
        if (e2 instanceof PathGuardError) throw e2;
      }
      const parent = path.dirname(cur);
      if (parent === cur) return path.resolve(p);
      rest.push(path.basename(cur));
      cur = parent;
    }
  }
}

function systemRoots() {
  const win = process.env.SystemRoot || process.env.windir || "C:\\Windows";
  return [win];
}

function isSystemPath(real) {
  const parts = real.split(/[\\/]+/).map((s) => s.toLowerCase());
  if (parts.some((s) => BLOCKED_NAMES.has(s))) return true;
  return systemRoots().some((r) => isInside(path.resolve(r), real));
}

function hasSuspiciousSyntax(input) {
  if (input.includes("\0")) return true;
  // fluxos alternativos NTFS (arquivo.txt:stream) e caminhos de dispositivo (\\.\ ou \\?\)
  const noDrive = input.replace(/^[a-zA-Z]:/, "");
  if (noDrive.includes(":")) return true;
  if (/^\\\\[.?]\\/.test(input)) return true;
  return false;
}

/**
 * Garante que `input` fica dentro de uma das pastas autorizadas.
 * Caminhos relativos são resolvidos a partir da primeira pasta autorizada.
 * @returns {{ path: string, root: string }}
 */
function resolveInside(input, folders) {
  if (typeof input !== "string" || !input.trim()) throw new PathGuardError("Caminho inválido.");
  if (hasSuspiciousSyntax(input)) throw new PathGuardError("Caminho com sintaxe não permitida.");
  if (!Array.isArray(folders) || folders.length === 0) {
    throw new PathGuardError("Nenhuma pasta autorizada. Autorize uma pasta em Configurações.");
  }
  const candidate = path.isAbsolute(input) ? path.resolve(input) : path.resolve(folders[0], input);
  const real = realResolve(candidate);
  for (const folder of folders) {
    let realRoot;
    try {
      realRoot = realResolve(folder);
    } catch {
      continue;
    }
    if (isInside(realRoot, real)) {
      if (isSystemPath(real)) throw new PathGuardError("Arquivo ou pasta de sistema bloqueado.");
      return { path: real, root: realRoot };
    }
  }
  throw new PathGuardError("Caminho fora das pastas autorizadas.");
}

/** Valida uma pasta que o usuário quer autorizar. Retorna o caminho real. */
function validateFolderToAuthorize(p) {
  if (typeof p !== "string" || !p.trim()) throw new PathGuardError("Pasta inválida.");
  const real = realResolve(p);
  let st;
  try {
    st = fs.statSync(real);
  } catch {
    throw new PathGuardError("A pasta não existe.");
  }
  if (!st.isDirectory()) throw new PathGuardError("O caminho não é uma pasta.");
  if (path.parse(real).root.toLowerCase() === real.toLowerCase()) {
    throw new PathGuardError("Não é permitido autorizar a raiz de um disco inteiro.");
  }
  if (isSystemPath(real)) throw new PathGuardError("Pastas de sistema não podem ser autorizadas.");
  return real;
}

module.exports = { PathGuardError, resolveInside, validateFolderToAuthorize, isInside, realResolve, isSystemPath };
