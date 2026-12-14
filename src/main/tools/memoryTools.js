const schemas = require("../../shared/schemas");

const memorySave = {
  name: "memory_save",
  description: "Salva um fato durável na memória do usuário (preferência, projeto, pessoa, decisão). Use quando o usuário pedir para lembrar de algo ou revelar um fato importante e durável. Nunca salve segredos, senhas ou chaves.",
  risk: "escrita",
  parameters: {
    type: "object",
    properties: {
      text: { type: "string", description: "Fato a lembrar, em uma frase clara (máx. 2000 caracteres)." },
      tags: { type: "array", items: { type: "string" }, description: "Até 10 etiquetas curtas." },
      scope: { type: "string", enum: ["global", "project"], description: "global (padrão) ou project." },
      projectId: { type: "string", description: "Id do projeto, quando scope=project." },
    },
    required: ["text"],
    additionalProperties: false,
  },
  schema: schemas.tools.memorySave,
  prepare(args, ctx) {
    const auto = !!ctx.settings?.autoSaveMemories;
    return {
      scopeKey: "memoria",
      forceAsk: !auto,
      summary: `Salvar na memória: "${args.text.slice(0, 160)}"`,
      details: `Escopo: ${args.scope || "global"}${args.tags?.length ? `\nEtiquetas: ${args.tags.join(", ")}` : ""}\n\n${args.text}`,
    };
  },
  async execute(args, ctx) {
    const { memory, deduplicated } = ctx.memories.save({ ...args, source: "agent" });
    return { saved: true, id: memory.id, deduplicated, text: memory.text };
  },
};

const memorySearch = {
  name: "memory_search",
  description: "Busca nas memórias salvas do usuário por palavras ou etiquetas.",
  risk: "leitura",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", description: "Termos de busca." },
      limit: { type: "integer", description: "Máximo de resultados (padrão 10)." },
    },
    required: ["query"],
    additionalProperties: false,
  },
  schema: schemas.tools.memorySearch,
  prepare(args) {
    return { scopeKey: "memoria", summary: `Buscar na memória: "${args.query}"`, details: args.query };
  },
  async execute(args, ctx) {
    const items = ctx.memories.search(args.query, args.limit || 10);
    return { total: items.length, memories: items.map((m) => ({ id: m.id, text: m.text, tags: m.tags, scope: m.scope })) };
  },
};

const memoryForget = {
  name: "memory_forget",
  description: "Apaga uma memória pelo id (obtido via memory_search). Sempre pede aprovação mostrando o texto.",
  risk: "escrita",
  parameters: {
    type: "object",
    properties: { id: { type: "string", description: "Id da memória a apagar." } },
    required: ["id"],
    additionalProperties: false,
  },
  schema: schemas.tools.memoryForget,
  prepare(args, ctx) {
    const m = ctx.memories.get(args.id);
    if (!m) throw new Error("Memória não encontrada.");
    return { scopeKey: "memoria", forceAsk: true, summary: "Apagar uma memória", details: m.text };
  },
  async execute(args, ctx) {
    ctx.memories.remove(args.id);
    return { deleted: true, id: args.id };
  },
};

module.exports = { memorySave, memorySearch, memoryForget };
