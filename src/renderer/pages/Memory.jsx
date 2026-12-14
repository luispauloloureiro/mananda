import React, { useCallback, useEffect, useState } from "react";
import { Brain, Plus, Trash2, Pencil, Check, X, Search } from "lucide-react";

const parseTags = (s) => [...new Set(String(s || "").split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 10);

export default function Memory({ settings }) {
  const projects = settings?.projects || [];
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("");
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({ text: "", tags: "", scope: "global", projectId: "" });
  const [edit, setEdit] = useState(null);

  const flash = (ok, text) => { setMsg({ ok, text }); setTimeout(() => setMsg(null), 5000); };
  const load = useCallback(async () => {
    const r = await window.mananda.memories.list({ scope: scope || undefined, query: query || undefined });
    if (r.ok) setItems(r.data); else flash(false, r.error);
  }, [scope, query]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const create = async () => {
    const r = await window.mananda.memories.create({
      text: form.text.trim(), tags: parseTags(form.tags), scope: form.scope,
      projectId: form.scope === "project" ? form.projectId || undefined : undefined,
    });
    if (r.ok) { setForm({ text: "", tags: "", scope: "global", projectId: "" }); flash(true, "Memória salva."); load(); }
    else flash(false, r.error);
  };
  const saveEdit = async () => {
    const r = await window.mananda.memories.update(edit.id, {
      text: edit.text.trim(), tags: parseTags(edit.tags), scope: edit.scope,
      projectId: edit.scope === "project" ? edit.projectId : null,
    });
    if (r.ok) { setEdit(null); flash(true, "Memória atualizada."); load(); } else flash(false, r.error);
  };
  const remove = async (m) => {
    if (!window.confirm(`Apagar esta memória?\n\n${m.text}`)) return;
    const r = await window.mananda.memories.remove(m.id);
    if (r.ok) { flash(true, "Memória apagada."); load(); } else flash(false, r.error);
  };
  const projectName = (id) => projects.find((p) => p.id === id)?.name || "projeto removido";
  const scopeFields = (value, set) => (
    <div className="row">
      <select aria-label="Escopo" value={value.scope} onChange={(e) => set({ ...value, scope: e.target.value })}>
        <option value="global">Global</option>
        <option value="project">De um projeto</option>
      </select>
      {value.scope === "project" && (
        <select aria-label="Projeto" value={value.projectId || ""} onChange={(e) => set({ ...value, projectId: e.target.value })}>
          <option value="">Escolha o projeto…</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
    </div>
  );

  return (
    <div className="page">
      <h2><Brain size={22} /> Memória</h2>
      <p className="muted small">Fatos duráveis que o Mananda lembra entre conversas. Ele pede aprovação para salvar, salvo se você liberar nas Configurações.</p>
      {msg && <div className={"flash " + (msg.ok ? "ok" : "bad")} role="status">{msg.text}</div>}

      <section className="card">
        <h3><Plus size={16} /> Nova memória</h3>
        <label>Texto
          <input value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="Ex.: Meu cliente principal é a Marcenaria X" maxLength={2000} />
        </label>
        <label>Etiquetas (separadas por vírgula)
          <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="cliente, trabalho" />
        </label>
        {scopeFields(form, setForm)}
        <div className="row"><button className="btn primary" disabled={!form.text.trim()} onClick={create}><Plus size={15} /> Salvar memória</button></div>
      </section>

      <div className="row filters">
        <div className="search grow"><Search size={14} />
          <input placeholder="Buscar memórias" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar memórias" />
        </div>
        <select aria-label="Filtrar escopo" value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="">Todos os escopos</option>
          <option value="global">Globais</option>
          <option value="project">De projeto</option>
        </select>
      </div>

      {items.map((m) => (
        <section className="card" key={m.id}>
          {edit?.id === m.id ? (
            <>
              <label>Texto<input value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} maxLength={2000} /></label>
              <label>Etiquetas<input value={edit.tags} onChange={(e) => setEdit({ ...edit, tags: e.target.value })} /></label>
              {scopeFields(edit, setEdit)}
              <div className="row">
                <button className="btn primary" onClick={saveEdit}><Check size={15} /> Salvar</button>
                <button className="btn ghost" onClick={() => setEdit(null)}><X size={15} /> Cancelar</button>
              </div>
            </>
          ) : (
            <>
              <p className="memory-text">{m.text}</p>
              <p className="muted small">
                {m.scope === "project" ? `Projeto: ${projectName(m.projectId)}` : "Global"} · origem: {m.source === "user" ? "você" : "Mananda"} ·
                atualizado em {new Date(m.updatedAt).toLocaleString("pt-BR")}
                {(m.tags || []).map((t) => <span className="badge" key={t}>{t}</span>)}
              </p>
              <div className="row">
                <button className="btn" onClick={() => setEdit({ id: m.id, text: m.text, tags: (m.tags || []).join(", "), scope: m.scope, projectId: m.projectId || "" })}><Pencil size={14} /> Editar</button>
                <button className="btn ghost" onClick={() => remove(m)}><Trash2 size={14} /> Apagar</button>
              </div>
            </>
          )}
        </section>
      ))}
      {items.length === 0 && <p className="muted">Nenhuma memória ainda. Peça no chat: "lembra que…".</p>}
    </div>
  );
}
