import React, { useEffect, useRef, useState } from "react";
import { Send, Square, Plus, Trash2, Search, Sparkles, Paperclip, X, FileText, Globe, PanelRight, PanelRightClose, XCircle, CheckCircle2, ArrowLeft, ArrowRight, RotateCw, Loader2 } from "lucide-react";
import Markdown from "../components/Markdown.jsx";
import ToolCard from "../components/ToolCard.jsx";
import ApprovalCard from "../components/ApprovalCard.jsx";
import ModelPicker from "../components/ModelPicker.jsx";

const SUGGESTIONS = [
  "Liste os arquivos da minha pasta autorizada e crie um resumo.txt",
  "Lembra que meu cliente principal é…",
  "Me lembra amanhã às 9h de…",
  "Busque na web as novidades de hoje sobre…",
];

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}


/** Painel do site embutido ao lado do chat. O espaço (slot) é medido aqui e
 * os bounds vão ao main via IPC, que posiciona a WebContentsView por cima. */
function BrowserPanel({ state }) {
  const slotRef = useRef(null);
  useEffect(() => {
    const el = slotRef.current;
    if (!el) return undefined;
    const send = () => {
      const r = el.getBoundingClientRect();
      window.mananda.browser.setBounds({ x: r.x, y: r.y, width: r.width, height: r.height });
    };
    send();
    const ro = new ResizeObserver(send);
    ro.observe(el);
    window.addEventListener("resize", send);
    const t = setInterval(send, 1000);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", send);
      clearInterval(t);
      window.mananda.browser.setVisible(false);
    };
  }, []);
  return (
    <aside className="browser-panel" aria-label="Painel do browser">
      <div className="browser-toolbar">
        <button className="icon-btn nav" aria-label="Voltar" title="Voltar" disabled={!state.canGoBack}
          onClick={() => window.mananda.browser.navigate("back")}><ArrowLeft size={15} /></button>
        <button className="icon-btn nav" aria-label="Avançar" title="Avançar" disabled={!state.canGoForward}
          onClick={() => window.mananda.browser.navigate("forward")}><ArrowRight size={15} /></button>
        <button className="icon-btn nav" aria-label="Recarregar" title="Recarregar"
          onClick={() => window.mananda.browser.navigate("reload")}>
          {state.loading ? <Loader2 size={15} className="spin" /> : <RotateCw size={15} />}
        </button>
        <span className="browser-addr" title={state.url}>
          <Globe size={13} /> {state.title ? `${state.title} — ` : ""}{state.url}
        </span>
        {state.waiting && <span className="pill expirado">aguardando você</span>}
        {state.waiting && (
          <button className="btn small" onClick={() => window.mananda.browser.resume()}>
            <CheckCircle2 size={13} /> Já fiz login
          </button>
        )}
        <button className="icon-btn nav" aria-label="Ocultar painel" title="Ocultar painel (mantém a sessão)"
          onClick={() => window.mananda.browser.setVisible(false)}><PanelRightClose size={15} /></button>
        <button className="icon-btn nav" aria-label="Encerrar browser" title="Encerrar (mantém o perfil e os logins)"
          onClick={() => window.mananda.browser.close()}><XCircle size={15} /></button>
      </div>
      <div className="browser-slot" ref={slotRef} />
    </aside>
  );
}

