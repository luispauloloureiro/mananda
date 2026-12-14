const { getTool } = require("./toolRegistry");
const { decide, canAlwaysAllow } = require("../security/permissions");
const { redact } = require("../security/secrets");

const MAX_RESULT_CHARS = 12000;

function resultToString(result) {
  const s = typeof result === "string" ? result : JSON.stringify(result);
  return s.length > MAX_RESULT_CHARS ? s.slice(0, MAX_RESULT_CHARS) + "\n…[truncado]" : s;
}

const REASONS = {
  denied: "O usuário NEGOU a ação.",
  expired: "A aprovação expirou sem resposta.",
  cancelled: "A ação foi cancelada.",
};
const STATUS = { denied: "negado", expired: "expirado", cancelled: "cancelado" };

/**
 * Executa uma tool call respeitando validação, permissão e aprovação.
 * Retorna sempre uma string para o modelo (nunca lança) e registra no log.
 */
async function runToolCall(call, deps, signal) {
  const { settings, approvals, activity, emit, conversationId } = deps;
  const name = call.function.name;
  const tool = getTool(name);
  const log = (status, permission, result, error, args) =>
    activity.add({ tool: name, args: args ?? call.function.arguments, permission, status, result, error, conversationId });
  const fail = (msg, permission, args) => {
    log("erro", permission, "", msg, args);
    emit({ type: "tool_result", conversationId, id: call.id, name, ok: false, output: msg });
    return `ERRO: ${msg}`;
  };

  if (!tool) return fail(`Ferramenta desconhecida: ${name}`, "-");

  let args;
  try {
    args = tool.schema.parse(JSON.parse(call.function.arguments || "{}"));
  } catch (e) {
    const detail = e.issues ? e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : e.message;
    return fail(`Argumentos inválidos para ${name}: ${detail}`, "-");
  }

  emit({ type: "tool_call", conversationId, id: call.id, name, risk: tool.risk, args });

  const cfg = settings.get();
  const ctx = { folders: cfg.authorizedFolders, conversationId, settings: cfg, memories: deps.memories, tasks: deps.tasks, scheduler: deps.scheduler, fetchImpl: deps.fetchImpl, lookup: deps.lookup, browser: deps.browser };
  let prep;
  try {
    prep = tool.prepare(args, ctx);
  } catch (e) {
    return fail(e.message, "-", args);
  }

  const sensitive = !!(prep.forceAsk || prep.reinforced);
  const decision = decide({ toolName: name, risk: tool.risk, settings: cfg, scopeKey: prep.scopeKey, forceAsk: sensitive });
  if (decision === "deny") return fail("Ferramenta desativada nas permissões do usuário.", "negado", args);

  let permission = "permitido (política)";
  if (decision === "ask") {
    const answer = await approvals.request(
      {
        conversationId,
        tool: name,
        summary: prep.summary,
        details: prep.details,
        reinforced: !!prep.reinforced,
        warning: prep.warning || "",
        canAlways: canAlwaysAllow({ risk: tool.risk, forceAsk: sensitive, scopeKey: prep.scopeKey }),
      },
      signal
    );
    if (!answer.approved) {
      const msg = REASONS[answer.reason] || "Ação não aprovada.";
      log(STATUS[answer.reason] || "negado", answer.reason, "", msg, args);
      emit({ type: "tool_result", conversationId, id: call.id, name, ok: false, output: msg });
      return `NÃO EXECUTADO: ${msg}`;
    }
    permission = "aprovado pelo usuário";
    if (answer.always) {
      settings.addAlwaysAllow(`${name}:${prep.scopeKey}`);
      permission = "aprovado (permitir sempre)";
    }
  }

  try {
    const result = await tool.execute(args, ctx, prep, signal);
    const text = resultToString(result);
    log("ok", permission, text, "", args);
    emit({ type: "tool_result", conversationId, id: call.id, name, ok: true, output: redact(text).slice(0, 3000) });
    return text;
  } catch (e) {
    return fail(e.message || String(e), permission, args);
  }
}

module.exports = { runToolCall, resultToString };
