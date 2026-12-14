const fs = require("node:fs");
const path = require("node:path");

// ---------- Mascaramento de segredos (log, saídas, argumentos) ----------
const PATTERNS = [
  [/\bsk-[A-Za-z0-9_\-]{10,}/g, "[REDACTED]"],
  [/\bBearer\s+[A-Za-z0-9._\-~+/=]{8,}/gi, "Bearer [REDACTED]"],
  [/\b(gh[pousr]_[A-Za-z0-9]{20,})\b/g, "[REDACTED]"],
  [/\bAIza[0-9A-Za-z_\-]{30,}\b/g, "[REDACTED]"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "[REDACTED]"],
  [/\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{5,}\b/g, "[REDACTED_JWT]"],
  [
    /((?:api[_-]?key|apikey|secret|token|password|passwd|senha|authorization)["']?\s*[:=]\s*["']?)([^\s"',;&]{4,})/gi,
    "$1[REDACTED]",
  ],
];

function redact(text) {
  if (typeof text !== "string") return text;
  let out = text;
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep);
  return out;
}

function redactDeep(value, depth = 0) {
  if (depth > 6) return "[...]";
  if (typeof value === "string") return redact(value);
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, depth + 1));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = /^(api[_-]?key|secret|token|password|senha|authorization)$/i.test(k) ? "[REDACTED]" : redactDeep(v, depth + 1);
    }
    return out;
  }
  return value;
}

// ---------- Armazenamento da chave via safeStorage ----------
class SecretStore {
  /**
   * @param {string} dir  pasta userData
   * @param {{ isEncryptionAvailable():boolean, encryptString(s:string):Buffer, decryptString(b:Buffer):string }} safeStorage
   */
  constructor(dir, safeStorage) {
    this.file = path.join(dir, "secrets.json");
    this.safe = safeStorage;
  }

  _read() {
    try {
      return JSON.parse(fs.readFileSync(this.file, "utf8"));
    } catch {
      return {};
    }
  }

  setApiKey(key) {
    if (!this.safe.isEncryptionAvailable()) {
      throw new Error("Criptografia do sistema indisponível; a chave não foi salva.");
    }
    const enc = this.safe.encryptString(key).toString("base64");
    const tmp = this.file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify({ apiKey: enc }), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  getApiKey() {
    const enc = this._read().apiKey;
    if (!enc) return null;
    try {
      return this.safe.decryptString(Buffer.from(enc, "base64"));
    } catch {
      return null;
    }
  }

  clearApiKey() {
    try {
      fs.rmSync(this.file, { force: true });
    } catch {
      /* ignore */
    }
  }

  hasApiKey() {
    return !!this._read().apiKey;
  }

  /** Máscara com os 4 últimos caracteres. */
  mask() {
    const key = this.getApiKey();
    if (!key) return "";
    return "••••••••" + key.slice(-4);
  }
}

module.exports = { SecretStore, redact, redactDeep };
