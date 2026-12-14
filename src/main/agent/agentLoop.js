const { streamChat } = require("./llmClient");
const { parseFallbackToolCalls, fallbackInstructions, LlmError } = require("./streamParser");
const { buildSystemPrompt } = require("./systemPrompt");
const { trimHistory } = require("./contextManager");
const { openAiTools } = require("./toolRegistry");
const { runToolCall } = require("./toolRunner");

const abortError = () => Object.assign(new Error("cancelado"), { name: "AbortError" });

/**
 * Loop do agente: LLM -> tool calls -> LLM ... até resposta final ou limite de iterações.
 * `history` já inclui a mensagem do usuário atual. `persist(msg)` grava cada nova mensagem.
 */
async function runAgent({ conversationId, history, deps, signal, persist }) {
  const { settings, secrets, emit, streamImpl = streamChat } = deps;
  const lastUser = [...history].reverse().find((m) => m.role === "user");
  const lastUserText = typeof lastUser?.content === "string" ? lastUser.content
    : Array.isArray(lastUser?.content) ? lastUser.content.filter((p) => p.type === "text").map((p) => p.text).join(" ") : "";
  const memories = deps.memories ? deps.memories.forPrompt({ query: lastUserText }) : deps.memoryList || [];
  const cfg = settings.get();
  const apiKey = secrets.getApiKey();
  if (!apiKey) throw new LlmError("Nenhuma chave de API configurada. Abra Configurações e informe sua chave.", "auth");

  const tools = openAiTools();
  let useNative = true;
  const messages = [...history];
  const max = cfg.maxIterations || 10;

  for (let i = 0; i < max; i++) {
    if (signal.aborted) throw abortError();
    let system = buildSystemPrompt({ memories, authorizedFolders: cfg.authorizedFolders, now: new Date() });
    if (!useNative) system += fallbackInstructions(tools);
    const payload = [{ role: "system", content: system }, ...trimHistory(messages)];

    emit({ type: "assistant_start", conversationId });
    let res;
    try {
      res = await streamImpl({
        baseUrl: cfg.baseUrl,
        apiKey,
        model: cfg.model,
        messages: payload,
        tools,
        useNativeTools: useNative,
        signal,
        onToken: (t) => emit({ type: "token", conversationId, text: t }),
      });
    } catch (e) {
      // gateway sem suporte a tools nativas: tenta de novo no modo JSON
      if (useNative && e instanceof LlmError && e.kind === "http" && /tool|function/i.test(e.message)) {
        useNative = false;
        i--;
        continue;
      }
      throw e;
    }

    let toolCalls = res.toolCalls;
    let text = res.content;
    if (!toolCalls.length && !useNative) {
      toolCalls = parseFallbackToolCalls(text);
      if (toolCalls.length) text = "";
    }

    const assistantMsg = { role: "assistant", content: text || "" };
    if (toolCalls.length) assistantMsg.tool_calls = toolCalls;
    messages.push(assistantMsg);
    persist(assistantMsg);
    emit({ type: "assistant_end", conversationId, text, hasTools: toolCalls.length > 0 });
    if (!toolCalls.length) return { finished: true };

    for (const call of toolCalls) {
      const output = await runToolCall(call, { ...deps, conversationId }, signal);
      const toolMsg = { role: "tool", tool_call_id: call.id, content: output };
      messages.push(toolMsg);
      persist(toolMsg);
      if (signal.aborted) throw abortError();
    }
  }
  emit({ type: "notice", conversationId, text: `Parei após ${max} iterações para evitar um loop. Peça para continuar, se quiser.` });
  return { finished: false };
}

module.exports = { runAgent };
