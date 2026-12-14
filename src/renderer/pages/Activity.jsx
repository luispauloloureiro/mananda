import React, { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";

export default function Activity() {
  const [rows, setRows] = useState([]);
  const [tool, setTool] = useState("");
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const r = await window.mananda.activity.list({ tool: tool || undefined, status: status || undefined, limit: 500 });
    if (r.ok) setRows(r.data);
  }, [tool, status]);

  useEffect(() => {
    load();
  }, [load]);

  const exportAs = async (format) => {
    const r = await window.mananda.activity.export(format);
    if (r.ok && r.data.saved) setNote(`Exportado em ${r.data.path}`);
  };

  return (
    <div className="page wide-page">
      <h2>Atividade</h2>
      <div className="row filters">
        <select aria-label="Filtrar por ferramenta" value={tool} onChange={(e) => setTool(e.target.value)}>
          <option value="">Todas as ferramentas</option>
          {["fs_list", "fs_read", "fs_write", "terminal_run", "memory_save", "memory_search", "memory_forget", "task_schedule", "task_list", "task_cancel", "web_fetch", "web_search", "browser_open", "browser_read", "browser_click", "browser_type", "browser_screenshot", "browser_close", "task_reminder", "task_agent"].map((t) => <option key={t}>{t}</option>)}
        </select>
        <select aria-label="Filtrar por status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos os status</option>
          {["ok", "erro", "negado", "expirado", "cancelado"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="btn" onClick={load}><RefreshCw size={14} /> Atualizar</button>
        <button className="btn" onClick={() => exportAs("csv")}><Download size={14} /> CSV</button>
        <button className="btn" onClick={() => exportAs("json")}><Download size={14} /> JSON</button>
      </div>
      {note && <p className="muted small">{note}</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Quando</th><th>Ferramenta</th><th>Argumentos</th><th>Permissão</th><th>Status</th><th>Resultado / erro</th></tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td>{new Date(e.ts).toLocaleString("pt-BR")}</td>
                <td><code>{e.tool}</code></td>
                <td className="clip">{e.args}</td>
                <td>{e.permission}</td>
                <td><span className={"pill " + e.status}>{e.status}</span></td>
                <td className="clip">{e.error || e.result}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="muted">Nenhuma atividade registrada.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
