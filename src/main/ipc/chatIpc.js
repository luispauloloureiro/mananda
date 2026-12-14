const { dialog, BrowserWindow } = require("electron");
const fs = require("node:fs");
const C = require("../../shared/channels");
const S = require("../../shared/schemas");
const { handle } = require("./handle");
const { runAgent } = require("../agent/agentLoop");
const { redact } = require("../security/secrets");
const { buildUserContent } = require("../attachments");

function friendlyError(e) {
  if (e?.name === "AbortError") return null;
  return redact(e?.message || "Erro inesperado.");
}

function registerChatIpc({ settings, secrets, conversations, activity, approvals, emit, memories, tasks, scheduler, browser }) {
  const running = new Map(); // conversationId -> AbortController

  handle(C.CHAT_SEND, S.chatSend, async ({ conversationId, text, attachments }) => {
    let conv = conversationId ? conversations.get(conversationId) : null;
    if (!conv) conv = conversations.create();
    if (running.has(conv.id)) throw new Error("Esta conversa já está em andamento.");

    const built = buildUserContent(text, attachments || []);
    conversations.append(conv.id, { role: "user", content: built.content, attachments: built.attachments });
    const ctrl = new AbortController();
    running.set(conv.id, ctrl);
    emit({ type: "run_start", conversationId: conv.id });

    // roda em segundo plano; o renderer acompanha por eventos
    (async () => {
      try {
        await runAgent({
          conversationId: conv.id,
          history: conversations.get(conv.id).messages,
          deps: { settings, secrets, approvals, activity, emit, memories, tasks, scheduler, browser },
          signal: ctrl.signal,
          persist: (m) => conversations.append(conv.id, m),
        });
      } catch (e) {
        const msg = friendlyError(e);
        if (msg) emit({ type: "error", conversationId: conv.id, text: msg });
        else emit({ type: "notice", conversationId: conv.id, text: "Interrompido pelo usuário." });
      } finally {
        approvals.cancelAll(conv.id);
        running.delete(conv.id);
        emit({ type: "run_end", conversationId: conv.id, title: conversations.get(conv.id)?.title });
      }
    })();

    return { conversationId: conv.id };
  });

  // "Parar tudo": cancela loop, streaming, aprovações e comando em execução
  handle(C.CHAT_STOP, null, () => {
    for (const ctrl of running.values()) ctrl.abort();
    approvals.cancelAll();
    browser?.stop();
  });

  handle(C.APPROVAL_RESPOND, S.approvalRespond, ({ id, decision, always }) => {
    if (!approvals.respond(id, decision, always)) throw new Error("Esta aprovação não está mais pendente.");
  });
  handle(C.APPROVAL_PENDING, null, () => approvals.list());

  handle(C.CONV_LIST, S.search, (d) => conversations.list(d?.query));
  handle(C.CONV_GET, S.idOnly, ({ id }) => conversations.get(id));
  handle(C.CONV_DELETE, S.idOnly, ({ id }) => {
    running.get(id)?.abort();
    conversations.delete(id);
  });
  handle(C.CONV_RENAME, S.rename, ({ id, title }) => conversations.rename(id, title));

  handle(C.ACTIVITY_LIST, S.activityList, (f) => activity.list(f || {}));
  handle(C.ACTIVITY_EXPORT, S.exportReq, async ({ format }, event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const res = await dialog.showSaveDialog(win, {
      title: "Exportar atividades",
      defaultPath: `mananda-atividades.${format}`,
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    fs.writeFileSync(res.filePath, activity.export(format), "utf8");
    return { saved: true, path: res.filePath };
  });
}

module.exports = { registerChatIpc };
