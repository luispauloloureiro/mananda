const { LlmError, SseParser, StreamAccumulator } = require("./streamParser");

function friendlyHttpError(status, bodyText) {
  if (status === 401 || status === 403) return new LlmError("Chave de API inválida ou sem permissão (401). Confira em Configurações.", "auth");
  if (status === 429) return new LlmError("Limite de requisições atingido (429). Aguarde um pouco e tente de novo.", "rate");
  if (status === 404) return new LlmError("Endereço não encontrado (404). Confira a Base URL e o modelo em Configurações.", "notfound");
  if (status >= 500) return new LlmError(`O servidor da IA falhou (${status}). Tente novamente em instantes.`, "server");
  let detail = "";
  try {
    detail = JSON.parse(bodyText)?.error?.message || "";
  } catch {
    /* ignore */
  }
  return new LlmError(`Erro ${status} da API${detail ? `: ${detail}` : "."}`, "http");
}

function friendlyNetworkError(e) {
  if (e?.name === "AbortError" || e instanceof LlmError) return e;
  const code = e?.cause?.code || e?.code || "";
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|ENETUNREACH|UND_ERR_CONNECT/.test(code) || /fetch failed/i.test(e?.message || "")) {
    return new LlmError("Sem conexão com a internet ou com o servidor da IA.", "network");
  }
  return e;
}

/**
 * Chamada de chat com streaming SSE.
 * @returns {Promise<{content:string,toolCalls:Array,finishReason:string|null}>}
 */
async function streamChat({ baseUrl, apiKey, model, messages, tools, signal, onToken, fetchImpl = fetch, timeoutMs = 120000, useNativeTools = true }) {
  const body = { model, messages, stream: true };
  if (tools?.length && useNativeTools) {
    body.tools = tools;
    body.tool_choice = "auto";
  }
  const ctrl = new AbortController();
  let timedOut = false;
  const arm = () =>
    setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, timeoutMs);
  let timer = arm();
  const onAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    let res;
    try {
      res = await fetchImpl(`${baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, "User-Agent": "mananda/1.0" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch (e) {
      if (timedOut) throw new LlmError("A IA demorou demais para responder (timeout).", "timeout");
      throw friendlyNetworkError(e);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw friendlyHttpError(res.status, text);
    }
    const acc = new StreamAccumulator();
    const parser = new SseParser();
    const decoder = new TextDecoder();
    const reader = res.body.getReader();
    try {
      for (;;) {
        clearTimeout(timer);
        timer = arm();
        const { done, value } = await reader.read();
        if (done) break;
        for (const data of parser.push(decoder.decode(value, { stream: true }))) {
          const text = acc.apply(data);
          if (text && onToken) onToken(text);
        }
      }
    } catch (e) {
      if (timedOut) throw new LlmError("A IA parou de responder (timeout).", "timeout");
      throw friendlyNetworkError(e);
    }
    return acc.result();
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}

/** GET /v1/models para testar conexão, sem expor a chave. */
async function testConnection({ baseUrl, apiKey, fetchImpl = fetch, timeoutMs = 15000 }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${baseUrl}/v1/models`, {
      headers: { Authorization: `Bearer ${apiKey}`, "User-Agent": "mananda/1.0" },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, message: friendlyHttpError(res.status, text).message };
    }
    const json = await res.json().catch(() => ({}));
    const count = Array.isArray(json.data) ? json.data.length : 0;
    return { ok: true, message: `Conexão OK${count ? ` — ${count} modelos disponíveis` : ""}.` };
  } catch (e) {
    if (e?.name === "AbortError") return { ok: false, message: "Tempo esgotado ao conectar (timeout)." };
    return { ok: false, message: friendlyNetworkError(e).message || "Falha ao conectar." };
  } finally {
    clearTimeout(timer);
  }
}

/** Lista os ids de modelos disponíveis (GET /v1/models). */
async function listModels({ baseUrl, apiKey, fetchImpl = fetch, timeoutMs = 15000 }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${baseUrl}/v1/models`, {
      headers: { Authorization: `Bearer ${apiKey}`, "User-Agent": "mananda/1.0" },
      signal: ctrl.signal,
    });
    if (!res.ok) throw friendlyHttpError(res.status, await res.text().catch(() => ""));
    const json = await res.json();
    const ids = (Array.isArray(json.data) ? json.data : []).map((m) => m && m.id).filter((id) => typeof id === "string");
    return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
  } catch (e) {
    if (e?.name === "AbortError") throw new LlmError("Tempo esgotado ao listar modelos (timeout).", "timeout");
    throw friendlyNetworkError(e);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { streamChat, testConnection, listModels, friendlyHttpError };
