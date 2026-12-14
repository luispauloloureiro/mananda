import React, { useCallback, useEffect, useState } from "react";
import { AlarmClock, Plus, Trash2, RefreshCw } from "lucide-react";

function toLocalInput(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Tasks() {
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({ title: "", kind: "reminder", prompt: "", type: "once", at: toLocalInput(new Date(Date.now() + 3600e3)), time: "09:00", weekday: 1 });

  const flash = (ok, text) => { setMsg({ ok, text }); setTimeout(() => setMsg(null), 5000); };
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([window.mananda.tasks.list(), window.mananda.tasks.history()]);
    if (a.ok) setItems(a.data);
    if (b.ok) setHistory(b.data);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => window.mananda.chat.onEvent((ev) => { if (ev.type === "task_fired") load(); }), [load]);

  const create = async () => {
    const schedule = form.type === "once" ? { type: "once", at: new Date(form.at).toISOString() }
      : form.type === "daily" ? { type: "daily", time: form.time }
      : { type: "weekly", weekday: Number(form.weekday), time: form.time };
    const r = await window.mananda.tasks.create({ title: form.title.trim(), kind: form.kind, prompt: form.prompt.trim() || undefined, schedule });
    if (r.ok) { setForm({ ...form, title: "", prompt: "" }); flash(true, "Agendado."); load(); }
    else flash(false, r.error);
  };
  const toggle = async (t) => { const r = await window.mananda.tasks.update(t.id, { enabled: !t.enabled }); if (!r.ok) flash(false, r.error); load(); };
  const remove = async (t) => {
    if (!window.confirm(`Cancelar "${t.title}"?`)) return;
    const r = await window.mananda.tasks.remove(t.id);
    if (r.ok) { flash(true, "Cancelado."); load(); } else flash(false, r.error);
  };

  return (
    <div className="page">
      <h2><AlarmClock size={22} /> Tarefas e lembretes</h2>
      <p className="muted small">Funcionam com a janela minimizada na bandeja. Tarefas do agente executam na hora marcada; ações sensíveis continuam pedindo aprovação.</p>
      {msg && <div className={"flash " + (msg.ok ? "ok" : "bad")} role="status">{msg.text}</div>}

      <section className="card">
        <h3><Plus size={16} /> Novo agendamento</h3>
        <label>Título<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Ligar para o cliente" /></label>
        <div className="row">
          <select aria-label="Tipo" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            <option value="reminder">Lembrete (só avisa)</option>
            <option value="agent_task">Tarefa do agente (executa)</option>
          </select>
          <select aria-label="Recorrência" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="once">Uma vez</option>
            <option value="daily">Todos os dias</option>
            <option value="weekly">Toda semana</option>
          </select>
          {form.type === "once" && <input type="datetime-local" aria-label="Data e hora" value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value })} />}
          {form.type !== "once" && <input type="time" aria-label="Horário" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />}
          {form.type === "weekly" && (
            <select aria-label="Dia da semana" value={form.weekday} onChange={(e) => setForm({ ...form, weekday: e.target.value })}>
              {["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"].map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          )}
        </div>
        {form.kind === "agent_task" && (
          <label>O que o Mananda deve fazer
            <input value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} placeholder="Ex.: Resuma os arquivos novos da pasta do projeto" />
          </label>
        )}
        <div className="row"><button className="btn primary" disabled={!form.title.trim() || (form.kind === "agent_task" && !form.prompt.trim())} onClick={create}><Plus size={15} /> Agendar</button></div>
      </section>

      <div className="row"><h3 className="grow">Agendados</h3><button className="btn" onClick={load}><RefreshCw size={14} /> Atualizar</button></div>
      {items.map((t) => (
        <section className="card" key={t.id}>
          <p className="memory-text">{t.title} <span className="badge">{t.kind === "agent_task" ? "tarefa do agente" : "lembrete"}</span>{!t.enabled && <span className="badge">desativado</span>}</p>
          <p className="muted small">
            {t.scheduleText}
            {t.nextRunAt && t.enabled ? ` · próxima: ${new Date(t.nextRunAt).toLocaleString("pt-BR")}` : ""}
            {t.lastRunAt ? ` · último disparo: ${new Date(t.lastRunAt).toLocaleString("pt-BR")}` : ""}
          </p>
          <div className="row">
            <button className="btn" onClick={() => toggle(t)}>{t.enabled ? "Desativar" : "Ativar"}</button>
            <button className="btn ghost" onClick={() => remove(t)}><Trash2 size={14} /> Cancelar</button>
          </div>
        </section>
      ))}
      {items.length === 0 && <p className="muted">Nada agendado. Peça no chat: "me lembra amanhã às 9h de…".</p>}

      {history.length > 0 && (
        <section className="card">
          <h3>Histórico de disparos</h3>
          {history.map((h) => (
            <p className="muted small" key={h.id}>{new Date(h.firedAt).toLocaleString("pt-BR")} — {h.title} ({h.kind === "agent_task" ? "tarefa" : "lembrete"})</p>
          ))}
        </section>
      )}
    </div>
  );
}
