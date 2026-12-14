import React, { useEffect, useState } from "react";
import { KeyRound, FolderPlus, X, PlugZap, Check } from "lucide-react";

const TOOLS = [
  { name: "fs_list", label: "Listar pastas", fixed: false },
  { name: "fs_read", label: "Ler arquivos", fixed: false },
  { name: "fs_write", label: "Escrever arquivos", fixed: false },
  { name: "terminal_run", label: "Terminal (sempre pergunta)", fixed: true },
];

export default function Settings({ settings, apply }) {
  const api = window.mananda.settings;
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [maxIter, setMaxIter] = useState(10);
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (settings) {
      setBaseUrl(settings.baseUrl);
      setModel(settings.model);
      setMaxIter(settings.maxIterations);
    }
  }, [settings?.baseUrl, settings?.model, settings?.maxIterations]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!settings) return <div className="page"><p className="muted">Carregando…</p></div>;

  const flash = (ok, text) => {
    setMsg({ ok, text });
    setTimeout(() => setMsg(null), 6000);
  };

  const saveGeneral = async () => {
    const r = await apply(api.update({ baseUrl, model, maxIterations: Number(maxIter) }));
    flash(r.ok, r.ok ? "Configurações salvas." : r.error);
  };

  const saveKey = async () => {
    const r = await apply(api.setApiKey(key));
    setKey(""); // a chave nunca fica na memória da interface
    flash(r.ok, r.ok ? "Chave salva com segurança." : r.error);
  };

  const test = async () => {
    setTesting(true);
    const r = await api.testConnection();
    setTesting(false);
    flash(r.ok && r.data.ok, r.ok ? r.data.message : r.error);
  };

  return (
    <div className="page">
      <h2>Configurações</h2>
      {msg && <div className={"flash " + (msg.ok ? "ok" : "bad")} role="status">{msg.text}</div>}

      <section className="card">
        <h3><KeyRound size={16} /> API do modelo</h3>
        <label>Base URL
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} spellCheck={false} />
        </label>
        <label>Modelo
          <input value={model} onChange={(e) => setModel(e.target.value)} spellCheck={false} />
        </label>
        <label>Máximo de iterações do agente
          <input type="number" min={1} max={30} value={maxIter} onChange={(e) => setMaxIter(e.target.value)} />
        </label>
        <div className="row"><button className="btn primary" onClick={saveGeneral}>Salvar</button></div>

        <label>Chave de API {settings.hasApiKey && <span className="badge"><Check size={12} /> salva {settings.apiKeyMask}</span>}
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={settings.hasApiKey ? "Digite para substituir" : "Cole sua chave aqui"} autoComplete="off" spellCheck={false} />
        </label>
        <div className="row">
          <button className="btn primary" disabled={key.trim().length < 8} onClick={saveKey}>Salvar chave</button>
          <button className="btn" disabled={!settings.hasApiKey || testing} onClick={test}><PlugZap size={15} /> {testing ? "Testando…" : "Testar conexão"}</button>
          {settings.hasApiKey && <button className="btn ghost" onClick={() => apply(api.clearApiKey())}>Remover chave</button>}
        </div>
      </section>

      <section className="card">
        <h3><FolderPlus size={16} /> Projetos</h3>
        <p className="muted small">A pasta de cada projeto é autorizada automaticamente ao criá-lo.</p>
        <ul className="folders">
          {(settings.projects || []).map((p) => (
            <li key={p.id}><span><strong>{p.name}</strong> <code>{p.folder}</code></span>
              <button className="icon-btn" aria-label={`Remover projeto ${p.name}`} onClick={() => apply(window.mananda.projects.remove(p.id))}><X size={14} /></button>
            </li>
          ))}
          {!(settings.projects || []).length && <li className="muted small">Nenhum projeto ainda.</li>}
        </ul>
        <button className="btn primary" onClick={async () => { const r = await apply(window.mananda.projects.create()); if (!r.ok) flash(false, r.error); }}>
          <FolderPlus size={15} /> Novo projeto…
        </button>
      </section>

      <section className="card">
        <h3><FolderPlus size={16} /> Outras pastas autorizadas</h3>
        <p className="muted small">O Mananda só acessa arquivos e roda comandos dentro destas pastas.</p>
        <ul className="folders">
          {settings.authorizedFolders.map((f) => (
            <li key={f}><code>{f}</code>
              <button className="icon-btn" aria-label={`Remover ${f}`} onClick={() => apply(api.removeFolder(f))}><X size={14} /></button>
            </li>
          ))}
          {settings.authorizedFolders.length === 0 && <li className="muted small">Nenhuma pasta autorizada.</li>}
        </ul>
        <button className="btn" onClick={async () => { const r = await apply(api.addFolder()); if (!r.ok) flash(false, r.error); }}>
          <FolderPlus size={15} /> Autorizar pasta…
        </button>
      </section>

      <section className="card">
        <h3>Permissões por ferramenta</h3>
        {TOOLS.map((t) => (
          <div className="perm" key={t.name}>
            <span>{t.label}</span>
            {t.fixed ? <span className="muted small">sempre pergunta</span> : (
              <select
                aria-label={t.label}
                value={settings.toolPermissions[t.name] || (t.name === "fs_write" ? "ask" : "allow")}
                onChange={(e) => apply(api.update({ toolPermissions: { ...settings.toolPermissions, [t.name]: e.target.value } }))}
              >
                <option value="allow">Permitir</option>
                <option value="ask">Perguntar</option>
                <option value="deny">Negar</option>
              </select>
            )}
          </div>
        ))}
      </section>

      <section className="card">
        <h3>Aparência</h3>
        <div className="row">
          {["dark", "light"].map((t) => (
            <button key={t} className={"btn" + (settings.theme === t ? " primary" : "")} onClick={() => apply(api.update({ theme: t }))}>
              {t === "dark" ? "Escuro" : "Claro"}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
