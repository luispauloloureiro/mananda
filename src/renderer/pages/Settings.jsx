import React, { useEffect, useState } from "react";
import { KeyRound, FolderPlus, X, PlugZap, Check } from "lucide-react";

const TOOLS = [
  { name: "fs_list", label: "Listar pastas", fixed: false, def: "allow" },
  { name: "fs_read", label: "Ler arquivos", fixed: false, def: "allow" },
  { name: "fs_write", label: "Escrever arquivos", fixed: false, def: "ask" },
  { name: "terminal_run", label: "Terminal (sempre pergunta)", fixed: true },
  { name: "memory_save", label: "Salvar memórias", fixed: false, def: "ask" },
  { name: "memory_search", label: "Buscar memórias", fixed: false, def: "allow" },
  { name: "memory_forget", label: "Apagar memórias (sempre pergunta)", fixed: true },
  { name: "task_schedule", label: "Agendar lembretes/tarefas", fixed: false, def: "ask" },
  { name: "task_list", label: "Listar tarefas", fixed: false, def: "allow" },
  { name: "task_cancel", label: "Cancelar tarefas (sempre pergunta)", fixed: true },
  { name: "web_fetch", label: "Ler páginas web", fixed: false, def: "allow" },
  { name: "web_search", label: "Buscar na web", fixed: false, def: "allow" },
  { name: "browser_open", label: "Browser: abrir páginas", fixed: false, def: "allow" },
  { name: "browser_read", label: "Browser: ler página", fixed: false, def: "allow" },
  { name: "browser_click", label: "Browser: clicar (enviar/comprar sempre pergunta)", fixed: false, def: "ask" },
  { name: "browser_type", label: "Browser: digitar (sempre pergunta)", fixed: true },
  { name: "browser_screenshot", label: "Browser: capturar tela", fixed: false, def: "allow" },
  { name: "browser_close", label: "Browser: fechar janela", fixed: false, def: "allow" },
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
                value={settings.toolPermissions[t.name] || t.def || "allow"}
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
        <h3>Memória, web e atalho</h3>
        <label className="check">
          <input type="checkbox" checked={!!settings.autoSaveMemories}
            onChange={(e) => apply(api.update({ autoSaveMemories: e.target.checked }))} />
          Salvar memórias automaticamente (sem pedir aprovação)
        </label>
        <label>URL do provedor de busca (precisa conter {"{query}"})
          <input defaultValue={settings.searchUrl} key={settings.searchUrl} spellCheck={false}
            onBlur={async (e) => { const r = await apply(api.update({ searchUrl: e.target.value })); flash(r.ok, r.ok ? "Busca atualizada." : r.error); }} />
        </label>
        <label>Atalho global para mostrar/ocultar (ex.: CommandOrControl+Shift+M)
          <input defaultValue={settings.globalShortcut} key={settings.globalShortcut} spellCheck={false}
            onBlur={async (e) => { const r = await apply(api.update({ globalShortcut: e.target.value })); flash(r.ok, r.ok ? "Atalho atualizado." : r.error); }} />
        </label>
        {settings.shortcutRegistered === false && (
          <p className="muted small">Atenção: o atalho atual não pôde ser registrado (pode estar em uso por outro programa). Escolha outro acima.</p>
        )}
      </section>

      <section className="card">
        <h3>Browser embutido</h3>
        <p className="muted small">O Mananda navega num painel embutido ao lado do chat, com perfil persistente: você faz login uma vez nos sites e ele lê e interage com a sua aprovação. Ele nunca digita senha ou CAPTCHA.</p>
        <label className="check">
          <input type="checkbox" checked={!!settings.browserAllowLocal}
            onChange={(e) => apply(api.update({ browserAllowLocal: e.target.checked }))} />
          Permitir sites locais/privados no browser (localhost, rede interna)
        </label>
        <button className="btn" onClick={async () => {
          if (!window.confirm("Limpar o perfil do browser? Isso apaga logins, cookies e histórico do browser do Mananda.")) return;
          const r = await window.mananda.browser.clearProfile();
          flash(r.ok, r.ok ? "Perfil do browser limpo." : r.error);
        }}>Limpar perfil do browser…</button>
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