export default function Chat({ chat, settings, apply, hasApiKey, hasFolders, goSettings }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [dragging, setDragging] = useState(false);
  const endRef = useRef(null);
  const fileRef = useRef(null);

  const addFiles = async (files) => {
    const list = [...files].slice(0, 5 - attachments.length);
    const read = [];
    for (const f of list) {
      read.push({ name: f.name, mime: f.type || "application/octet-stream", size: f.size, dataBase64: await readAsBase64(f) });
    }
    setAttachments((p) => [...p, ...read].slice(0, 5));
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chat.items, chat.approvals]);

  useEffect(() => {
    const t = setTimeout(() => chat.refreshList(query), 200);
    return () => clearTimeout(t);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    const v = text.trim();
    if ((!v && attachments.length === 0) || chat.running) return;
    setText("");
    const atts = attachments;
    setAttachments([]);
    chat.send(v || "Analise o anexo, por favor.", atts);
  };

  return (
    <div className="chat-layout">
      <aside className="convs" aria-label="Conversas">
        <button className="btn primary wide" onClick={chat.newChat}>
          <Plus size={16} /> Nova conversa
        </button>
        <div className="search">
          <Search size={14} />
          <input placeholder="Buscar conversas" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar conversas" />
        </div>
        <div className="conv-list">
          {chat.convs.map((c) => (
            <div key={c.id} className={"conv" + (c.id === chat.conversationId ? " active" : "")}>
              <button className="conv-title" onClick={() => chat.open(c.id)}>
                {c.title}
              </button>
              <button className="icon-btn" aria-label={`Excluir ${c.title}`} onClick={() => chat.remove(c.id)}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {chat.convs.length === 0 && <p className="muted small">Nenhuma conversa ainda.</p>}
        </div>
      </aside>

      <section
        className={"thread" + (dragging ? " dragging" : "")}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
      >
        <div className="thread-bar">
          <ModelPicker settings={settings} apply={apply} disabled={chat.running} />
          {chat.browserState?.active && !chat.browserState.visible && (
            <div className="browser-bar" role="status">
              <Globe size={14} />
              <span className="browser-url" title={chat.browserState.url}>
                {chat.browserState.title || chat.browserState.url}
              </span>
              {chat.browserState.waiting && <span className="pill expirado">aguardando você (senha/CAPTCHA)</span>}
              <button className="btn small" onClick={() => window.mananda.browser.focus()}>
                <PanelRight size={13} /> Mostrar painel
              </button>
              <button className="btn small" onClick={() => window.mananda.browser.close()}>
                <XCircle size={13} /> Encerrar
              </button>
            </div>
          )}
        </div>
        <div className="messages" role="log" aria-live="polite">
          {chat.items.length === 0 && (
            <div className="empty">
              <div className="orb" />
              <h1>Olá, eu sou o Mananda</h1>
              <p className="muted">Seu agente pessoal. Converso, leio e escrevo arquivos e executo comandos — sempre com a sua permissão.</p>
              {(!hasApiKey || !hasFolders) && (
                <div className="setup-hint">
                  {!hasApiKey && <p>Falta informar sua chave de API.</p>}
                  {!hasFolders && <p>Falta autorizar ao menos uma pasta.</p>}
                  <button className="btn primary" onClick={goSettings}>
                    Abrir Configurações
                  </button>
                </div>
              )}
              <div className="suggestions">
                {SUGGESTIONS.map((s) => (
                  <button key={s} className="chip" onClick={() => setText(s)}>
                    <Sparkles size={13} /> {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {chat.items.map((it, i) =>
            it.kind === "screenshot" ? (
              <div key={i} className="screenshot"><img src={it.dataUrl} alt="Captura do browser" /></div>
            ) : it.kind === "tool" ? (
              <ToolCard key={it.id || i} item={it} />
            ) : it.kind === "notice" ? (
              <div key={i} className="notice">{it.text}</div>
            ) : (
              <div key={i} className={"bubble " + it.kind}>
                {it.kind === "assistant" ? <Markdown text={it.text || "…"} /> : <p>{it.text}</p>}
                {(it.attachments || []).length > 0 && (
                  <div className="att-list">
                    {it.attachments.map((a, j) => (
                      <span className="att-chip" key={j}><FileText size={12} /> {a.name}{a.size ? ` (${Math.max(1, Math.round(a.size / 1024))} KB)` : ""}</span>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
          {chat.approvals.map((a) => (
            <ApprovalCard key={a.id} approval={a} onRespond={chat.respond} />
          ))}
          {chat.error && <div className="error-banner" role="alert">{chat.error}</div>}
          <div ref={endRef} />
        </div>

        {attachments.length > 0 && (
          <div className="att-bar">
            {attachments.map((a, i) => (
              <span className="att-chip" key={i}>
                <FileText size={12} /> {a.name} ({Math.max(1, Math.round(a.size / 1024))} KB)
                <button className="icon-btn" aria-label={`Remover ${a.name}`} onClick={() => setAttachments(attachments.filter((_x, j) => j !== i))}><X size={12} /></button>
              </span>
            ))}
          </div>
        )}
        <div className="composer">
          <input ref={fileRef} type="file" multiple hidden
            accept="image/png,image/jpeg,image/gif,image/webp,.txt,.md,.json,.csv,.log,.js,.jsx,.ts,.tsx,.py,.html,.css,.xml,.yml,.yaml,.sql"
            onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          <button className="btn attach" onClick={() => fileRef.current?.click()} disabled={chat.running || attachments.length >= 5} aria-label="Anexar arquivo" title="Anexar texto ou imagem (ou arraste para cá)">
            <Paperclip size={16} />
          </button>
          {chat.running && (
            <button className="btn danger stop" onClick={chat.stop}>
              <Square size={14} /> Parar tudo
            </button>
          )}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Peça algo ao Mananda… (Enter envia, Shift+Enter quebra linha)"
            rows={2}
            aria-label="Mensagem"
          />
          <button className="btn primary send" onClick={submit} disabled={chat.running || (!text.trim() && attachments.length === 0)} aria-label="Enviar">
            <Send size={16} />
          </button>
        </div>
      </section>
      {chat.browserState?.active && chat.browserState.visible && (
        <BrowserPanel state={chat.browserState} />
      )}
    </div>
  );
}
