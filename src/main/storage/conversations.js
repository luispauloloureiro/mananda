const path = require("node:path");
const crypto = require("node:crypto");
const { readJson, writeJsonAtomic } = require("./jsonStore");

/**
 * Conversas em um único JSON. `messages` guarda o formato OpenAI
 * (user / assistant com tool_calls / tool) para reconstruir o contexto.
 */
class ConversationStore {
  constructor(dir) {
    this.file = path.join(dir, "conversations.json");
    this.data = readJson(this.file, { conversations: [] });
    if (!Array.isArray(this.data.conversations)) this.data = { conversations: [] };
  }

  _save() {
    writeJsonAtomic(this.file, this.data);
  }

  create() {
    const now = Date.now();
    const conv = { id: crypto.randomUUID(), title: "Nova conversa", createdAt: now, updatedAt: now, messages: [] };
    this.data.conversations.unshift(conv);
    this._save();
    return conv;
  }

  get(id) {
    return this.data.conversations.find((c) => c.id === id) || null;
  }

  list(query) {
    const q = (query || "").trim().toLowerCase();
    return this.data.conversations
      .filter((c) => {
        if (!q) return true;
        if (c.title.toLowerCase().includes(q)) return true;
        return c.messages.some((m) => {
          const text = typeof m.content === "string" ? m.content
            : Array.isArray(m.content) ? m.content.filter((p) => p.type === "text").map((p) => p.text).join(" ") : "";
          return text.toLowerCase().includes(q);
        });
      })
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(({ id, title, createdAt, updatedAt, messages }) => ({ id, title, createdAt, updatedAt, count: messages.length }));
  }

  append(id, message) {
    const conv = this.get(id);
    if (!conv) return;
    conv.messages.push({ ...message, ts: Date.now() });
    conv.updatedAt = Date.now();
    if (conv.title === "Nova conversa" && message.role === "user") {
      const text = typeof message.content === "string" ? message.content
        : Array.isArray(message.content) ? message.content.filter((p) => p.type === "text").map((p) => p.text).join(" ") : "";
      if (text) conv.title = autoTitle(text.split("\n\n[Anexo do usuário:")[0]);
    }
    this._save();
  }

  rename(id, title) {
    const conv = this.get(id);
    if (conv) {
      conv.title = title;
      this._save();
    }
  }

  delete(id) {
    this.data.conversations = this.data.conversations.filter((c) => c.id !== id);
    this._save();
  }
}

function autoTitle(text) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > 48 ? t.slice(0, 47) + "…" : t || "Nova conversa";
}

module.exports = { ConversationStore, autoTitle };
