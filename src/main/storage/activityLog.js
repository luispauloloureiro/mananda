const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { redactDeep } = require("../security/secrets");

const MAX_FIELD = 600;

function clip(value) {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  if (s == null) return "";
  return s.length > MAX_FIELD ? s.slice(0, MAX_FIELD) + `… (+${s.length - MAX_FIELD})` : s;
}

/** Log auditável em JSON Lines. Tudo passa por mascaramento de segredos. */
class ActivityLog {
  constructor(dir) {
    this.file = path.join(dir, "activity.jsonl");
    fs.mkdirSync(dir, { recursive: true });
  }

  add({ tool, args, permission, status, result, error, conversationId }) {
    const entry = {
      id: crypto.randomUUID(),
      ts: Date.now(),
      conversationId: conversationId || null,
      tool,
      args: clip(redactDeep(args)),
      permission: permission || "",
      status,
      result: clip(redactDeep(result ?? "")),
      error: clip(redactDeep(error ?? "")),
    };
    fs.appendFileSync(this.file, JSON.stringify(entry) + "\n", "utf8");
    return entry;
  }

  list({ tool, status, limit = 500 } = {}) {
    let lines = [];
    try {
      lines = fs.readFileSync(this.file, "utf8").split("\n").filter(Boolean);
    } catch {
      return [];
    }
    const out = [];
    for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
      try {
        const e = JSON.parse(lines[i]);
        if (tool && e.tool !== tool) continue;
        if (status && e.status !== status) continue;
        out.push(e);
      } catch {
        /* linha corrompida */
      }
    }
    return out;
  }

  export(format) {
    const items = this.list({ limit: 100000 }).reverse();
    if (format === "json") return JSON.stringify(items, null, 2);
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["quando", "ferramenta", "argumentos", "permissao", "status", "resultado", "erro"];
    const rows = items.map((e) =>
      [new Date(e.ts).toISOString(), e.tool, e.args, e.permission, e.status, e.result, e.error].map(esc).join(",")
    );
    return [head.join(","), ...rows].join("\r\n");
  }
}

module.exports = { ActivityLog };
