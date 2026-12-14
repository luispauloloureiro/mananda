import { useCallback, useEffect, useRef, useState } from "react";

const api = () => window.mananda;

/** Converte mensagens salvas (formato OpenAI) em itens de exibição. */
export function toDisplay(messages) {
  const items = [];
  const byCall = new Map();
  for (const m of messages || []) {
    if (m.role === "user") {
      const text = typeof m.content === "string" ? m.content
        : Array.isArray(m.content) ? m.content.filter((p) => p.type === "text").map((p) => p.text).join("\n") : "";
      items.push({ kind: "user", text: text.split("\n\n[Anexo do usuário:")[0], attachments: m.attachments || [] });
    }
    else if (m.role === "assistant") {
      if (m.content) items.push({ kind: "assistant", text: m.content });
      for (const tc of m.tool_calls || []) {
        let args = {};
        try {
          args = JSON.parse(tc.function.arguments || "{}");
        } catch {
          /* ignore */
        }
        const item = { kind: "tool", id: tc.id, name: tc.function.name, args, status: "done", output: "" };
        byCall.set(tc.id, item);
        items.push(item);
      }
    } else if (m.role === "tool") {
      const item = byCall.get(m.tool_call_id);
      if (item) {
        item.output = m.content;
        item.ok = !/^(ERRO|NÃO EXECUTADO)/.test(m.content);
      }
    }
  }
  return items;
}

export function useChat() {
  const [conversationId, setConversationId] = useState(null);
  const [items, setItems] = useState([]);
  const [running, setRunning] = useState(false);
  const [approvals, setApprovals] = useState([]);
  const [error, setError] = useState("");
  const [convs, setConvs] = useState([]);
  const [browserState, setBrowserState] = useState(null);
  const convRef = useRef(null);
  convRef.current = conversationId;

  const refreshList = useCallback(async (query) => {
    const r = await api().conversations.list(query);
    if (r.ok) setConvs(r.data);
  }, []);

  useEffect(() => {
    refreshList();
    api().approvals.pending().then((r) => r.ok && setApprovals(r.data));
    api().browser.state().then((r) => r.ok && setBrowserState(r.data));
  }, [refreshList]);

  useEffect(() => {
    const off = api().chat.onEvent((ev) => {
      if (ev.conversationId && convRef.current && ev.conversationId !== convRef.current) {
        if (ev.type === "run_end") refreshList();
        return;
      }
      if (ev.type === "browser_state") { setBrowserState(ev.state); return; }
      if (ev.type === "browser_screenshot") {
        setItems((p) => [...p, { kind: "screenshot", dataUrl: ev.dataUrl, path: ev.path }]);
        return;
      }
      switch (ev.type) {
        case "run_start":
          setRunning(true);
          setError("");
          break;
        case "assistant_start":
          setItems((p) => [...p, { kind: "assistant", text: "", streaming: true }]);
          break;
        case "token":
          setItems((p) => {
            const last = p[p.length - 1];
            if (!last || last.kind !== "assistant") return p;
            return [...p.slice(0, -1), { ...last, text: last.text + ev.text }];
          });
          break;
        case "assistant_end":
          setItems((p) => {
            const last = p[p.length - 1];
            if (!last || last.kind !== "assistant") return p;
            // resposta vazia (só ferramentas) não vira balão
            return last.text || ev.text ? [...p.slice(0, -1), { ...last, text: ev.text || last.text, streaming: false }] : p.slice(0, -1);
          });
          break;
        case "tool_call":
          setItems((p) => [...p, { kind: "tool", id: ev.id, name: ev.name, args: ev.args, risk: ev.risk, status: "running" }]);
          break;
        case "tool_result":
          setItems((p) => p.map((i) => (i.kind === "tool" && i.id === ev.id ? { ...i, status: "done", ok: ev.ok, output: ev.output } : i)));
          break;
        case "approval":
          setApprovals((p) => [...p, ev.approval]);
          break;
        case "approval_resolved":
          setApprovals((p) => p.filter((a) => a.id !== ev.id));
          break;
        case "notice":
          setItems((p) => [...p, { kind: "notice", text: ev.text }]);
          break;
        case "error":
          setError(ev.text);
          break;
        case "run_end":
          setRunning(false);
          setItems((p) => p.map((i) => (i.streaming ? { ...i, streaming: false } : i)));
          refreshList();
          break;
        default:
      }
    });
    return off;
  }, [refreshList]);

  const send = useCallback(async (text, attachments = []) => {
    setError("");
    setItems((p) => [...p, { kind: "user", text, attachments: attachments.map((a) => ({ name: a.name, size: a.size })) }]);
    const r = await api().chat.send(convRef.current, text, attachments.length ? attachments : undefined);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setConversationId(r.data.conversationId);
  }, []);

  const stop = useCallback(() => api().chat.stop(), []);

  const open = useCallback(async (id) => {
    const r = await api().conversations.get(id);
    if (r.ok && r.data) {
      setConversationId(id);
      setItems(toDisplay(r.data.messages));
      setError("");
    }
  }, []);

  const newChat = useCallback(() => {
    setConversationId(null);
    setItems([]);
    setError("");
  }, []);

  const remove = useCallback(
    async (id) => {
      await api().conversations.remove(id);
      if (convRef.current === id) newChat();
      refreshList();
    },
    [newChat, refreshList]
  );

  const respond = useCallback((id, decision, always) => api().approvals.respond(id, decision, always), []);

  return { conversationId, items, running, approvals, error, convs, browserState, send, stop, open, newChat, remove, respond, refreshList };
}
