class LlmError extends Error {
  constructor(message, kind) {
    super(message);
    this.name = "LlmError";
    this.kind = kind;
  }
}

/** Parser incremental de SSE. Recebe pedaços de texto e emite eventos `data:` completos. */
class SseParser {
  constructor() {
    this.buf = "";
  }
  push(chunk) {
    this.buf += chunk;
    const events = [];
    let idx;
    while ((idx = this.buf.search(/\r?\n\r?\n/)) !== -1) {
      const raw = this.buf.slice(0, idx);
      this.buf = this.buf.slice(idx).replace(/^\r?\n\r?\n/, "");
      const data = raw
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).replace(/^ /, ""))
        .join("\n");
      if (data) events.push(data);
    }
    return events;
  }
}

/** Acumula deltas de streaming em texto + tool_calls completos. */
class StreamAccumulator {
  constructor() {
    this.content = "";
    this.toolCalls = [];
    this.finishReason = null;
  }
  /** @returns {string} texto novo deste delta (para streaming ao usuário) */
  apply(data) {
    if (data === "[DONE]") return "";
    let json;
    try {
      json = JSON.parse(data);
    } catch {
      return "";
    }
    if (json.error) throw new LlmError(json.error.message || "Erro retornado pelo modelo.", "api");
    const choice = json.choices?.[0];
    if (!choice) return "";
    if (choice.finish_reason) this.finishReason = choice.finish_reason;
    const delta = choice.delta || {};
    for (const tc of delta.tool_calls || []) {
      const i = tc.index ?? 0;
      const cur = (this.toolCalls[i] ||= { id: "", type: "function", function: { name: "", arguments: "" } });
      if (tc.id) cur.id = tc.id;
      if (tc.function?.name) cur.function.name += tc.function.name;
      if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
    }
    const text = typeof delta.content === "string" ? delta.content : "";
    this.content += text;
    return text;
  }
  result() {
    const toolCalls = this.toolCalls.filter(Boolean).map((tc, i) => ({ ...tc, id: tc.id || `call_${Date.now()}_${i}` }));
    return { content: this.content, toolCalls, finishReason: this.finishReason };
  }
}

/**
 * Fallback: o modelo escreve um bloco ```json {"tool_calls":[{"name":"...","arguments":{...}}]} ```
 * ou JSON puro no texto. Retorna tool calls no formato OpenAI, ou [] se não houver.
 */
function parseFallbackToolCalls(text) {
  if (typeof text !== "string") return [];
  const candidates = [];
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) candidates.push(fence[1]);
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) candidates.push(trimmed);
  for (const c of candidates) {
    try {
      const obj = JSON.parse(c.trim());
      const list = Array.isArray(obj.tool_calls) ? obj.tool_calls : obj.name && obj.arguments ? [obj] : [];
      const calls = list
        .filter((t) => t && typeof t.name === "string")
        .map((t, i) => ({
          id: `fallback_${Date.now()}_${i}`,
          type: "function",
          function: {
            name: t.name,
            arguments: typeof t.arguments === "string" ? t.arguments : JSON.stringify(t.arguments ?? {}),
          },
        }));
      if (calls.length) return calls;
    } catch {
      /* próximo candidato */
    }
  }
  return [];
}

function fallbackInstructions(tools) {
  const list = tools
    .map((t) => `- ${t.function.name}: ${t.function.description} Parâmetros: ${JSON.stringify(t.function.parameters)}`)
    .join("\n");
  return `\n\n# Modo de ferramentas por JSON\nSe precisar usar uma ferramenta, responda APENAS com um bloco \`\`\`json {"tool_calls":[{"name":"<ferramenta>","arguments":{...}}]} \`\`\` e nada mais. Ferramentas:\n${list}`;
}

module.exports = { LlmError, SseParser, StreamAccumulator, parseFallbackToolCalls, fallbackInstructions };
