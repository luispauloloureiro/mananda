import React, { useEffect, useRef, useState } from "react";
import { Send, Square, Plus, Trash2, Search, Sparkles } from "lucide-react";
import Markdown from "../components/Markdown.jsx";
import ToolCard from "../components/ToolCard.jsx";
import ApprovalCard from "../components/ApprovalCard.jsx";
import ModelPicker from "../components/ModelPicker.jsx";

const SUGGESTIONS = [
  "Liste os arquivos da minha pasta autorizada e crie um resumo.txt",
  "O que você consegue fazer por mim?",
  "Mostre a versão do Node com o terminal",
];

export default function Chat({ chat, settings, apply, hasApiKey, hasFolders, goSettings }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chat.items, chat.approvals]);

  useEffect(() => {
    const t = setTimeout(() => chat.refreshList(query), 200);
    return () => clearTimeout(t);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    const v = text.trim();
    if (!v || chat.running) return;
    setText("");
    chat.send(v);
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

      <section className="thread">
        <div className="thread-bar">
          <ModelPicker settings={settings} apply={apply} disabled={chat.running} />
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
            it.kind === "tool" ? (
              <ToolCard key={it.id || i} item={it} />
            ) : it.kind === "notice" ? (
              <div key={i} className="notice">{it.text}</div>
            ) : (
              <div key={i} className={"bubble " + it.kind}>
                {it.kind === "assistant" ? <Markdown text={it.text || "…"} /> : <p>{it.text}</p>}
              </div>
            )
          )}
          {chat.approvals.map((a) => (
            <ApprovalCard key={a.id} approval={a} onRespond={chat.respond} />
          ))}
          {chat.error && <div className="error-banner" role="alert">{chat.error}</div>}
          <div ref={endRef} />
        </div>

        <div className="composer">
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
          <button className="btn primary send" onClick={submit} disabled={chat.running || !text.trim()} aria-label="Enviar">
            <Send size={16} />
          </button>
        </div>
      </section>
    </div>
  );
}
