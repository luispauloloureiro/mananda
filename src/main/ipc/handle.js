const { ipcMain } = require("electron");

let trustedCheck = () => false;

/** Define como reconhecer remetentes confiáveis (frames da própria UI do app). */
function setTrustedCheck(fn) {
  trustedCheck = fn;
}

/**
 * Registra um handler IPC que valida remetente e payload (zod) antes de executar.
 * Erros viram { ok:false, error } sem vazar stack.
 */
function handle(channel, schema, fn) {
  ipcMain.handle(channel, async (event, payload) => {
    try {
      const url = event.senderFrame?.url || event.sender?.getURL?.() || "";
      if (!trustedCheck(url)) throw new Error("Remetente não autorizado.");
      const data = schema ? schema.parse(payload) : undefined;
      const result = await fn(data, event);
      return { ok: true, data: result ?? null };
    } catch (e) {
      const msg = e?.issues ? "Dados inválidos: " + e.issues.map((i) => i.message).join("; ") : e?.message || "Erro desconhecido.";
      return { ok: false, error: msg };
    }
  });
}

module.exports = { handle, setTrustedCheck };
