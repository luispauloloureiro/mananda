const dns = require("node:dns").promises;
const net = require("node:net");

const USER_AGENT = "Mananda/1.0 (+agente pessoal desktop)";
// Provedores de busca sem chave costumam bloquear clientes não-navegador (HTTP 202).
const SEARCH_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Mananda/1.0";
const MAX_TEXT = 30000;

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return lower === "::1" || lower === "::" || lower.startsWith("fe80:") ||
      lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("::ffff:127.") ||
      lower.startsWith("::ffff:10.") || lower.startsWith("::ffff:192.168.");
  }
  return false;
}

/** Valida URL pública http(s); bloqueia localhost e faixas privadas (anti-SSRF). */
async function assertPublicUrl(rawUrl, lookup = dns.lookup) {
  let u;
  try { u = new URL(rawUrl); } catch { throw new Error("URL inválida."); }
  if (u.protocol !== "http:" && u.protocol !== "https:")
    throw new Error("Só consigo ler páginas http(s) públicas.");
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal"))
    throw new Error("Endereço local bloqueado por segurança (anti-SSRF).");
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("Endereço IP privado/local bloqueado por segurança (anti-SSRF).");
    return u;
  }
  let addresses;
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new Error(`Não consegui resolver o endereço ${host}.`);
  }
  if (!addresses.length || addresses.some((a) => isPrivateIp(a.address)))
    throw new Error("O endereço resolve para uma rede privada/local e foi bloqueado por segurança (anti-SSRF).");
  return u;
}

function decodeEntities(s) {
  return String(s || "")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)));
}
function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

/** Extrai título e texto principal de um HTML, sem scripts/estilos. */
function extractText(html, maxChars = MAX_TEXT) {
  const source = String(html || "");
  const titleMatch = source.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : "";
  let body = source
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const main = body.match(/<(?:main|article)[^>]*>([\s\S]*?)<\/(?:main|article)>/i);
  if (main) body = main[1];
  body = body
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|blockquote)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, " ");
  const text = decodeEntities(body)
    .split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n");
  return { title, text: text.slice(0, maxChars), truncated: text.length > maxChars };
}

async function fetchPage(rawUrl, { fetchImpl = fetch, lookup, timeoutMs = 20000, maxChars = MAX_TEXT } = {}) {
  let url = await assertPublicUrl(rawUrl, lookup);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    for (let hop = 0; hop <= 5; hop++) {
      let res;
      try {
        res = await fetchImpl(url.toString(), {
          headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,text/plain;q=0.9" },
          redirect: "manual",
          signal: ctrl.signal,
        });
      } catch (e) {
        if (e?.name === "AbortError") throw new Error("A página demorou demais para responder (timeout de 20s).");
        throw new Error("Não consegui acessar a página (sem internet ou site fora do ar).");
      }
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get("location");
        if (!location) throw new Error("A página redirecionou sem destino.");
        url = await assertPublicUrl(new URL(location, url).toString(), lookup);
        continue;
      }
      if (!res.ok) throw new Error(`A página respondeu com erro ${res.status}.`);
      const type = res.headers.get("content-type") || "";
      if (!/text\/|application\/xhtml/i.test(type))
        throw new Error(`Conteúdo não é texto legível (${type || "tipo desconhecido"}).`);
      const html = await res.text();
      const { title, text, truncated } = extractText(html, maxChars);
      if (!text) throw new Error("Não encontrei texto legível nessa página.");
      return { url: url.toString(), title, text, truncated };
    }
    throw new Error("Redirecionamentos demais nessa página.");
  } finally {
    clearTimeout(timer);
  }
}

/** Extrai resultados do HTML do DuckDuckGo (Lite e clássico, sem chave). */
function parseSearchResults(html, limit = 8) {
  const source = String(html || "");
  const results = [];
  const push = (rawUrl, rawTitle, rawSnippet) => {
    if (results.length >= limit) return;
    let url = decodeEntities(rawUrl || "");
    const uddg = url.match(/[?&]uddg=([^&]+)/);
    if (uddg) { try { url = decodeURIComponent(uddg[1]); } catch { /* mantém */ } }
    if (url.startsWith("//")) url = "https:" + url;
    const title = stripTags(rawTitle);
    if (url && title) results.push({ title, url, snippet: stripTags(rawSnippet || "") });
  };
  // DuckDuckGo Lite: <a class='result-link' href='...'>título</a> ... <td class='result-snippet'>trecho</td>
  const lite = /<a[^>]+href=['"]([^'"]+)['"][^>]*class=['"]result-link['"][^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=<a[^>]+result-link|$)/gi;
  let m;
  while ((m = lite.exec(source)) && results.length < limit) {
    const snippet = m[3].match(/class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/(?:td|div)>/i);
    push(m[1], m[2], snippet ? snippet[1] : "");
  }
  if (results.length) return results;
  // DuckDuckGo clássico: blocos result__a / result__snippet
  for (const block of source.split(/class="result[\s"]/i).slice(1)) {
    if (results.length >= limit) break;
    const link = block.match(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i)
      || block.match(/<a[^>]+href="([^"]+)"[^>]+class="result__a"[^>]*>([\s\S]*?)<\/a>/i);
    if (!link) continue;
    const snippet = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|td|div)>/i);
    push(link[1], link[2], snippet ? snippet[1] : "");
  }
  return results;
}

const DEFAULT_SEARCH_URL = "https://lite.duckduckgo.com/lite/?q={query}";

/** Busca de verdade: baixa o HTML de resultados e parseia título/URL/trecho. */
async function search(query, { searchUrl = DEFAULT_SEARCH_URL, fetchImpl = fetch, lookup, timeoutMs = 20000 } = {}) {
  const template = String(searchUrl || DEFAULT_SEARCH_URL);
  if (!template.includes("{query}")) throw new Error("A URL de busca configurada precisa conter {query}. Confira em Configurações.");
  const url = await assertPublicUrl(template.replace("{query}", encodeURIComponent(query)), lookup);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res;
    try {
      res = await fetchImpl(url.toString(), { headers: { "User-Agent": SEARCH_USER_AGENT, "Accept-Language": "pt-BR,pt;q=0.9" }, signal: ctrl.signal, redirect: "follow" });
    } catch (e) {
      if (e?.name === "AbortError") throw new Error("A busca demorou demais (timeout).");
      throw new Error("Não consegui buscar agora (sem internet ou provedor fora do ar).");
    }
    if (!res.ok) throw new Error(`O provedor de busca respondeu com erro ${res.status}.`);
    const html = await res.text();
    const results = parseSearchResults(html, 8);
    if (!results.length) throw new Error("A busca não retornou resultados legíveis. Tente outra consulta ou confira o provedor em Configurações.");
    return results;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { assertPublicUrl, isPrivateIp, extractText, fetchPage, parseSearchResults, search, DEFAULT_SEARCH_URL, MAX_TEXT };
