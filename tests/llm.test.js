import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { SseParser, StreamAccumulator, parseFallbackToolCalls, LlmError } = require("../src/main/agent/streamParser");
const { streamChat, testConnection } = require("../src/main/agent/llmClient");

const sse = (obj) => `data: ${typeof obj === "string" ? obj : JSON.stringify(obj)}\n\n`;
const delta = (d, finish = null) => sse({ choices: [{ delta: d, finish_reason: finish }] });

function fakeFetch(chunks, status = 200) {
  return async () => ({
    ok: status < 400,
    status,
    text: async () => "",
    json: async () => ({ data: [{ id: "m1" }, { id: "m2" }] }),
    body: {
      getReader() {
        const enc = new TextEncoder();
        let i = 0;
        return { read: async () => (i < chunks.length ? { done: false, value: enc.encode(chunks[i++]) } : { done: true }) };
      },
    },
  });
}

describe("SseParser", () => {
  it("junta eventos quebrados em pedaços", () => {
    const p = new SseParser();
    expect(p.push('data: {"a"')).toEqual([]);
    expect(p.push(":1}\n\ndata: [DONE]\n\n")).toEqual(['{"a":1}', "[DONE]"]);
  });
  it("aceita CRLF", () => {
    expect(new SseParser().push("data: x\r\n\r\n")).toEqual(["x"]);
  });
});

describe("StreamAccumulator", () => {
  it("acumula texto", () => {
    const a = new StreamAccumulator();
    a.apply(JSON.stringify({ choices: [{ delta: { content: "Olá " } }] }));
    a.apply(JSON.stringify({ choices: [{ delta: { content: "mundo" }, finish_reason: "stop" }] }));
    expect(a.result()).toMatchObject({ content: "Olá mundo", finishReason: "stop" });
  });
  it("monta tool_calls fragmentados", () => {
    const a = new StreamAccumulator();
    a.apply(JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: "fs_list", arguments: '{"pa' } }] } }] }));
    a.apply(JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'th":"D:\\\\x"}' } }] } }] }));
    const r = a.result();
    expect(r.toolCalls).toHaveLength(1);
    expect(r.toolCalls[0].function.name).toBe("fs_list");
    expect(JSON.parse(r.toolCalls[0].function.arguments)).toEqual({ path: "D:\\x" });
  });
  it("propaga erro vindo no stream e ignora lixo", () => {
    const a = new StreamAccumulator();
    expect(a.apply("não é json")).toBe("");
    expect(() => a.apply(JSON.stringify({ error: { message: "falhou" } }))).toThrow(LlmError);
  });
});

describe("fallback JSON", () => {
  it("extrai tool_calls de bloco json", () => {
    const calls = parseFallbackToolCalls('```json\n{"tool_calls":[{"name":"fs_list","arguments":{"path":"x"}}]}\n```');
    expect(calls[0].function.name).toBe("fs_list");
    expect(JSON.parse(calls[0].function.arguments)).toEqual({ path: "x" });
  });
  it("ignora texto normal", () => {
    expect(parseFallbackToolCalls("Claro, posso ajudar!")).toEqual([]);
  });
});

describe("streamChat / testConnection", () => {
  it("faz streaming de tokens", async () => {
    const tokens = [];
    const res = await streamChat({
      baseUrl: "http://x", apiKey: "k", model: "m", messages: [], onToken: (t) => tokens.push(t),
      fetchImpl: fakeFetch([delta({ content: "Oi" }), delta({ content: "!" }, "stop"), sse("[DONE]")]),
    });
    expect(tokens).toEqual(["Oi", "!"]);
    expect(res.content).toBe("Oi!");
  });
  it("traduz erros HTTP", async () => {
    const run = (status) => streamChat({ baseUrl: "http://x", apiKey: "k", model: "m", messages: [], fetchImpl: fakeFetch([], status) });
    await expect(run(401)).rejects.toThrow(/inválida/);
    await expect(run(429)).rejects.toThrow(/Limite/);
    await expect(run(500)).rejects.toThrow(/servidor/);
  });
  it("traduz falta de internet", async () => {
    const fetchImpl = async () => {
      throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });
    };
    await expect(streamChat({ baseUrl: "http://x", apiKey: "k", model: "m", messages: [], fetchImpl })).rejects.toThrow(/internet/);
  });
  it("testConnection informa sucesso e nunca devolve a chave", async () => {
    const ok = await testConnection({ baseUrl: "http://x", apiKey: "segredo-123", fetchImpl: fakeFetch([]) });
    expect(ok.ok).toBe(true);
    expect(JSON.stringify(ok)).not.toContain("segredo-123");
    const bad = await testConnection({ baseUrl: "http://x", apiKey: "k", fetchImpl: fakeFetch([], 401) });
    expect(bad.ok).toBe(false);
  });
});
