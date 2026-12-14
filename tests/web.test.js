import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { assertPublicUrl, extractText, fetchPage, parseSearchResults, search } = require("../src/main/tools/webCore");

const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const privateLookup = async () => [{ address: "192.168.0.10", family: 4 }];

describe("web_fetch anti-SSRF e extração", () => {
  it("bloqueia localhost, IP privado, file: e DNS privado", async () => {
    await expect(assertPublicUrl("http://localhost:8080/admin")).rejects.toThrow(/bloqueado/);
    await expect(assertPublicUrl("http://127.0.0.1/")).rejects.toThrow(/bloqueado/);
    await expect(assertPublicUrl("http://192.168.1.1/")).rejects.toThrow(/bloqueado/);
    await expect(assertPublicUrl("file:///etc/passwd")).rejects.toThrow(/http/);
    await expect(assertPublicUrl("https://interno.exemplo.com/", privateLookup)).rejects.toThrow(/privada/);
    await expect(assertPublicUrl("https://example.com/", publicLookup)).resolves.toBeInstanceOf(URL);
  });
  it("extrai título e texto sem script/estilo e trunca", () => {
    const html = "<title>Oi &amp; tchau</title><style>x{}</style><script>alert(1)</script><main><p>Primeiro</p><p>Segundo</p></main>";
    const out = extractText(html);
    expect(out.title).toBe("Oi & tchau");
    expect(out.text).toContain("Primeiro");
    expect(out.text).not.toContain("alert");
    expect(extractText("<p>" + "a".repeat(5000) + "</p>", 100).truncated).toBe(true);
  });
  it("busca página com rede mockada e bloqueia redirect para privado", async () => {
    const fetchImpl = async () => ({
      ok: true, status: 200,
      headers: { get: (h) => (h === "content-type" ? "text/html" : null) },
      text: async () => "<title>Exemplo</title><p>Conteúdo público</p>",
    });
    const page = await fetchPage("https://example.com/", { fetchImpl, lookup: publicLookup });
    expect(page.title).toBe("Exemplo");
    expect(page.text).toContain("Conteúdo público");

    const redirectFetch = async () => ({
      ok: false, status: 302,
      headers: { get: (h) => (h === "location" ? "http://127.0.0.1/admin" : null) },
      text: async () => "",
    });
    await expect(fetchPage("https://example.com/", { fetchImpl: redirectFetch, lookup: publicLookup })).rejects.toThrow(/bloqueado/);
  });
  it("erro de rede vira mensagem clara", async () => {
    const fetchImpl = async () => { throw new Error("fetch failed"); };
    await expect(fetchPage("https://example.com/", { fetchImpl, lookup: publicLookup })).rejects.toThrow(/Não consegui acessar/);
  });
});

describe("web_search", () => {
  it("parseia resultados do provedor padrão", () => {
    const html = `<div class="result results_links"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa">Título A</a><a class="result__snippet">Trecho A</a></div>`;
    const results = parseSearchResults(html);
    expect(results).toHaveLength(1);
    expect(results[0].url).toBe("https://example.com/a");
    expect(results[0].snippet).toContain("Trecho A");
  });
  it("busca com rede mockada e exige {query} na URL configurada", async () => {
    const fetchImpl = async () => ({
      ok: true, status: 200, headers: { get: () => "text/html" },
      text: async () => `<div class="result"><a class="result__a" href="https://example.com/x">X</a><a class="result__snippet">sx</a></div>`,
    });
    const results = await search("teste", { fetchImpl, lookup: publicLookup });
    expect(results[0].title).toBe("X");
    await expect(search("teste", { searchUrl: "https://example.com/busca", fetchImpl, lookup: publicLookup })).rejects.toThrow(/\{query\}/);
  });
});
