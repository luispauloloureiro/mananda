const path = require("node:path");
const crypto = require("node:crypto");
const { readJson, writeJsonAtomic } = require("./jsonStore");

const MAX_ITEMS = 500;
const SECRET_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\b(api[_-]?key|token|senha|password|secret|chave)\b\s*[:=]\s*\S+/i,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bghp_[A-Za-z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
];

function looksLikeSecret(text) {
  return SECRET_PATTERNS.some((re) => re.test(String(text || "")));
}
function normalizeText(text) {
  return String(text || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
function termsOf(text) {
  return [...new Set(normalizeText(text).split(/[^a-z0-9]+/).filter((t) => t.length > 2))];
}

class MemoryStore {
  constructor(dir) {
    this.file = path.join(dir, "memories.json");
    const data = readJson(this.file, { version: 1, memories: [] });
    this.data = { version: 1, memories: Array.isArray(data.memories) ? data.memories : [] };
  }
  _save() { writeJsonAtomic(this.file, this.data); }
  list({ scope, projectId, query } = {}) {
    let items = [...this.data.memories];
    if (scope) items = items.filter((m) => m.scope === scope);
    if (projectId) items = items.filter((m) => m.projectId === projectId);
    if (query) {
      const ids = new Set(this.search(query, 500).map((m) => m.id));
      items = items.filter((m) => ids.has(m.id));
    }
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  get(id) { return this.data.memories.find((m) => m.id === id) || null; }
  save({ text, tags = [], scope = "global", projectId = null, source = "agent" }) {
    const clean = String(text || "").trim();
    if (!clean) throw new Error("A memória não pode ser vazia.");
    if (clean.length > 2000) throw new Error("A memória excede 2000 caracteres.");
    if (looksLikeSecret(clean)) throw new Error("Não salvo segredos na memória (parece conter chave, token ou senha).");
    if (scope === "project" && !projectId) throw new Error("Memória de projeto precisa de projectId.");
    const cleanTags = [...new Set((tags || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 10);
    const norm = normalizeText(clean);
    const existing = this.data.memories.find(
      (m) => normalizeText(m.text) === norm && m.scope === scope && (m.projectId || null) === (projectId || null)
    );
    const now = Date.now();
    if (existing) {
      existing.tags = [...new Set([...(existing.tags || []), ...cleanTags])].slice(0, 10);
      existing.updatedAt = now;
      this._save();
      return { memory: existing, deduplicated: true };
    }
    if (this.data.memories.length >= MAX_ITEMS) throw new Error(`Limite de ${MAX_ITEMS} memórias atingido. Apague algumas antes de salvar novas.`);
    const memory = { id: crypto.randomUUID(), text: clean, tags: cleanTags, scope, projectId: projectId || null, source, createdAt: now, updatedAt: now };
    this.data.memories.push(memory);
    this._save();
    return { memory, deduplicated: false };
  }
  update(id, patch) {
    const m = this.get(id);
    if (!m) throw new Error("Memória não encontrada.");
    if (patch.text !== undefined) {
      const clean = String(patch.text).trim();
      if (!clean || clean.length > 2000) throw new Error("Texto da memória inválido (1 a 2000 caracteres).");
      if (looksLikeSecret(clean)) throw new Error("Não salvo segredos na memória.");
      m.text = clean;
    }
    if (patch.tags !== undefined) m.tags = [...new Set(patch.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 10);
    if (patch.scope !== undefined) m.scope = patch.scope;
    if (patch.projectId !== undefined) m.projectId = patch.projectId || null;
    if (m.scope === "project" && !m.projectId) throw new Error("Memória de projeto precisa de projectId.");
    m.updatedAt = Date.now();
    this._save();
    return m;
  }
  remove(id) {
    const before = this.data.memories.length;
    this.data.memories = this.data.memories.filter((m) => m.id !== id);
    if (this.data.memories.length === before) throw new Error("Memória não encontrada.");
    this._save();
    return true;
  }
  search(query, limit = 10) {
    const terms = termsOf(query);
    const scored = this.data.memories.map((m) => {
      const hay = normalizeText(m.text);
      const tagText = (m.tags || []).join(" ");
      let score = 0;
      for (const t of terms) {
        if (hay.includes(t)) score += 2;
        if (tagText.includes(t)) score += 3;
      }
      if (terms.length === 0) score = 1;
      return { m, score };
    }).filter((x) => x.score > 0);
    scored.sort((a, b) => b.score - a.score || b.m.updatedAt - a.m.updatedAt);
    return scored.slice(0, Math.max(1, Math.min(500, limit))).map((x) => x.m);
  }
  /** Memórias para injetar no system prompt: globais (+projeto), relevantes e recentes, com limite. */
  forPrompt({ query = "", projectId = null, maxItems = 20, maxChars = 3000 } = {}) {
    const eligible = this.data.memories.filter((m) => m.scope === "global" || (projectId && m.projectId === projectId));
    const relevant = query ? this.search(query, 500).filter((m) => eligible.includes(m)) : [];
    const seen = new Set();
    const ordered = [];
    for (const m of [...relevant, ...[...eligible].sort((a, b) => b.updatedAt - a.updatedAt)]) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      ordered.push(m);
    }
    const out = [];
    let total = 0;
    for (const m of ordered) {
      if (out.length >= maxItems) break;
      if (total + m.text.length > maxChars && out.length > 0) continue;
      out.push(m);
      total += m.text.length;
    }
    return out;
  }
}

module.exports = { MemoryStore, looksLikeSecret, normalizeText, MAX_ITEMS };
