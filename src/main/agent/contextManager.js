const MAX_CONTEXT_CHARS = 60000;
const MAX_TOOL_RESULT_CHARS = 12000;

function sizeOf(m) {
  let n = 0;
  if (typeof m.content === "string") n += m.content.length;
  else if (Array.isArray(m.content)) {
    for (const p of m.content) n += p.type === "text" ? (p.text || "").length : 1000; // imagem: custo fixo aproximado
  }
  return n + (m.tool_calls ? JSON.stringify(m.tool_calls).length : 0);
}

/** Remove campos internos (ts) e deixa só o que a API aceita. */
function toApiMessage(m) {
  const out = { role: m.role };
  if (m.content !== undefined) out.content = m.content;
  if (m.tool_calls) out.tool_calls = m.tool_calls;
  if (m.tool_call_id) out.tool_call_id = m.tool_call_id;
  return out;
}

function truncateText(text, max) {
  if (typeof text !== "string" || text.length <= max) return text;
  return text.slice(0, max) + `\n…[truncado: ${text.length - max} caracteres omitidos]`;
}

/**
 * Mantém o histórico dentro do limite. Mensagens antigas são descartadas em blocos
 * seguros (nunca deixando uma mensagem `tool` órfã) e substituídas por um aviso resumido.
 */
function trimHistory(messages, maxChars = MAX_CONTEXT_CHARS) {
  const msgs = messages.map(toApiMessage).map((m) =>
    m.role === "tool" ? { ...m, content: truncateText(m.content, MAX_TOOL_RESULT_CHARS) } : m
  );
  let total = msgs.reduce((n, m) => n + sizeOf(m), 0);
  if (total <= maxChars) return msgs;

  let start = 0;
  while (total > maxChars && start < msgs.length - 1) {
    total -= sizeOf(msgs[start]);
    start++;
  }
  // começa em uma mensagem de usuário para manter o contexto coerente
  while (start < msgs.length - 1 && msgs[start].role !== "user") start++;
  const dropped = start;
  const kept = msgs.slice(start);
  if (dropped > 0) {
    kept.unshift({
      role: "user",
      content: `[Aviso do sistema: ${dropped} mensagens antigas desta conversa foram omitidas para caber no contexto. Se precisar delas, peça ao usuário.]`,
    });
  }
  return kept;
}

module.exports = { trimHistory, truncateText, toApiMessage, MAX_CONTEXT_CHARS, MAX_TOOL_RESULT_CHARS };
